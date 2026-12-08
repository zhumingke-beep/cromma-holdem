import {
  AI_PERSONAS,
  PokerTableEngine,
  decideAiAction,
  type ClientMessage,
  type HandReceipt,
  type LeaderboardPayload,
  type PlayerActionInput,
  type ServerMessage,
  type TableSnapshot,
  type TableSummary,
  type UserProfile,
} from '@cromma-holdem/shared';

export type ConnectionStatus = 'connecting' | 'connected' | 'offline';

export interface GameClientCallbacks {
  onStatus: (status: ConnectionStatus) => void;
  onProfile: (profile: UserProfile) => void;
  onLobby: (tables: TableSummary[]) => void;
  onSnapshot: (snapshot: TableSnapshot) => void;
  onHistory: (receipts: HandReceipt[]) => void;
  onLeaderboard: (data: LeaderboardPayload) => void;
  onRoomCreated: (tableId: string, roomCode: string) => void;
  onError: (msg: string) => void;
}

function normalizeWsUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('ws://') || trimmed.startsWith('wss://')) {
    return trimmed.endsWith('/ws') ? trimmed : `${trimmed}/ws`;
  }
  if (trimmed.startsWith('https://')) {
    const u = `wss://${trimmed.slice('https://'.length)}`;
    return u.endsWith('/ws') ? u : `${u}/ws`;
  }
  if (trimmed.startsWith('http://')) {
    const u = `ws://${trimmed.slice('http://'.length)}`;
    return u.endsWith('/ws') ? u : `${u}/ws`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss://' : 'ws://';
  const u = `${proto}${trimmed}`;
  return u.endsWith('/ws') ? u : `${u}/ws`;
}

function getDefaultWsUrl(): string {
  const params = new URLSearchParams(window.location.search);
  const queryServer = params.get('server');
  if (queryServer && queryServer.trim()) {
    const normalized = normalizeWsUrl(queryServer);
    try {
      localStorage.setItem('cromma_server_url', normalized);
    } catch {
      // ignore storage errors
    }
    return normalized;
  }

  const custom = localStorage.getItem('cromma_server_url');
  if (custom && custom.trim()) return normalizeWsUrl(custom);

  const envWs = (import.meta.env?.VITE_DEFAULT_WS_URL as string | undefined)?.trim();
  if (envWs) return normalizeWsUrl(envWs);

  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

function createOfflineFallbackProfile(): UserProfile {
  const storedName = localStorage.getItem('cromma_player_name') || 'Player';
  return {
    playerId: 'local_hero',
    name: storedName,
    avatarColor: '#6C7A89',
    avatarInitial: storedName.slice(0, 1).toUpperCase() || 'P',
    agentBadge: 'Cromma Mobile',
    coins: 2000,
    handsPlayed: 0,
    handsWon: 0,
    netProfit: 0,
    biggestPot: 0,
    inviteCode: 'DC156F',
    invitedCount: 0,
    lastReliefAt: 0,
  };
}

function createOfflineLobbySummary(): TableSummary[] {
  const seats = Array.from({ length: 9 }, (_, idx) => {
    const bot = AI_PERSONAS.find((b) => b.defaultSeat === idx);
    if (!bot) return { seatIndex: idx, occupied: false };
    return {
      seatIndex: idx,
      occupied: true,
      name: bot.name,
      avatarColor: bot.avatarColor,
      avatarInitial: bot.avatarInitial,
      aiModel: bot.id,
      chips: 2000,
    };
  });

  return [
    {
      tableId: 'single',
      name: '单人模式',
      mode: 'single',
      blinds: [5, 10],
      buyInRange: [2000, 2000],
      startingChips: 2000,
      handNumber: 0,
      isPlaying: true,
      occupiedCount: 8,
      maxSeats: 9,
      spectatorCount: 0,
      seats,
    },
  ];
}

export class CrommaPokerClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private pongWatchdogTimer: number | null = null;
  private reconnectAttempts = 0;
  private cb: GameClientCallbacks;
  private profile: UserProfile = createOfflineFallbackProfile();
  private status: ConnectionStatus = 'connecting';
  private activeMode: 'none' | 'single' | 'online' = 'none';
  private activeOnlineTableId: string | null = null;
  private pendingRoomCode: string | null = null;
  private lifecycleBound = false;

  // Local 1:1 Single-Player 8-AI Engine (runs smoothly even offline!)
  private localEngine: PokerTableEngine | null = null;
  private localTimers: number[] = [];

  constructor(cb: GameClientCallbacks) {
    this.cb = cb;
    this.bindLifecycleHandlers();
  }

  private onVisibilityWake = () => {
    if (document.visibilityState !== 'visible') return;
    // Returning from WeChat chat / screen lock: verify socket liveness immediately!
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      if (this.reconnectTimer !== null) {
        window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.connect();
      return;
    }
    this.probeSocketHealth();
  };

  private onNetworkOnline = () => {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.reconnectAttempts = 0;
      if (this.reconnectTimer !== null) {
        window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.connect();
    }
  };

  private bindLifecycleHandlers(): void {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;
    document.addEventListener('visibilitychange', this.onVisibilityWake);
    window.addEventListener('pageshow', this.onVisibilityWake);
    window.addEventListener('online', this.onNetworkOnline);
  }

  private unbindLifecycleHandlers(): void {
    if (!this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = false;
    document.removeEventListener('visibilitychange', this.onVisibilityWake);
    window.removeEventListener('pageshow', this.onVisibilityWake);
    window.removeEventListener('online', this.onNetworkOnline);
  }

  private probeSocketHealth(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    if (this.pongWatchdogTimer !== null) {
      window.clearTimeout(this.pongWatchdogTimer);
    }
    this.send({ type: 'ping', ts: Date.now() });
    this.pongWatchdogTimer = window.setTimeout(() => {
      this.pongWatchdogTimer = null;
      // Silent mobile NAT drop detected -> force crisp reconnect!
      this.connect();
    }, 3200);
  }

  queueRoomCode(roomCode: string): void {
    const clean = roomCode.trim().toUpperCase();
    if (!clean) return;
    this.pendingRoomCode = clean;
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.status === 'connected') {
      this.flushPendingRoomJoin();
    }
  }

  private flushPendingRoomJoin(): void {
    if (!this.pendingRoomCode) return;
    const code = this.pendingRoomCode;
    this.pendingRoomCode = null;
    this.stopLocalEngine();
    this.activeMode = 'online';
    this.send({ type: 'join_by_code', roomCode: code });
  }

  connect(): void {
    this.cleanupWs();
    this.setStatus('connecting');

    let url: string;
    try {
      url = getDefaultWsUrl();
    } catch {
      this.fallbackOffline();
      return;
    }

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.setStatus('connected');
        const token = localStorage.getItem('cromma_auth_token') || undefined;
        const name = localStorage.getItem('cromma_player_name') || undefined;
        const params = new URLSearchParams(window.location.search);
        const inviteRef = params.get('invite') || undefined;
        this.send({ type: 'auth', token, name, inviteRef });
        this.startPing();
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as ServerMessage;
          this.handleServerMessage(msg);
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        // onclose will handle reconnect
      };

      ws.onclose = () => {
        this.stopPing();
        if (this.activeMode === 'online') {
          // Stay on table screen while silently auto-reconnecting (WeChat background switch friendly!)
          this.setStatus('connecting');
        } else {
          this.fallbackOffline();
        }
        this.scheduleReconnect();
      };
    } catch {
      this.fallbackOffline();
      this.scheduleReconnect();
    }
  }

  disconnect(): void {
    this.unbindLifecycleHandlers();
    this.stopLocalEngine();
    this.cleanupWs();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private cleanupWs(): void {
    this.stopPing();
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onerror = null;
      this.ws.onclose = null;
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
  }

  private setStatus(s: ConnectionStatus): void {
    this.status = s;
    this.cb.onStatus(s);
  }

  private fallbackOffline(): void {
    this.setStatus('offline');
    this.cb.onProfile(this.profile);
    this.cb.onLobby(createOfflineLobbySummary());
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    const delayMs = Math.min(4000, 1000 + this.reconnectAttempts * 700);
    this.reconnectAttempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delayMs);
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      this.send({ type: 'ping', ts: Date.now() });
    }, 15000);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.pongWatchdogTimer !== null) {
      window.clearTimeout(this.pongWatchdogTimer);
      this.pongWatchdogTimer = null;
    }
  }

  private send(msg: ClientMessage): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  private handleServerMessage(msg: ServerMessage): void {
    switch (msg.type) {
      case 'pong':
        if (this.pongWatchdogTimer !== null) {
          window.clearTimeout(this.pongWatchdogTimer);
          this.pongWatchdogTimer = null;
        }
        break;
      case 'welcome':
        localStorage.setItem('cromma_auth_token', msg.token);
        localStorage.setItem('cromma_player_name', msg.profile.name);
        this.profile = msg.profile;
        this.cb.onProfile(msg.profile);
        this.send({ type: 'subscribe_lobby' });
        if (this.pendingRoomCode) {
          this.flushPendingRoomJoin();
        } else if (this.activeMode === 'online' && this.activeOnlineTableId) {
          // Seamlessly snap back into active online room/seat after WeChat background wake!
          this.send({ type: 'join_table', tableId: this.activeOnlineTableId });
        }
        break;
      case 'profile_updated':
        localStorage.setItem('cromma_player_name', msg.profile.name);
        this.profile = msg.profile;
        this.cb.onProfile(msg.profile);
        break;
      case 'lobby_update':
        this.cb.onLobby(msg.tables);
        break;
      case 'room_created':
        this.cb.onRoomCreated(msg.tableId, msg.roomCode);
        break;
      case 'table_snapshot':
        if (this.activeMode === 'online') {
          this.activeOnlineTableId = msg.snapshot.tableId;
          this.cb.onSnapshot(msg.snapshot);
        }
        break;
      case 'history_data':
        this.cb.onHistory(msg.receipts);
        break;
      case 'leaderboard_data':
        this.cb.onLeaderboard(msg.data);
        break;
      case 'error':
        this.cb.onError(msg.message);
        break;
    }
  }

  // ==================== PUBLIC ACTIONS ====================

  updateProfile(patch: { name?: string; avatarColor?: string; agentBadge?: string }): void {
    if (patch.name) {
      localStorage.setItem('cromma_player_name', patch.name);
      this.profile = {
        ...this.profile,
        name: patch.name,
        avatarInitial: patch.name.slice(0, 1).toUpperCase() || 'P',
      };
    }
    if (patch.avatarColor) this.profile.avatarColor = patch.avatarColor;
    if (patch.agentBadge !== undefined) this.profile.agentBadge = patch.agentBadge;
    this.cb.onProfile(this.profile);
    this.send({ type: 'update_profile', ...patch });
  }

  claimRelief(): void {
    if (!this.send({ type: 'claim_relief' })) {
      this.cb.onError('当前处于离线模式，联网后可领取每日救济金');
    }
  }

  requestLeaderboard(): void {
    if (!this.send({ type: 'get_leaderboard' })) {
      this.cb.onError('排行榜需要连接服务器');
    }
  }

  createPrivateRoom(params: {
    name: string;
    sb: number;
    bb: number;
    minBuyIn: number;
    maxBuyIn: number;
    fillAiCount: number;
  }): void {
    if (!this.send({ type: 'create_private_room', ...params })) {
      this.cb.onError('请先连接联网服务器后再创建好友房');
    }
  }

  joinByRoomCode(roomCode: string): void {
    const clean = roomCode.trim().toUpperCase();
    if (!clean) return;
    this.stopLocalEngine();
    this.activeMode = 'online';
    this.activeOnlineTableId = null;
    if (!this.send({ type: 'join_by_code', roomCode: clean })) {
      // Queue until WS connects instead of throwing an error on slow mobile 4G!
      this.pendingRoomCode = clean;
      this.cb.onError('正在连接联机服务器，连接后将自动进入房间...');
    }
  }

  joinTable(tableId: string): void {
    if (tableId === 'single') {
      this.activeOnlineTableId = null;
      this.pendingRoomCode = null;
      this.send({ type: 'leave_table' });
      this.startLocalSinglePlayer();
      return;
    }
    this.stopLocalEngine();
    this.activeMode = 'online';
    this.activeOnlineTableId = tableId;
    if (!this.send({ type: 'join_table', tableId })) {
      this.activeMode = 'none';
      this.activeOnlineTableId = null;
      this.cb.onError('联网牌桌需要连接服务器，你可以先体验「单人模式」');
    }
  }

  leaveTable(): void {
    if (this.activeMode === 'single') {
      this.stopLocalEngine();
    } else if (this.activeMode === 'online') {
      this.send({ type: 'leave_table' });
    }
    this.activeMode = 'none';
    this.activeOnlineTableId = null;
    this.pendingRoomCode = null;
  }

  sitDown(seatIndex: number, buyIn: number): void {
    if (this.activeMode === 'online') {
      this.send({ type: 'sit_down', seatIndex, buyIn });
    }
  }

  standUp(): void {
    if (this.activeMode === 'online') {
      this.send({ type: 'stand_up' });
    }
  }

  act(action: PlayerActionInput): void {
    if (this.activeMode === 'single') {
      if (!this.localEngine) return;
      const res = this.localEngine.applyAction(this.profile.playerId, action);
      if (!res.ok && res.error) {
        this.cb.onError(res.error);
        return;
      }
      this.emitLocalSnapshot();
      this.driveLocalLoop();
      return;
    }
    this.send({ type: 'action', action });
  }

  showWinnerCards(): void {
    if (this.activeMode === 'single') {
      if (this.localEngine?.showWinnerCards(this.profile.playerId)) {
        this.emitLocalSnapshot();
      }
      return;
    }
    this.send({ type: 'show_cards' });
  }

  requestHistory(tableId?: string): void {
    if (this.activeMode === 'single' && this.localEngine) {
      this.cb.onHistory(this.localEngine.getHistory());
      return;
    }
    this.send({ type: 'get_history', tableId });
  }

  // ==================== LOCAL 1:1 SINGLE-PLAYER 8-AI ENGINE ====================

  private startLocalSinglePlayer(): void {
    this.stopLocalEngine();
    this.activeMode = 'single';

    const engine = new PokerTableEngine({
      tableId: 'single',
      name: '单人模式',
      mode: 'single',
      blinds: [5, 10],
      buyInRange: [2000, 2000],
      startingChips: 2000,
      turnDurationMs: 25000,
    });

    for (const bot of AI_PERSONAS) {
      engine.sitDown(
        bot.defaultSeat,
        {
          playerId: bot.playerId,
          name: bot.name,
          avatarColor: bot.avatarColor,
          avatarInitial: bot.avatarInitial,
          aiModel: bot.id,
        },
        2000,
      );
    }

    engine.sitDown(
      5,
      {
        playerId: this.profile.playerId,
        name: this.profile.name,
        avatarColor: this.profile.avatarColor,
        avatarInitial: this.profile.avatarInitial,
        agentBadge: this.profile.agentBadge,
      },
      2000,
    );

    engine.onReceiptSettled = () => {
      this.scheduleLocalSettlementCycle();
    };

    this.localEngine = engine;
    engine.startHand();
    this.emitLocalSnapshot();
    this.driveLocalLoop();
  }

  private stopLocalEngine(): void {
    for (const t of this.localTimers) window.clearTimeout(t);
    this.localTimers = [];
    this.localEngine = null;
  }

  private addLocalTimer(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.localTimers = this.localTimers.filter((x) => x !== id);
      fn();
    }, ms);
    this.localTimers.push(id);
  }

  private emitLocalSnapshot(): void {
    if (!this.localEngine || this.activeMode !== 'single') return;
    this.cb.onSnapshot(this.localEngine.getSnapshotFor(this.profile.playerId));
  }

  private driveLocalLoop(): void {
    if (!this.localEngine || this.activeMode !== 'single') return;
    const actingSeat = this.localEngine.getActingSeat();
    const actingId = this.localEngine.getActingPlayerId();
    if (actingSeat === null || !actingId) return;
    if (actingId === this.profile.playerId) return; // Wait for human input (never auto-folds in single-player!)

    // Adaptive CrommaCode rhythm: wait slightly longer after hole deal or new street deal
    // so player can enjoy the robotic arm dealing & 3D card flips before AI acts!
    const snapNow = this.localEngine.getSnapshotFor(this.profile.playerId);
    const lastEv = snapNow.vfxEvents[snapNow.vfxEvents.length - 1];
    let baseDelay = 780 + Math.floor(Math.random() * 480);
    if (lastEv?.type === 'hole_cards_dealt') {
      baseDelay = 1350;
    } else if (lastEv?.type === 'board_dealt') {
      baseDelay = lastEv.street === 'flop' ? 2150 : 1250;
    } else if (lastEv?.type === 'player_fold_laser') {
      baseDelay = 860 + Math.floor(Math.random() * 320);
    }

    this.addLocalTimer(() => {
      if (!this.localEngine || this.activeMode !== 'single') return;
      const curSeat = this.localEngine.getActingSeat();
      const curId = this.localEngine.getActingPlayerId();
      if (curSeat === null || !curId || curId !== actingId) return;
      const snap = this.localEngine.getSnapshotFor(curId);
      const hole = this.localEngine.getHoleCardsForSeat(curSeat);
      if (!hole) return;
      const decision = decideAiAction(snap, curSeat, hole);
      this.localEngine.applyAction(curId, decision);
      this.emitLocalSnapshot();
      this.driveLocalLoop();
    }, baseDelay);
  }

  private scheduleLocalSettlementCycle(): void {
    if (!this.localEngine || this.activeMode !== 'single') return;
    const snap = this.localEngine.getSnapshotFor(this.profile.playerId);
    const receipt = this.localEngine.getActiveReceipt();
    // Account for multi-street All-In runout choreography so user always gets ~5s to enjoy the Thermal Receipt!
    const recentBoards = snap.vfxEvents.filter(
      (e) => e.type === 'board_dealt' && Date.now() - e.ts < 800,
    ).length;
    const extraRunoutMs = recentBoards >= 3 ? 4400 : recentBoards === 2 ? 2800 : recentBoards === 1 ? 1400 : 0;
    const holdMs = (receipt && !receipt.isFoldWin ? 6800 : 5600) + extraRunoutMs;
    this.addLocalTimer(() => {
      if (!this.localEngine || this.activeMode !== 'single') return;
      this.localEngine.triggerReceiptBurn();
      this.emitLocalSnapshot();

      this.addLocalTimer(() => {
        if (!this.localEngine || this.activeMode !== 'single') return;
        this.localEngine.clearReceipt();
        const snap = this.localEngine.getSnapshotFor(this.profile.playerId);
        for (const s of snap.seats) {
          if (s.playerId && s.chips <= 0) {
            this.localEngine.topUpSeat(s.playerId, 2000);
          }
        }
        this.localEngine.startHand();
        this.emitLocalSnapshot();
        this.driveLocalLoop();
      }, 1750);
    }, holdMs);
  }
}
