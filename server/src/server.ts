import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type { ClientMessage, ServerMessage } from '@cromma-holdem/shared';
import { RoomManager } from './roomManager.js';
import { PersistentStore } from './store.js';
import { WeChatJssdkService } from './wechatJssdk.js';

interface ClientConn {
  ws: WebSocket;
  playerId: string | null;
  subscribedLobby: boolean;
  isAlive: boolean;
}

export function createPokerServer(dataDir: string) {
  const startedAt = Date.now();
  const app = express();
  app.set('trust proxy', 1);
  app.use(cors());
  app.use(express.json());

  const store = new PersistentStore(dataDir);
  const rooms = new RoomManager(store);
  const wechatJssdk = new WeChatJssdkService();

  const clientsByWs = new Map<WebSocket, ClientConn>();
  const socketsByPlayer = new Map<string, Set<WebSocket>>();

  function send(ws: WebSocket, msg: ServerMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  function sendToPlayer(playerId: string, msg: ServerMessage): void {
    const set = socketsByPlayer.get(playerId);
    if (!set) return;
    for (const ws of set) send(ws, msg);
  }

  rooms.onBroadcastTable = (_tableId, viewerIds, getSnapshot) => {
    for (const pid of viewerIds) {
      sendToPlayer(pid, { type: 'table_snapshot', snapshot: getSnapshot(pid) });
    }
  };

  rooms.onBroadcastLobby = (tables) => {
    for (const conn of clientsByWs.values()) {
      if (conn.subscribedLobby) {
        send(conn.ws, { type: 'lobby_update', tables });
      }
    }
  };

  rooms.onProfileChanged = (playerId) => {
    const profile = store.getUser(playerId);
    if (profile) sendToPlayer(playerId, { type: 'profile_updated', profile });
  };

  // REST endpoints
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      tables: rooms.getLobbySummaries().length,
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      wechatJssdkEnabled: wechatJssdk.isEnabled,
    });
  });

  app.get('/api/wechat/jssdk', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl || !wechatJssdk.isEnabled) {
      res.json({ enabled: false });
      return;
    }
    try {
      const signed = await wechatJssdk.signUrl(rawUrl);
      res.setHeader('Cache-Control', 'no-store');
      res.json(signed);
    } catch {
      res.json({ enabled: false });
    }
  });

  app.get('/api/lobby', (_req, res) => {
    res.json({ tables: rooms.getLobbySummaries() });
  });

  app.get('/api/leaderboard', (req, res) => {
    const pid = typeof req.query.playerId === 'string' ? req.query.playerId : null;
    res.json(store.getLeaderboard(pid));
  });

  app.get('/api/room/:code', (req, res) => {
    const tableId = rooms.resolveRoomCode(req.params.code);
    if (!tableId) {
      res.status(404).json({ ok: false, error: '未找到该房间号' });
      return;
    }
    res.json({ ok: true, tableId });
  });

  // Serve built client in production with WeChat-safe cache headers
  // (Hashed /assets/* cache 1 year; index.html MUST be no-cache so WeChat never serves stale builds!)
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(
      '/assets',
      express.static(path.join(clientDist, 'assets'), {
        maxAge: '365d',
        immutable: true,
      }),
    );
    app.use(
      express.static(clientDist, {
        index: false,
        maxAge: '1h',
      }),
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  // Protocol-level 25s WS heartbeat keeps connections alive through Caddy / Nginx / WeChat mobile NAT
  const wsHeartbeat = setInterval(() => {
    for (const [ws, conn] of clientsByWs.entries()) {
      if (!conn.isAlive) {
        ws.terminate();
        continue;
      }
      conn.isAlive = false;
      try {
        ws.ping();
      } catch {
        ws.terminate();
      }
    }
  }, 25_000);
  wsHeartbeat.unref?.();

  wss.on('connection', (ws) => {
    const conn: ClientConn = { ws, playerId: null, subscribedLobby: false, isAlive: true };
    clientsByWs.set(ws, conn);

    ws.on('pong', () => {
      conn.isAlive = true;
    });

    ws.on('message', (raw) => {
      conn.isAlive = true;
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        send(ws, { type: 'error', message: '消息格式错误' });
        return;
      }

      if (msg.type === 'ping') {
        send(ws, { type: 'pong', ts: msg.ts });
        return;
      }

      if (msg.type === 'auth') {
        const { token, profile } = store.authUser({
          token: msg.token,
          name: msg.name,
          avatarColor: msg.avatarColor,
          agentBadge: msg.agentBadge,
          inviteRef: msg.inviteRef,
        });
        conn.playerId = profile.playerId;
        let set = socketsByPlayer.get(profile.playerId);
        if (!set) {
          set = new Set();
          socketsByPlayer.set(profile.playerId, set);
        }
        set.add(ws);
        rooms.handleReconnect(profile.playerId);
        send(ws, { type: 'welcome', token, profile });
        return;
      }

      if (!conn.playerId) {
        send(ws, { type: 'error', message: '请先完成连接鉴权' });
        return;
      }

      const pid = conn.playerId;

      switch (msg.type) {
        case 'update_profile': {
          const updated = store.updateProfile(pid, {
            name: msg.name,
            avatarColor: msg.avatarColor,
            agentBadge: msg.agentBadge,
          });
          if (updated) sendToPlayer(pid, { type: 'profile_updated', profile: updated });
          break;
        }
        case 'claim_relief': {
          const r = store.claimRelief(pid);
          if (!r.ok) {
            send(ws, { type: 'error', message: r.message ?? '领取失败' });
          } else if (r.profile) {
            sendToPlayer(pid, { type: 'profile_updated', profile: r.profile });
          }
          break;
        }
        case 'subscribe_lobby': {
          conn.subscribedLobby = true;
          send(ws, { type: 'lobby_update', tables: rooms.getLobbySummaries() });
          break;
        }
        case 'create_private_room': {
          const created = rooms.createPrivateRoom({
            name: msg.name,
            sb: msg.sb,
            bb: msg.bb,
            minBuyIn: msg.minBuyIn,
            maxBuyIn: msg.maxBuyIn,
            fillAiCount: msg.fillAiCount,
          });
          send(ws, { type: 'room_created', tableId: created.tableId, roomCode: created.roomCode });
          break;
        }
        case 'join_by_code': {
          const tid = rooms.resolveRoomCode(msg.roomCode);
          if (!tid) {
            send(ws, { type: 'error', message: `房间号 ${msg.roomCode} 不存在` });
            break;
          }
          const j = rooms.joinTable(pid, tid);
          if (!j.ok) send(ws, { type: 'error', message: j.error ?? '进桌失败' });
          break;
        }
        case 'join_table': {
          const j = rooms.joinTable(pid, msg.tableId);
          if (!j.ok) send(ws, { type: 'error', message: j.error ?? '进桌失败' });
          break;
        }
        case 'leave_table': {
          rooms.leaveTable(pid);
          break;
        }
        case 'sit_down': {
          const s = rooms.sitDown(pid, msg.seatIndex, msg.buyIn);
          if (!s.ok) send(ws, { type: 'error', message: s.error ?? '入座失败' });
          break;
        }
        case 'stand_up': {
          rooms.standUp(pid);
          break;
        }
        case 'action': {
          const a = rooms.handleAction(pid, msg.action);
          if (!a.ok) send(ws, { type: 'error', message: a.error ?? '操作无效' });
          break;
        }
        case 'show_cards': {
          rooms.handleShowCards(pid);
          break;
        }
        case 'get_history': {
          send(ws, { type: 'history_data', receipts: rooms.getHistoryForTable(msg.tableId) });
          break;
        }
        case 'get_leaderboard': {
          send(ws, { type: 'leaderboard_data', data: store.getLeaderboard(pid) });
          break;
        }
      }
    });

    ws.on('close', () => {
      clientsByWs.delete(ws);
      if (conn.playerId) {
        const set = socketsByPlayer.get(conn.playerId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) {
            socketsByPlayer.delete(conn.playerId);
            rooms.handleDisconnect(conn.playerId);
          }
        }
      }
    });
  });

  const shutdown = async () => {
    clearInterval(wsHeartbeat);
    rooms.shutdown();
    store.flushNow();
    for (const ws of clientsByWs.keys()) {
      try {
        ws.close(1001, 'Server shutting down');
      } catch {
        // ignore
      }
    }
    await new Promise<void>((resolve) => {
      wss.close(() => {
        server.close(() => resolve());
      });
    });
  };

  return { app, server, wss, store, rooms, shutdown };
}
