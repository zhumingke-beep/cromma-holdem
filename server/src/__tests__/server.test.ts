import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { ClientMessage, ServerMessage, TableSnapshot } from '@cromma-holdem/shared';
import { createPokerServer } from '../server.js';

function createWsHelper(url: string) {
  const ws = new WebSocket(url);
  const queue: ServerMessage[] = [];
  const waiters: Array<(msg: ServerMessage) => void> = [];

  ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString()) as ServerMessage;
    const waiter = waiters.shift();
    if (waiter) waiter(msg);
    else queue.push(msg);
  });

  const openPromise = new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });

  const nextOfType = <T extends ServerMessage['type']>(
    type: T,
    predicate?: (m: Extract<ServerMessage, { type: T }>) => boolean,
    timeoutMs = 5000,
  ): Promise<Extract<ServerMessage, { type: T }>> =>
    new Promise((resolve, reject) => {
      const checkExisting = () => {
        const idx = queue.findIndex(
          (m) => m.type === type && (!predicate || predicate(m as Extract<ServerMessage, { type: T }>)),
        );
        if (idx >= 0) {
          const [found] = queue.splice(idx, 1);
          resolve(found as Extract<ServerMessage, { type: T }>);
          return true;
        }
        return false;
      };
      if (checkExisting()) return;

      const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${type}`)), timeoutMs);
      const poll = (msg: ServerMessage) => {
        if (msg.type === type && (!predicate || predicate(msg as Extract<ServerMessage, { type: T }>))) {
          clearTimeout(timer);
          resolve(msg as Extract<ServerMessage, { type: T }>);
        } else {
          queue.push(msg);
          waiters.push(poll);
        }
      };
      waiters.push(poll);
    });

  const send = (msg: ClientMessage) => ws.send(JSON.stringify(msg));
  const close = () => ws.close();

  return { ws, openPromise, nextOfType, send, close };
}

describe('Authoritative WebSocket Multiplayer Server', () => {
  let tmpDir: string;
  let baseUrl: string;
  let httpBaseUrl: string;
  let closeServer: () => Promise<void>;

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cromma-poker-test-'));
    const { server, shutdown } = createPokerServer(tmpDir);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 3889;
    baseUrl = `ws://127.0.0.1:${port}/ws`;
    httpBaseUrl = `http://127.0.0.1:${port}`;
    closeServer = shutdown;
  });

  afterAll(async () => {
    await closeServer();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('creates a private room, joins via 6-digit code, masks opponent cards, and settles a real 2-player hand', async () => {
    const c1 = createWsHelper(baseUrl);
    const c2 = createWsHelper(baseUrl);
    await Promise.all([c1.openPromise, c2.openPromise]);

    c1.send({ type: 'auth', name: 'Alice' });
    c2.send({ type: 'auth', name: 'Bob' });
    const w1 = await c1.nextOfType('welcome');
    const w2 = await c2.nextOfType('welcome');
    expect(w1.profile.coins).toBe(2000);
    expect(w2.profile.coins).toBe(2000);

    // Alice creates private room with 0 AI
    c1.send({
      type: 'create_private_room',
      name: 'Test Room',
      sb: 5,
      bb: 10,
      minBuyIn: 100,
      maxBuyIn: 1000,
      fillAiCount: 0,
    });
    const created = await c1.nextOfType('room_created');
    expect(created.roomCode).toHaveLength(6);

    // Alice joins by tableId, Bob joins by 6-digit roomCode
    c1.send({ type: 'join_table', tableId: created.tableId });
    c2.send({ type: 'join_by_code', roomCode: created.roomCode });
    await c1.nextOfType('table_snapshot');
    await c2.nextOfType('table_snapshot');

    // Both sit down -> hand auto-starts!
    c1.send({ type: 'sit_down', seatIndex: 5, buyIn: 500 });
    c2.send({ type: 'sit_down', seatIndex: 1, buyIn: 500 });

    const snap1: TableSnapshot = (
      await c1.nextOfType('table_snapshot', (m) => m.snapshot.street === 'preflop')
    ).snapshot;
    const snap2: TableSnapshot = (
      await c2.nextOfType('table_snapshot', (m) => m.snapshot.street === 'preflop')
    ).snapshot;

    // Verify anti-cheat card masking: Alice sees her own cards, NOT Bob's!
    expect(snap1.seats[5]!.holeCards).toHaveLength(2);
    expect(snap1.seats[1]!.holeCards).toBeNull();
    expect(snap2.seats[1]!.holeCards).toHaveLength(2);
    expect(snap2.seats[5]!.holeCards).toBeNull();

    // Acting player folds -> instant fold-win thermal receipt!
    const actorClient = snap1.actingSeat === 5 ? c1 : c2;
    actorClient.send({ type: 'action', action: { type: 'fold' } });

    const settled = (
      await c1.nextOfType('table_snapshot', (m) => m.snapshot.activeReceipt !== null)
    ).snapshot;
    expect(settled.activeReceipt!.isFoldWin).toBe(true);
    expect(settled.activeReceipt!.pot).toBe(15);

    // Query leaderboard
    c1.send({ type: 'get_leaderboard' });
    const lb = await c1.nextOfType('leaderboard_data');
    expect(lb.data.coinBalance.length).toBeGreaterThan(0);
    expect(lb.data.netProfit.length).toBeGreaterThan(0);

    c1.close();
    c2.close();
  });

  it('keeps private room & player seat alive during brief WeChat background disconnect and exposes safe /api/wechat/jssdk', async () => {
    // 1. Verify /api/wechat/jssdk & /api/health work cleanly without env secrets
    const jssdkRes = await fetch(`${httpBaseUrl}/api/wechat/jssdk?url=${encodeURIComponent('https://poker.example.com/')}`);
    expect(jssdkRes.status).toBe(200);
    const jssdkJson = (await jssdkRes.json()) as { enabled: boolean };
    expect(jssdkJson.enabled).toBe(false);

    // 2. Host creates private room, joins, sits down, then disconnects briefly (switching to WeChat to paste link!)
    const host = createWsHelper(baseUrl);
    await host.openPromise;
    host.send({ type: 'auth', name: 'HostWeChat' });
    const hostWelcome = await host.nextOfType('welcome');

    host.send({
      type: 'create_private_room',
      name: 'WeChat Squad',
      sb: 5,
      bb: 10,
      minBuyIn: 100,
      maxBuyIn: 1000,
      fillAiCount: 0,
    });
    const created = await host.nextOfType('room_created');
    host.send({ type: 'join_table', tableId: created.tableId });
    await host.nextOfType('table_snapshot');
    host.send({ type: 'sit_down', seatIndex: 5, buyIn: 400 });
    await host.nextOfType('table_snapshot', (m) => m.snapshot.seats[5]?.playerId === hostWelcome.profile.playerId);

    // Simulate host switching to WeChat chat -> WS drops briefly
    host.close();
    await new Promise((r) => setTimeout(r, 120));

    // Friend clicks WeChat invite link with 6-digit roomCode while host is away -> room MUST still exist!
    const friend = createWsHelper(baseUrl);
    await friend.openPromise;
    friend.send({ type: 'auth', name: 'FriendWeChat' });
    await friend.nextOfType('welcome');
    friend.send({ type: 'join_by_code', roomCode: created.roomCode });
    const friendSnap = (await friend.nextOfType('table_snapshot')).snapshot;
    expect(friendSnap.roomCode).toBe(created.roomCode);
    // Host's seat is still preserved inside the 60s reconnect grace window!
    expect(friendSnap.seats[5]?.playerId).toBe(hostWelcome.profile.playerId);

    // Host returns to WeChat H5 -> reconnects with saved token & rejoins seamlessly
    const hostRe = createWsHelper(baseUrl);
    await hostRe.openPromise;
    hostRe.send({ type: 'auth', token: hostWelcome.token });
    await hostRe.nextOfType('welcome');
    hostRe.send({ type: 'join_table', tableId: created.tableId });
    const reSnap = (await hostRe.nextOfType('table_snapshot')).snapshot;
    expect(reSnap.seats[5]?.connected).toBe(true);
    expect(reSnap.seats[5]?.chips).toBe(400);

    friend.close();
    hostRe.close();
  });

  it('grants zero-cooldown 2,000 free chip relief whenever balance drops below 1,000', async () => {
    const c = createWsHelper(baseUrl);
    await c.openPromise;
    c.send({ type: 'auth', name: 'BustedFriend' });
    const w = await c.nextOfType('welcome');
    expect(w.profile.coins).toBe(2000);

    // Create a room and buy in 1,500 so wallet drops to 500 (< 1,000)
    c.send({
      type: 'create_private_room',
      name: 'Rebuy Room',
      sb: 5,
      bb: 10,
      minBuyIn: 100,
      maxBuyIn: 2000,
      fillAiCount: 0,
    });
    const room = await c.nextOfType('room_created');
    c.send({ type: 'join_table', tableId: room.tableId });
    await c.nextOfType('table_snapshot');
    c.send({ type: 'sit_down', seatIndex: 5, buyIn: 1500 });
    const afterBuy = await c.nextOfType('profile_updated');
    expect(afterBuy.profile.coins).toBe(500);

    // Claim relief -> immediately adds +2,000 -> 2,500!
    c.send({ type: 'claim_relief' });
    const afterRelief = await c.nextOfType('profile_updated');
    expect(afterRelief.profile.coins).toBe(2500);

    c.close();
  });
});
