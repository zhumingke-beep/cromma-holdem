import crypto from 'node:crypto';
import {
  AI_PERSONAS,
  PokerTableEngine,
  decideAiAction,
  type HandReceipt,
  type PlayerActionInput,
  type TableSnapshot,
  type TableSummary,
} from '@cromma-holdem/shared';
import type { PersistentStore } from './store.js';

interface ManagedTable {
  engine: PokerTableEngine;
  turnTimer: NodeJS.Timeout | null;
  aiTimer: NodeJS.Timeout | null;
  settlementTimer: NodeJS.Timeout | null;
  burnTimer: NodeJS.Timeout | null;
  idleCleanupTimer: NodeJS.Timeout | null;
  viewers: Set<string>;
  aiPlayerIds: Set<string>;
  isPrivate: boolean;
  createdAt: number;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i]! % chars.length];
  }
  return code;
}

export class RoomManager {
  private tables = new Map<string, ManagedTable>();
  private roomCodeMap = new Map<string, string>(); // code -> tableId
  private playerTableMap = new Map<string, string>(); // playerId -> tableId
  private disconnectTimers = new Map<string, NodeJS.Timeout>(); // playerId -> grace timer
  private store: PersistentStore;
  private readonly disconnectGraceMs: number;
  private readonly privateRoomIdleMs: number;

  onBroadcastTable?: (tableId: string, viewerIds: Set<string>, getSnapshot: (pid: string) => TableSnapshot) => void;
  onBroadcastLobby?: (summaries: TableSummary[]) => void;
  onProfileChanged?: (playerId: string) => void;

  constructor(
    store: PersistentStore,
    opts?: { disconnectGraceMs?: number; privateRoomIdleMs?: number },
  ) {
    this.store = store;
    this.disconnectGraceMs = opts?.disconnectGraceMs ?? 60_000; // 60s WeChat background-switch grace
    this.privateRoomIdleMs = opts?.privateRoomIdleMs ?? 5 * 60_000; // 5m private room survival while sharing link
    this.initPublicTables();
  }

  private initPublicTables(): void {
    const publicConfigs = [
      { tableId: 'small-1', name: '小额桌 1', blinds: [1, 2] as [number, number], buyInRange: [5, 300] as [number, number] },
      { tableId: 'small-2', name: '小额桌 2', blinds: [1, 2] as [number, number], buyInRange: [5, 300] as [number, number] },
      { tableId: 'rookie-1', name: '德州新手 1', blinds: [5, 10] as [number, number], buyInRange: [100, 1250] as [number, number] },
      { tableId: 'rookie-2', name: '德州新手 2', blinds: [5, 10] as [number, number], buyInRange: [100, 1250] as [number, number] },
    ];

    for (const cfg of publicConfigs) {
      this.registerTable(
        new PokerTableEngine({
          tableId: cfg.tableId,
          name: cfg.name,
          mode: 'public',
          blinds: cfg.blinds,
          buyInRange: cfg.buyInRange,
          turnDurationMs: 22000,
        }),
        false,
      );
    }
  }

  private registerTable(engine: PokerTableEngine, isPrivate: boolean): ManagedTable {
    const managed: ManagedTable = {
      engine,
      turnTimer: null,
      aiTimer: null,
      settlementTimer: null,
      burnTimer: null,
      idleCleanupTimer: null,
      viewers: new Set(),
      aiPlayerIds: new Set(),
      isPrivate,
      createdAt: Date.now(),
    };

    engine.onReceiptSettled = (receipt, chipChanges) => {
      // Only count multiplayer public/private hands with real humans for leaderboard stats
      this.store.recordHandSettlement(receipt, chipChanges, true);
      this.scheduleSettlementCycle(managed);
    };

    this.tables.set(engine.config.tableId, managed);
    if (engine.config.roomCode) {
      this.roomCodeMap.set(engine.config.roomCode, engine.config.tableId);
    }
    return managed;
  }

  getSinglePlayerPreviewSummary(): TableSummary {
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

    return {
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
    };
  }

  getLobbySummaries(): TableSummary[] {
    const list: TableSummary[] = [this.getSinglePlayerPreviewSummary()];
    for (const m of this.tables.values()) {
      list.push(m.engine.getSummary());
    }
    return list;
  }

  createPrivateRoom(params: {
    name: string;
    sb: number;
    bb: number;
    minBuyIn: number;
    maxBuyIn: number;
    fillAiCount: number;
  }): { tableId: string; roomCode: string } {
    let code = generateRoomCode();
    while (this.roomCodeMap.has(code)) code = generateRoomCode();

    const tableId = `priv_${code.toLowerCase()}`;
    const sb = Math.max(1, Math.min(500, Math.floor(params.sb)));
    const bb = Math.max(sb * 2, Math.min(1000, Math.floor(params.bb)));
    const minBuyIn = Math.max(bb * 5, Math.floor(params.minBuyIn));
    const maxBuyIn = Math.max(minBuyIn, Math.floor(params.maxBuyIn));

    const engine = new PokerTableEngine({
      tableId,
      name: (params.name.trim() || `好友房 ${code}`).slice(0, 18),
      mode: 'private',
      roomCode: code,
      blinds: [sb, bb],
      buyInRange: [minBuyIn, maxBuyIn],
      turnDurationMs: 25000,
    });

    const managed = this.registerTable(engine, true);

    // Optionally seat AI bots to keep friend rooms lively
    const aiCount = Math.max(0, Math.min(7, Math.floor(params.fillAiCount)));
    const aiStartingChips = Math.min(maxBuyIn, Math.max(minBuyIn, bb * 100));
    for (let i = 0; i < aiCount; i++) {
      const bot = AI_PERSONAS[i]!;
      const botId = `${bot.playerId}_${code}`;
      engine.sitDown(
        bot.defaultSeat,
        {
          playerId: botId,
          name: bot.name,
          avatarColor: bot.avatarColor,
          avatarInitial: bot.avatarInitial,
          aiModel: bot.id,
        },
        aiStartingChips,
      );
      managed.aiPlayerIds.add(botId);
    }

    this.broadcastLobby();
    return { tableId, roomCode: code };
  }

  resolveRoomCode(code: string): string | null {
    return this.roomCodeMap.get(code.trim().toUpperCase()) ?? null;
  }

  joinTable(playerId: string, tableId: string): { ok: boolean; error?: string; snapshot?: TableSnapshot } {
    const managed = this.tables.get(tableId);
    if (!managed) return { ok: false, error: '牌桌不存在或已关闭' };
    const profile = this.store.getUser(playerId);
    if (!profile) return { ok: false, error: '请先登录' };

    this.cancelDisconnectGrace(playerId);
    if (managed.idleCleanupTimer) {
      clearTimeout(managed.idleCleanupTimer);
      managed.idleCleanupTimer = null;
    }

    const prevTableId = this.playerTableMap.get(playerId);
    if (prevTableId && prevTableId !== tableId) {
      this.leaveTable(playerId);
    }

    managed.viewers.add(playerId);
    this.playerTableMap.set(playerId, tableId);
    managed.engine.addSpectator({
      playerId: profile.playerId,
      name: profile.name,
      avatarColor: profile.avatarColor,
      avatarInitial: profile.avatarInitial,
    });
    managed.engine.setPlayerConnected(playerId, true);

    this.broadcastTable(managed);
    this.broadcastLobby();
    return { ok: true, snapshot: managed.engine.getSnapshotFor(playerId) };
  }

  private cancelDisconnectGrace(playerId: string): void {
    const existing = this.disconnectTimers.get(playerId);
    if (existing) {
      clearTimeout(existing);
      this.disconnectTimers.delete(playerId);
    }
  }

  handleReconnect(playerId: string): void {
    this.cancelDisconnectGrace(playerId);
    const tableId = this.playerTableMap.get(playerId);
    if (!tableId) return;
    const managed = this.tables.get(tableId);
    if (!managed) return;
    if (managed.idleCleanupTimer) {
      clearTimeout(managed.idleCleanupTimer);
      managed.idleCleanupTimer = null;
    }
    managed.engine.setPlayerConnected(playerId, true);
    this.broadcastTable(managed);
  }

  leaveTable(playerId: string): void {
    this.cancelDisconnectGrace(playerId);
    const tableId = this.playerTableMap.get(playerId);
    if (!tableId) return;
    this.playerTableMap.delete(playerId);
    const managed = this.tables.get(tableId);
    if (!managed) return;

    // Stand up and refund remaining stack to wallet
    const stood = managed.engine.standUp(playerId);
    if (stood.ok && stood.returnedChips > 0) {
      this.store.adjustCoins(playerId, stood.returnedChips);
      this.onProfileChanged?.(playerId);
    }
    managed.engine.removeSpectator(playerId);
    managed.viewers.delete(playerId);

    this.scheduleTurnOrAi(managed);
    this.broadcastTable(managed);
    this.broadcastLobby();

    // Keep empty private rooms alive for 5 minutes so friends clicking WeChat invite links can still enter!
    if (managed.isPrivate && managed.viewers.size === 0) {
      const hasHumanSeated = managed.engine
        .getSummary()
        .seats.some((s) => s.occupied && !s.aiModel);
      if (!hasHumanSeated && !managed.idleCleanupTimer) {
        managed.idleCleanupTimer = setTimeout(() => {
          managed.idleCleanupTimer = null;
          if (managed.viewers.size > 0) return;
          const stillHasHuman = managed.engine
            .getSummary()
            .seats.some((s) => s.occupied && !s.aiModel);
          if (stillHasHuman) return;
          this.clearTimers(managed);
          if (managed.engine.config.roomCode) {
            this.roomCodeMap.delete(managed.engine.config.roomCode);
          }
          this.tables.delete(tableId);
          this.broadcastLobby();
        }, this.privateRoomIdleMs);
        managed.idleCleanupTimer.unref?.();
      }
    }
  }

  handleDisconnect(playerId: string): void {
    const tableId = this.playerTableMap.get(playerId);
    if (!tableId) return;
    const managed = this.tables.get(tableId);
    if (!managed) return;
    managed.engine.setPlayerConnected(playerId, false);
    this.broadcastTable(managed);

    // 60s Mobile / WeChat background-switch grace period before cashing out & leaving!
    this.cancelDisconnectGrace(playerId);
    const timer = setTimeout(() => {
      this.disconnectTimers.delete(playerId);
      this.leaveTable(playerId);
    }, this.disconnectGraceMs);
    timer.unref?.();
    this.disconnectTimers.set(playerId, timer);
  }

  shutdown(): void {
    for (const timer of this.disconnectTimers.values()) clearTimeout(timer);
    this.disconnectTimers.clear();
    for (const managed of this.tables.values()) {
      this.clearTimers(managed);
    }
  }

  sitDown(playerId: string, seatIndex: number, buyIn: number): { ok: boolean; error?: string } {
    const tableId = this.playerTableMap.get(playerId);
    if (!tableId) return { ok: false, error: '未进入任何牌桌' };
    const managed = this.tables.get(tableId)!;
    const profile = this.store.getUser(playerId);
    if (!profile) return { ok: false, error: '未找到用户信息' };

    const [minBuy, maxBuy] = managed.engine.config.buyInRange;
    const cleanBuyIn = Math.floor(buyIn);
    if (cleanBuyIn < minBuy || cleanBuyIn > maxBuy) {
      return { ok: false, error: `买入范围应为 ${minBuy} – ${maxBuy}` };
    }
    if (profile.coins < cleanBuyIn) {
      return { ok: false, error: `金币不足（当前余额 ${profile.coins}）` };
    }

    const res = managed.engine.sitDown(
      seatIndex,
      {
        playerId: profile.playerId,
        name: profile.name,
        avatarColor: profile.avatarColor,
        avatarInitial: profile.avatarInitial,
        agentBadge: profile.agentBadge,
      },
      cleanBuyIn,
    );
    if (!res.ok) return res;

    this.store.adjustCoins(playerId, -cleanBuyIn);
    this.onProfileChanged?.(playerId);

    this.maybeStartNextHand(managed);
    this.broadcastTable(managed);
    this.broadcastLobby();
    return { ok: true };
  }

  standUp(playerId: string): { ok: boolean } {
    const tableId = this.playerTableMap.get(playerId);
    if (!tableId) return { ok: false };
    const managed = this.tables.get(tableId)!;
    const res = managed.engine.standUp(playerId);
    if (res.ok && res.returnedChips > 0) {
      this.store.adjustCoins(playerId, res.returnedChips);
      this.onProfileChanged?.(playerId);
    }
    this.scheduleTurnOrAi(managed);
    this.broadcastTable(managed);
    this.broadcastLobby();
    return { ok: res.ok };
  }

  handleAction(playerId: string, action: PlayerActionInput): { ok: boolean; error?: string } {
    const tableId = this.playerTableMap.get(playerId);
    if (!tableId) return { ok: false, error: '不在牌桌中' };
    const managed = this.tables.get(tableId)!;
    const res = managed.engine.applyAction(playerId, action);
    if (!res.ok) return res;

    this.scheduleTurnOrAi(managed);
    this.broadcastTable(managed);
    this.broadcastLobby();
    return { ok: true };
  }

  handleShowCards(playerId: string): boolean {
    const tableId = this.playerTableMap.get(playerId);
    if (!tableId) return false;
    const managed = this.tables.get(tableId)!;
    const ok = managed.engine.showWinnerCards(playerId);
    if (ok) this.broadcastTable(managed);
    return ok;
  }

  getHistoryForTable(tableId?: string): HandReceipt[] {
    if (tableId) {
      const m = this.tables.get(tableId);
      if (m) return m.engine.getHistory();
    }
    return this.store.getHistory(tableId);
  }

  private clearTimers(managed: ManagedTable): void {
    if (managed.turnTimer) { clearTimeout(managed.turnTimer); managed.turnTimer = null; }
    if (managed.aiTimer) { clearTimeout(managed.aiTimer); managed.aiTimer = null; }
    if (managed.settlementTimer) { clearTimeout(managed.settlementTimer); managed.settlementTimer = null; }
    if (managed.burnTimer) { clearTimeout(managed.burnTimer); managed.burnTimer = null; }
    if (managed.idleCleanupTimer) { clearTimeout(managed.idleCleanupTimer); managed.idleCleanupTimer = null; }
  }

  private maybeStartNextHand(managed: ManagedTable): void {
    if (managed.engine.getStreet() !== 'waiting') return;
    if (!managed.engine.canStartHand()) return;

    managed.engine.startHand();
    this.scheduleTurnOrAi(managed);
  }

  private scheduleTurnOrAi(managed: ManagedTable): void {
    if (managed.turnTimer) { clearTimeout(managed.turnTimer); managed.turnTimer = null; }
    if (managed.aiTimer) { clearTimeout(managed.aiTimer); managed.aiTimer = null; }

    const actingSeat = managed.engine.getActingSeat();
    const actingPlayerId = managed.engine.getActingPlayerId();
    if (actingSeat === null || !actingPlayerId) return;

    if (managed.aiPlayerIds.has(actingPlayerId)) {
      const snapNow = managed.engine.getSnapshotFor(null);
      const lastEv = snapNow.vfxEvents[snapNow.vfxEvents.length - 1];
      let delay = 850 + Math.floor(Math.random() * 520);
      if (lastEv?.type === 'hole_cards_dealt') delay = 1400;
      else if (lastEv?.type === 'board_dealt') delay = lastEv.street === 'flop' ? 2150 : 1250;

      managed.aiTimer = setTimeout(() => {
        managed.aiTimer = null;
        const currentActor = managed.engine.getActingPlayerId();
        const currentSeat = managed.engine.getActingSeat();
        if (!currentActor || currentSeat === null || currentActor !== actingPlayerId) return;
        const snap = managed.engine.getSnapshotFor(currentActor);
        const hole = managed.engine.getHoleCardsForSeat(currentSeat);
        if (!hole) return;
        const decision = decideAiAction(snap, currentSeat, hole);
        managed.engine.applyAction(currentActor, decision);
        this.scheduleTurnOrAi(managed);
        this.broadcastTable(managed);
      }, delay);
      return;
    }

    // Human player turn timeout
    managed.turnTimer = setTimeout(() => {
      managed.turnTimer = null;
      const currentActor = managed.engine.getActingPlayerId();
      if (!currentActor || currentActor !== actingPlayerId) return;
      const snap = managed.engine.getSnapshotFor(currentActor);
      const seat = snap.seats[actingSeat];
      const canCheck = seat ? snap.currentBet <= seat.bet : false;
      managed.engine.applyAction(currentActor, canCheck ? { type: 'check' } : { type: 'fold' });
      this.scheduleTurnOrAi(managed);
      this.broadcastTable(managed);
    }, managed.engine.config.turnDurationMs);
  }

  private scheduleSettlementCycle(managed: ManagedTable): void {
    if (managed.turnTimer) { clearTimeout(managed.turnTimer); managed.turnTimer = null; }
    if (managed.aiTimer) { clearTimeout(managed.aiTimer); managed.aiTimer = null; }
    if (managed.settlementTimer) { clearTimeout(managed.settlementTimer); managed.settlementTimer = null; }
    if (managed.burnTimer) { clearTimeout(managed.burnTimer); managed.burnTimer = null; }

    const snapNow = managed.engine.getSnapshotFor(null);
    const recentBoards = snapNow.vfxEvents.filter(
      (e) => e.type === 'board_dealt' && Date.now() - e.ts < 800,
    ).length;
    const extraRunoutMs = recentBoards >= 3 ? 4400 : recentBoards === 2 ? 2800 : recentBoards === 1 ? 1400 : 0;
    const receipt = managed.engine.getActiveReceipt();
    const holdMs = (receipt && !receipt.isFoldWin ? 6800 : 5600) + extraRunoutMs;
    managed.settlementTimer = setTimeout(() => {
      managed.settlementTimer = null;
      managed.engine.triggerReceiptBurn();
      this.broadcastTable(managed);

      // 2. Burn lasts 1.6s, then clear receipt, rebuy busted AI / stand up busted humans, start next hand
      managed.burnTimer = setTimeout(() => {
        managed.burnTimer = null;
        managed.engine.clearReceipt();

        const snap = managed.engine.getSnapshotFor(null);
        const [minBuy, maxBuy] = managed.engine.config.buyInRange;
        const aiTopUp = Math.min(maxBuy, Math.max(minBuy, managed.engine.config.blinds[1] * 100));

        for (const s of snap.seats) {
          if (!s.playerId) continue;
          if (s.chips <= 0) {
            if (managed.aiPlayerIds.has(s.playerId)) {
              managed.engine.topUpSeat(s.playerId, aiTopUp);
            } else {
              managed.engine.standUp(s.playerId);
              this.onProfileChanged?.(s.playerId);
            }
          }
        }

        if (managed.engine.canStartHand()) {
          managed.engine.startHand();
          this.scheduleTurnOrAi(managed);
        }
        this.broadcastTable(managed);
        this.broadcastLobby();
      }, 1700);
    }, holdMs);
  }

  private broadcastTable(managed: ManagedTable): void {
    this.onBroadcastTable?.(managed.engine.config.tableId, managed.viewers, (pid) =>
      managed.engine.getSnapshotFor(pid),
    );
  }

  private broadcastLobby(): void {
    this.onBroadcastLobby?.(this.getLobbySummaries());
  }
}
