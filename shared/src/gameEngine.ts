import { shuffleDeck } from './deck.js';
import { evaluateHand } from './evaluator.js';
import { distributePots, type PotContributor } from './potManager.js';
import type {
  AiModelId,
  Card,
  HandReceipt,
  MiniSeatPreview,
  PlayerActionInput,
  PresenceUser,
  ReceiptLedgerEntry,
  ReceiptWinner,
  SeatActionKind,
  SeatState,
  Street,
  TableMode,
  TableSnapshot,
  TableSummary,
  TableVfxEvent,
} from './types.js';

export interface TableConfig {
  tableId: string;
  name: string;
  mode: TableMode;
  roomCode?: string;
  blinds: [number, number];
  buyInRange: [number, number];
  startingChips?: number;
  maxSeats?: number;
  turnDurationMs?: number;
}

export interface PlayerIdentity {
  playerId: string;
  name: string;
  avatarColor: string;
  avatarInitial: string;
  aiModel?: AiModelId;
  agentBadge?: string;
}

interface InternalSeat {
  seatIndex: number;
  player: PlayerIdentity | null;
  chips: number;
  bet: number;
  totalCommitted: number;
  holeCards: Card[] | null;
  folded: boolean;
  foldedStreet: Street | null;
  allIn: boolean;
  inHand: boolean;
  actedThisStreet: boolean;
  connected: boolean;
  positionLabel: string;
  lastAction?: { kind: SeatActionKind; text: string; amount?: number; ts: number };
  showdownRankLabel?: string;
  pendingStandUp: boolean;
}

const POSITION_BY_COUNT: Record<number, string[]> = {
  2: ['BTN', 'BB'],
  3: ['BTN', 'SB', 'BB'],
  4: ['BTN', 'SB', 'BB', 'CO'],
  5: ['BTN', 'SB', 'BB', 'UTG', 'CO'],
  6: ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'],
  7: ['BTN', 'SB', 'BB', 'UTG', 'MP', 'HJ', 'CO'],
  8: ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO'],
  9: ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'LJ', 'HJ', 'CO'],
};

function foldStreetLabel(street: Street | null): string {
  switch (street) {
    case 'preflop': return '翻前弃';
    case 'flop': return '翻牌弃';
    case 'turn': return '转牌弃';
    case 'river': return '河牌弃';
    default: return '弃牌';
  }
}

export class PokerTableEngine {
  readonly config: Required<Pick<TableConfig, 'maxSeats' | 'turnDurationMs'>> & TableConfig;
  private seats: InternalSeat[] = [];
  private deck: Card[] = [];
  private board: Card[] = [];
  private street: Street = 'waiting';
  private handNumber = 0;
  private dealerSeat = 5;
  private sbSeat = -1;
  private bbSeat = -1;
  private actingSeat: number | null = null;
  private turnStartedAt: number | null = null;
  private centerPot = 0;
  private currentBet = 0;
  private minRaise: number;
  private activeReceipt: HandReceipt | null = null;
  private receiptBurning = false;
  private handHistory: HandReceipt[] = [];
  private vfxSeq = 0;
  private vfxEvents: TableVfxEvent[] = [];
  private spectators = new Map<string, PresenceUser>();

  onReceiptSettled?: (receipt: HandReceipt, chipChanges: Map<string, number>) => void;

  constructor(config: TableConfig) {
    this.config = {
      ...config,
      maxSeats: config.maxSeats ?? 9,
      turnDurationMs: config.turnDurationMs ?? 20000,
    };
    this.minRaise = config.blinds[1];
    for (let i = 0; i < this.config.maxSeats; i++) {
      this.seats.push(this.createEmptySeat(i));
    }
  }

  private createEmptySeat(seatIndex: number): InternalSeat {
    return {
      seatIndex,
      player: null,
      chips: 0,
      bet: 0,
      totalCommitted: 0,
      holeCards: null,
      folded: false,
      foldedStreet: null,
      allIn: false,
      inHand: false,
      actedThisStreet: false,
      connected: true,
      positionLabel: '',
      pendingStandUp: false,
    };
  }

  private pushVfx(event: Omit<TableVfxEvent, 'seq' | 'ts'>): void {
    this.vfxSeq += 1;
    this.vfxEvents.push({
      ...event,
      seq: this.vfxSeq,
      ts: Date.now(),
    });
    if (this.vfxEvents.length > 40) {
      this.vfxEvents = this.vfxEvents.slice(-40);
    }
  }

  getStreet(): Street {
    return this.street;
  }

  getHandNumber(): number {
    return this.handNumber;
  }

  getActingSeat(): number | null {
    return this.actingSeat;
  }

  getActingPlayerId(): string | null {
    if (this.actingSeat === null) return null;
    return this.seats[this.actingSeat]?.player?.playerId ?? null;
  }

  getActiveReceipt(): HandReceipt | null {
    return this.activeReceipt;
  }

  getHistory(): HandReceipt[] {
    return [...this.handHistory];
  }

  getHoleCardsForSeat(seatIndex: number): Card[] | null {
    const s = this.seats[seatIndex];
    return s?.holeCards ? [...s.holeCards] : null;
  }

  findPlayerSeat(playerId: string): number | null {
    const idx = this.seats.findIndex((s) => s.player?.playerId === playerId);
    return idx >= 0 ? idx : null;
  }

  addSpectator(user: Omit<PresenceUser, 'seated' | 'seatIndex'>): void {
    const seatIdx = this.findPlayerSeat(user.playerId);
    this.spectators.set(user.playerId, {
      ...user,
      seated: seatIdx !== null,
      seatIndex: seatIdx ?? undefined,
    });
  }

  removeSpectator(playerId: string): void {
    this.spectators.delete(playerId);
  }

  setPlayerConnected(playerId: string, connected: boolean): void {
    const idx = this.findPlayerSeat(playerId);
    if (idx !== null) {
      this.seats[idx]!.connected = connected;
    }
  }

  sitDown(seatIndex: number, player: PlayerIdentity, buyIn: number): { ok: boolean; error?: string } {
    if (seatIndex < 0 || seatIndex >= this.config.maxSeats) {
      return { ok: false, error: '无效座位号' };
    }
    if (this.findPlayerSeat(player.playerId) !== null) {
      return { ok: false, error: '你已经在牌桌座位上' };
    }
    const seat = this.seats[seatIndex]!;
    if (seat.player !== null) {
      return { ok: false, error: '该座位已被占用' };
    }
    if (buyIn <= 0) {
      return { ok: false, error: '买入筹码必须大于 0' };
    }

    seat.player = player;
    seat.chips = buyIn;
    seat.bet = 0;
    seat.totalCommitted = 0;
    seat.holeCards = null;
    seat.folded = false;
    seat.foldedStreet = null;
    seat.allIn = false;
    seat.inHand = false;
    seat.actedThisStreet = false;
    seat.connected = true;
    seat.pendingStandUp = false;
    seat.lastAction = undefined;
    seat.showdownRankLabel = undefined;

    this.spectators.set(player.playerId, {
      playerId: player.playerId,
      name: player.name,
      avatarColor: player.avatarColor,
      avatarInitial: player.avatarInitial,
      seated: true,
      seatIndex,
    });

    return { ok: true };
  }

  standUp(playerId: string): { ok: boolean; returnedChips: number } {
    const idx = this.findPlayerSeat(playerId);
    if (idx === null) return { ok: false, returnedChips: 0 };
    const seat = this.seats[idx]!;

    // If currently in an active hand, fold them first and cash out remaining chips immediately
    if (this.street !== 'waiting' && this.street !== 'showdown' && seat.inHand && !seat.folded) {
      if (this.actingSeat === idx) {
        this.applyAction(playerId, { type: 'fold' });
      } else {
        seat.folded = true;
        seat.foldedStreet = this.street;
        this.pushVfx({ type: 'player_fold_laser', seatIndex: idx });
      }
    }

    const returned = seat.chips;
    const p = seat.player;
    this.seats[idx] = this.createEmptySeat(idx);
    if (p && this.spectators.has(p.playerId)) {
      this.spectators.set(p.playerId, {
        playerId: p.playerId,
        name: p.name,
        avatarColor: p.avatarColor,
        avatarInitial: p.avatarInitial,
        seated: false,
      });
    }
    return { ok: true, returnedChips: returned };
  }

  topUpSeat(playerId: string, addChips: number): boolean {
    const idx = this.findPlayerSeat(playerId);
    if (idx === null || addChips <= 0) return false;
    this.seats[idx]!.chips += addChips;
    return true;
  }

  getOccupiedSeatsWithChips(): InternalSeat[] {
    return this.seats.filter((s) => s.player !== null && s.chips > 0);
  }

  canStartHand(): boolean {
    return (
      (this.street === 'waiting' || this.street === 'showdown') &&
      this.getOccupiedSeatsWithChips().length >= 2
    );
  }

  private nextOccupiedClockwise(fromSeat: number, predicate: (s: InternalSeat) => boolean): number {
    const n = this.config.maxSeats;
    for (let offset = 1; offset <= n; offset++) {
      const idx = (fromSeat + offset) % n;
      const seat = this.seats[idx]!;
      if (predicate(seat)) return idx;
    }
    return -1;
  }

  startHand(fixedDeck?: Card[]): boolean {
    const eligible = this.getOccupiedSeatsWithChips();
    if (eligible.length < 2) {
      this.street = 'waiting';
      this.actingSeat = null;
      this.turnStartedAt = null;
      return false;
    }

    this.handNumber += 1;
    this.activeReceipt = null;
    this.receiptBurning = false;
    this.board = [];
    this.centerPot = 0;
    this.currentBet = 0;
    this.minRaise = this.config.blinds[1];
    this.deck = fixedDeck ? [...fixedDeck] : shuffleDeck();

    // Reset all seats
    for (const s of this.seats) {
      s.bet = 0;
      s.totalCommitted = 0;
      s.holeCards = null;
      s.folded = false;
      s.foldedStreet = null;
      s.allIn = false;
      s.inHand = Boolean(s.player && s.chips > 0);
      s.actedThisStreet = false;
      s.positionLabel = '';
      s.lastAction = undefined;
      s.showdownRankLabel = undefined;
    }

    // Rotate dealer button clockwise (on hand 1 prefer seat 5 if occupied so hero starts BTN like CrommaCode!)
    if (this.handNumber === 1 && this.seats[5]?.inHand) {
      this.dealerSeat = 5;
    } else {
      this.dealerSeat = this.nextOccupiedClockwise(this.dealerSeat, (s) => s.inHand);
    }

    // Order active seats clockwise starting at dealerSeat
    const activeOrder: number[] = [this.dealerSeat];
    let cursor = this.dealerSeat;
    while (activeOrder.length < eligible.length) {
      cursor = this.nextOccupiedClockwise(cursor, (s) => s.inHand);
      if (cursor === -1 || activeOrder.includes(cursor)) break;
      activeOrder.push(cursor);
    }

    const posLabels = POSITION_BY_COUNT[activeOrder.length] ?? activeOrder.map((_, i) => `S${i + 1}`);
    activeOrder.forEach((seatIdx, i) => {
      this.seats[seatIdx]!.positionLabel = posLabels[i] ?? `S${i + 1}`;
    });

    // Heads-up rule: Dealer is SB, other seat is BB
    if (activeOrder.length === 2) {
      this.sbSeat = activeOrder[0]!;
      this.bbSeat = activeOrder[1]!;
    } else {
      this.sbSeat = activeOrder[1]!;
      this.bbSeat = activeOrder[2]!;
    }

    // Post SB and BB
    const [sbAmt, bbAmt] = this.config.blinds;
    this.postBlind(this.sbSeat, sbAmt, false);
    this.postBlind(this.bbSeat, bbAmt, true);
    this.currentBet = Math.max(this.seats[this.sbSeat]!.bet, this.seats[this.bbSeat]!.bet);
    this.minRaise = bbAmt;

    // Deal 2 hole cards clockwise from SB
    for (let round = 0; round < 2; round++) {
      for (const seatIdx of activeOrder) {
        const s = this.seats[seatIdx]!;
        if (!s.holeCards) s.holeCards = [];
        s.holeCards.push(this.deck.pop()!);
      }
    }

    this.street = 'preflop';
    this.pushVfx({ type: 'hole_cards_dealt', seatIndices: activeOrder });

    // First to act preflop: left of BB (in heads-up, SB/BTN acts first!)
    const firstActor = this.findNextActor(this.bbSeat);
    if (firstActor === null || this.countCanAct() <= 1 && this.allActiveBetsMatched()) {
      this.runOutToShowdown();
    } else {
      this.actingSeat = firstActor;
      this.turnStartedAt = Date.now();
    }

    return true;
  }

  private postBlind(seatIndex: number, amount: number, isBB: boolean): void {
    const s = this.seats[seatIndex]!;
    const actual = Math.min(s.chips, amount);
    s.chips -= actual;
    s.bet += actual;
    s.totalCommitted += actual;
    if (s.chips === 0) s.allIn = true;
    s.lastAction = {
      kind: isBB ? 'blind_bb' : 'blind_sb',
      text: `${isBB ? '大盲' : '小盲'} ${actual}`,
      amount: actual,
      ts: Date.now(),
    };
    this.pushVfx({
      type: 'blind_posted',
      seatIndex,
      amount: actual,
      kind: isBB ? 'blind_bb' : 'blind_sb',
    });
  }

  private getInHandNotFolded(): InternalSeat[] {
    return this.seats.filter((s) => s.inHand && !s.folded);
  }

  private countCanAct(): number {
    return this.seats.filter((s) => s.inHand && !s.folded && !s.allIn).length;
  }

  private allActiveBetsMatched(): boolean {
    const active = this.seats.filter((s) => s.inHand && !s.folded && !s.allIn);
    return active.every((s) => s.actedThisStreet && s.bet === this.currentBet);
  }

  private findNextActor(fromSeat: number): number | null {
    const idx = this.nextOccupiedClockwise(
      fromSeat,
      (s) => s.inHand && !s.folded && !s.allIn && (!s.actedThisStreet || s.bet < this.currentBet),
    );
    return idx >= 0 ? idx : null;
  }

  getTotalPot(): number {
    const streetBets = this.seats.reduce((sum, s) => sum + s.bet, 0);
    return this.centerPot + streetBets;
  }

  applyAction(playerId: string, action: PlayerActionInput): { ok: boolean; error?: string } {
    if (this.actingSeat === null || this.street === 'waiting' || this.street === 'showdown') {
      return { ok: false, error: '当前不在行动回合' };
    }
    const seat = this.seats[this.actingSeat]!;
    if (seat.player?.playerId !== playerId) {
      return { ok: false, error: '尚未轮到你的回合' };
    }

    const toCall = Math.max(0, this.currentBet - seat.bet);
    const now = Date.now();
    let kind: SeatActionKind = 'check';
    let pillText = '过牌';
    let chipDelta = 0;

    if (action.type === 'fold') {
      seat.folded = true;
      seat.foldedStreet = this.street;
      seat.actedThisStreet = true;
      kind = 'fold';
      pillText = '弃牌';
      seat.lastAction = { kind, text: pillText, ts: now };
      this.pushVfx({ type: 'player_action', seatIndex: seat.seatIndex, kind, amount: 0 });
      this.pushVfx({ type: 'player_fold_laser', seatIndex: seat.seatIndex });
    } else if (action.type === 'check') {
      if (toCall > 0) {
        return { ok: false, error: '当前需要跟注或加注，不能过牌' };
      }
      seat.actedThisStreet = true;
      kind = 'check';
      pillText = '过牌';
      seat.lastAction = { kind, text: pillText, ts: now };
      this.pushVfx({ type: 'player_action', seatIndex: seat.seatIndex, kind, amount: 0 });
    } else if (action.type === 'call') {
      if (toCall <= 0) {
        // Treat call when facing 0 as check cleanly
        seat.actedThisStreet = true;
        kind = 'check';
        pillText = '过牌';
        seat.lastAction = { kind, text: pillText, ts: now };
        this.pushVfx({ type: 'player_action', seatIndex: seat.seatIndex, kind, amount: 0 });
      } else {
        const pay = Math.min(seat.chips, toCall);
        seat.chips -= pay;
        seat.bet += pay;
        seat.totalCommitted += pay;
        seat.actedThisStreet = true;
        chipDelta = pay;
        if (seat.chips === 0) {
          seat.allIn = true;
          kind = 'allin';
          pillText = `全下 ${seat.bet}`;
        } else {
          kind = 'call';
          pillText = `跟注 ${pay}`;
        }
        seat.lastAction = { kind, text: pillText, amount: pay, ts: now };
        this.pushVfx({
          type: 'player_action',
          seatIndex: seat.seatIndex,
          kind,
          amount: pay,
          isAllIn: seat.allIn,
        });
      }
    } else if (action.type === 'bet' || action.type === 'raise') {
      const requestedTotal =
        action.type === 'bet' ? seat.bet + Math.floor(action.amount) : Math.floor(action.amount);
      const maxTotal = seat.bet + seat.chips;
      const minTarget =
        this.currentBet === 0
          ? this.config.blinds[1]
          : this.currentBet + this.minRaise;
      const targetTotal = Math.min(maxTotal, Math.max(requestedTotal, Math.min(maxTotal, minTarget)));
      const pay = targetTotal - seat.bet;
      if (pay <= 0) return { ok: false, error: '加注金额无效' };

      const prevBet = this.currentBet;
      seat.chips -= pay;
      seat.bet += pay;
      seat.totalCommitted += pay;
      seat.actedThisStreet = true;
      chipDelta = pay;

      if (seat.bet > this.currentBet) {
        const raiseDiff = seat.bet - prevBet;
        if (raiseDiff >= this.minRaise) {
          this.minRaise = raiseDiff;
          // Re-open action for all other active non-all-in players
          for (const other of this.seats) {
            if (other.seatIndex !== seat.seatIndex && other.inHand && !other.folded && !other.allIn) {
              other.actedThisStreet = false;
            }
          }
        }
        this.currentBet = seat.bet;
      }

      if (seat.chips === 0) {
        seat.allIn = true;
        kind = 'allin';
        pillText = `全下 ${seat.bet}`;
      } else if (prevBet === 0) {
        kind = 'bet';
        pillText = `加注到 ${seat.bet}`;
      } else {
        kind = 'raise';
        pillText = `加注到 ${seat.bet}`;
      }
      seat.lastAction = { kind, text: pillText, amount: seat.bet, ts: now };
      this.pushVfx({
        type: 'player_action',
        seatIndex: seat.seatIndex,
        kind,
        amount: chipDelta,
        isAllIn: seat.allIn,
      });
    } else if (action.type === 'allin') {
      const pay = seat.chips;
      if (pay <= 0) return { ok: false, error: '没有可全下的筹码' };
      const prevBet = this.currentBet;
      seat.chips = 0;
      seat.bet += pay;
      seat.totalCommitted += pay;
      seat.allIn = true;
      seat.actedThisStreet = true;
      chipDelta = pay;

      if (seat.bet > this.currentBet) {
        const raiseDiff = seat.bet - prevBet;
        if (raiseDiff >= this.minRaise) {
          this.minRaise = raiseDiff;
        }
        for (const other of this.seats) {
          if (other.seatIndex !== seat.seatIndex && other.inHand && !other.folded && !other.allIn) {
            other.actedThisStreet = false;
          }
        }
        this.currentBet = seat.bet;
      }

      kind = 'allin';
      pillText = `全下 ${pay}`;
      seat.lastAction = { kind, text: pillText, amount: pay, ts: now };
      this.pushVfx({
        type: 'player_action',
        seatIndex: seat.seatIndex,
        kind,
        amount: pay,
        isAllIn: true,
      });
    }

    // 1. Check fold win (only 1 non-folded player remaining)
    const contenders = this.getInHandNotFolded();
    if (contenders.length === 1) {
      this.collectBetsToPot();
      this.settleFoldWin(contenders[0]!);
      return { ok: true };
    }

    // 2. Find next actor on current street
    const nextActor = this.findNextActor(seat.seatIndex);
    if (nextActor !== null) {
      // Edge case: only 1 non-all-in player left and their bet already matches currentBet -> street done!
      if (this.countCanAct() <= 1 && this.allActiveBetsMatched()) {
        this.advanceStreetOrShowdown();
      } else {
        this.actingSeat = nextActor;
        this.turnStartedAt = Date.now();
      }
      return { ok: true };
    }

    // 3. Street complete
    this.advanceStreetOrShowdown();
    return { ok: true };
  }

  private collectBetsToPot(): void {
    const fromSeats: { seatIndex: number; amount: number }[] = [];
    for (const s of this.seats) {
      if (s.bet > 0) {
        fromSeats.push({ seatIndex: s.seatIndex, amount: s.bet });
        this.centerPot += s.bet;
        s.bet = 0;
      }
      s.actedThisStreet = false;
    }
    this.currentBet = 0;
    this.minRaise = this.config.blinds[1];
    if (fromSeats.length > 0) {
      this.pushVfx({
        type: 'chips_to_pot',
        fromSeats,
        newPot: this.centerPot,
      });
    }
  }

  private advanceStreetOrShowdown(): void {
    this.collectBetsToPot();

    if (this.street === 'river') {
      this.settleShowdown();
      return;
    }

    // If <= 1 player can still act (all-in situation), run out remaining streets cleanly
    if (this.countCanAct() <= 1) {
      this.runOutToShowdown();
      return;
    }

    this.dealNextStreet();
    const firstActor = this.findNextActor(this.dealerSeat);
    if (firstActor === null) {
      this.runOutToShowdown();
    } else {
      this.actingSeat = firstActor;
      this.turnStartedAt = Date.now();
    }
  }

  private dealNextStreet(): void {
    if (this.street === 'preflop') {
      this.street = 'flop';
      this.deck.pop(); // burn card
      const cards = [this.deck.pop()!, this.deck.pop()!, this.deck.pop()!];
      this.board.push(...cards);
      this.pushVfx({ type: 'board_dealt', street: 'flop', cards, startIndex: 0 });
    } else if (this.street === 'flop') {
      this.street = 'turn';
      this.deck.pop();
      const card = this.deck.pop()!;
      this.board.push(card);
      this.pushVfx({ type: 'board_dealt', street: 'turn', cards: [card], startIndex: 3 });
    } else if (this.street === 'turn') {
      this.street = 'river';
      this.deck.pop();
      const card = this.deck.pop()!;
      this.board.push(card);
      this.pushVfx({ type: 'board_dealt', street: 'river', cards: [card], startIndex: 4 });
    }
  }

  private runOutToShowdown(): void {
    while (this.board.length < 5) {
      this.dealNextStreet();
    }
    this.settleShowdown();
  }

  private settleFoldWin(winner: InternalSeat): void {
    this.actingSeat = null;
    this.turnStartedAt = null;
    this.street = 'showdown';

    const potAmount = this.centerPot;
    winner.chips += potAmount;

    const chipChanges = new Map<string, number>();
    for (const s of this.seats) {
      if (!s.inHand || !s.player) continue;
      const won = s.seatIndex === winner.seatIndex ? potAmount : 0;
      chipChanges.set(s.player.playerId, won - s.totalCommitted);
    }

    const receiptWinner: ReceiptWinner = {
      playerId: winner.player!.playerId,
      name: winner.player!.name,
      avatarColor: winner.player!.avatarColor,
      avatarInitial: winner.player!.avatarInitial,
      aiModel: winner.player!.aiModel,
      seatIndex: winner.seatIndex,
      positionLabel: winner.positionLabel,
      amountWon: potAmount,
      isSplit: false,
      badgeLabel: '不战而胜',
      holeCards: winner.holeCards ? [...winner.holeCards] : undefined,
      coreCardIds: winner.holeCards ? winner.holeCards.map((c) => c.id) : undefined,
    };

    const ledger = this.buildLedger([winner.seatIndex], new Map([[winner.seatIndex, potAmount]]), new Map(), true);

    const receipt: HandReceipt = {
      id: `${this.config.tableId}-h${this.handNumber}-${Date.now()}`,
      handNumber: this.handNumber,
      tableId: this.config.tableId,
      tableName: this.config.name,
      blinds: [...this.config.blinds],
      pot: potAmount,
      timestamp: Date.now(),
      board: [...this.board],
      coreBoardCardIds: this.board.map((c) => c.id),
      isFoldWin: true,
      winnerPlayerIds: [winner.player!.playerId],
      canShowCards: true,
      cardsShownByWinner: false,
      winners: [receiptWinner],
      ledger,
    };

    this.finalizeReceipt(receipt, chipChanges);
  }

  private settleShowdown(): void {
    this.actingSeat = null;
    this.turnStartedAt = null;
    this.street = 'showdown';

    const contenders = this.getInHandNotFolded();
    const evals = new Map<number, ReturnType<typeof evaluateHand>>();
    const reveals: { seatIndex: number; cards: Card[]; handLabel: string }[] = [];

    for (const s of contenders) {
      if (s.holeCards) {
        const ev = evaluateHand([...s.holeCards, ...this.board]);
        evals.set(s.seatIndex, ev);
        s.showdownRankLabel = ev.label;
        reveals.push({
          seatIndex: s.seatIndex,
          cards: [...s.holeCards],
          handLabel: ev.label,
        });
      }
    }

    this.pushVfx({ type: 'showdown_reveal', reveals });

    const contributors: PotContributor[] = this.seats
      .filter((s) => s.inHand && s.player)
      .map((s) => ({
        seatIndex: s.seatIndex,
        playerId: s.player!.playerId,
        committed: s.totalCommitted,
        folded: s.folded,
        evalResult: evals.get(s.seatIndex),
      }));

    const { payouts } = distributePots(contributors, this.dealerSeat, this.config.maxSeats);
    const wonBySeat = new Map<number, number>();
    const splitBySeat = new Map<number, boolean>();

    for (const p of payouts) {
      const seat = this.seats[p.seatIndex]!;
      seat.chips += p.amount;
      wonBySeat.set(p.seatIndex, p.amount);
      splitBySeat.set(p.seatIndex, p.isSplit);
    }

    const chipChanges = new Map<string, number>();
    for (const s of this.seats) {
      if (!s.inHand || !s.player) continue;
      const won = wonBySeat.get(s.seatIndex) ?? 0;
      chipChanges.set(s.player.playerId, won - s.totalCommitted);
    }

    const winnerSeats = payouts.map((p) => p.seatIndex);
    const topWinnerEval = winnerSeats.length > 0 ? evals.get(winnerSeats[0]!) : undefined;
    const coreBoardCardIds = topWinnerEval
      ? this.board.filter((c) => topWinnerEval.coreCardIds.includes(c.id)).map((c) => c.id)
      : [];

    const winners: ReceiptWinner[] = payouts.map((p) => {
      const s = this.seats[p.seatIndex]!;
      const ev = evals.get(p.seatIndex);
      return {
        playerId: s.player!.playerId,
        name: s.player!.name,
        avatarColor: s.player!.avatarColor,
        avatarInitial: s.player!.avatarInitial,
        aiModel: s.player!.aiModel,
        seatIndex: s.seatIndex,
        positionLabel: s.positionLabel,
        amountWon: p.amount,
        isSplit: splitBySeat.get(p.seatIndex) ?? false,
        badgeLabel: ev?.label ?? '高牌',
        holeCards: s.holeCards ? [...s.holeCards] : undefined,
        coreCardIds: ev?.coreCardIds,
      };
    });

    const ledger = this.buildLedger(winnerSeats, wonBySeat, evals, false);

    const receipt: HandReceipt = {
      id: `${this.config.tableId}-h${this.handNumber}-${Date.now()}`,
      handNumber: this.handNumber,
      tableId: this.config.tableId,
      tableName: this.config.name,
      blinds: [...this.config.blinds],
      pot: this.centerPot,
      timestamp: Date.now(),
      board: [...this.board],
      coreBoardCardIds,
      isFoldWin: false,
      winnerPlayerIds: winners.map((w) => w.playerId),
      canShowCards: false,
      cardsShownByWinner: true,
      winners,
      ledger,
    };

    this.finalizeReceipt(receipt, chipChanges);
  }

  private buildLedger(
    winnerSeats: number[],
    wonBySeat: Map<number, number>,
    evals: Map<number, ReturnType<typeof evaluateHand>>,
    isFoldWin: boolean,
  ): ReceiptLedgerEntry[] {
    const entries: ReceiptLedgerEntry[] = [];
    const inHandSeats = this.seats.filter((s) => s.inHand && s.player);

    // Order: winners first, then showdown losers, then late-street folds, then preflop folds
    inHandSeats.sort((a, b) => {
      const aWin = wonBySeat.get(a.seatIndex) ?? 0;
      const bWin = wonBySeat.get(b.seatIndex) ?? 0;
      if (aWin !== bWin) return bWin - aWin;
      if (a.folded !== b.folded) return a.folded ? 1 : -1;
      const streetRank = (st: Street | null) =>
        st === 'river' ? 4 : st === 'turn' ? 3 : st === 'flop' ? 2 : st === 'preflop' ? 1 : 0;
      return streetRank(b.foldedStreet) - streetRank(a.foldedStreet);
    });

    for (const s of inHandSeats) {
      const won = wonBySeat.get(s.seatIndex) ?? 0;
      const isWinner = winnerSeats.includes(s.seatIndex);
      const ev = evals.get(s.seatIndex);
      const revealCards = !isFoldWin && !s.folded;

      let statusLabel: string;
      if (isWinner) {
        statusLabel = `+${won.toLocaleString('en-US')}`;
      } else if (s.folded) {
        statusLabel = foldStreetLabel(s.foldedStreet);
      } else {
        statusLabel = ev?.label ?? '高牌';
      }

      entries.push({
        playerId: s.player!.playerId,
        name: s.player!.name,
        avatarColor: s.player!.avatarColor,
        avatarInitial: s.player!.avatarInitial,
        aiModel: s.player!.aiModel,
        seatIndex: s.seatIndex,
        positionLabel: s.positionLabel,
        netDelta: won - s.totalCommitted,
        statusLabel,
        holeCards: revealCards && s.holeCards ? [...s.holeCards] : undefined,
        coreCardIds: revealCards ? ev?.coreCardIds : undefined,
        isWinner,
        isFolded: s.folded,
      });
    }

    return entries;
  }

  private finalizeReceipt(receipt: HandReceipt, chipChanges: Map<string, number>): void {
    this.activeReceipt = receipt;
    this.receiptBurning = false;
    this.handHistory.unshift(receipt);
    if (this.handHistory.length > 50) {
      this.handHistory = this.handHistory.slice(0, 50);
    }
    this.pushVfx({ type: 'receipt_ready', handNumber: receipt.handNumber });
    this.onReceiptSettled?.(receipt, chipChanges);
  }

  showWinnerCards(playerId: string): boolean {
    if (!this.activeReceipt || !this.activeReceipt.isFoldWin) return false;
    if (!this.activeReceipt.winnerPlayerIds.includes(playerId)) return false;
    this.activeReceipt.cardsShownByWinner = true;
    this.activeReceipt.canShowCards = false;
    // Also populate winner's cards on ledger entry
    const winnerSeatIdx = this.findPlayerSeat(playerId);
    if (winnerSeatIdx !== null) {
      const seat = this.seats[winnerSeatIdx]!;
      const ledgerEntry = this.activeReceipt.ledger.find((e) => e.playerId === playerId);
      if (ledgerEntry && seat.holeCards) {
        ledgerEntry.holeCards = [...seat.holeCards];
      }
    }
    return true;
  }

  triggerReceiptBurn(): void {
    if (!this.activeReceipt || this.receiptBurning) return;
    this.receiptBurning = true;
    this.pushVfx({ type: 'receipt_burn', handNumber: this.activeReceipt.handNumber });
  }

  clearReceipt(): void {
    this.activeReceipt = null;
    this.receiptBurning = false;
  }

  getSnapshotFor(viewerPlayerId: string | null): TableSnapshot {
    const heroSeatIndex = viewerPlayerId ? this.findPlayerSeat(viewerPlayerId) : null;
    const isShowdown = this.street === 'showdown';

    const seats: SeatState[] = this.seats.map((s) => {
      const isHero = viewerPlayerId !== null && s.player?.playerId === viewerPlayerId;
      const showAtShowdown =
        isShowdown &&
        !s.folded &&
        this.activeReceipt &&
        (!this.activeReceipt.isFoldWin ||
          (this.activeReceipt.cardsShownByWinner &&
            this.activeReceipt.winnerPlayerIds.includes(s.player?.playerId ?? '')));

      const visibleHoleCards =
        s.holeCards && (isHero || showAtShowdown) ? [...s.holeCards] : null;

      return {
        seatIndex: s.seatIndex,
        playerId: s.player?.playerId ?? null,
        name: s.player?.name ?? '',
        avatarColor: s.player?.avatarColor ?? '#C4BCAF',
        avatarInitial: s.player?.avatarInitial ?? '',
        aiModel: s.player?.aiModel,
        agentBadge: s.player?.agentBadge,
        chips: s.chips,
        bet: s.bet,
        totalCommitted: s.totalCommitted,
        holeCards: visibleHoleCards,
        cardCount: s.inHand && !s.folded && s.holeCards ? s.holeCards.length : 0,
        folded: s.folded,
        allIn: s.allIn,
        inHand: s.inHand,
        connected: s.connected,
        isDealer: this.handNumber > 0 && s.inHand && s.seatIndex === this.dealerSeat,
        isSB: this.handNumber > 0 && s.inHand && s.seatIndex === this.sbSeat,
        isBB: this.handNumber > 0 && s.inHand && s.seatIndex === this.bbSeat,
        positionLabel: s.positionLabel,
        lastAction: s.lastAction,
        showdownRankLabel: s.showdownRankLabel,
      };
    });

    // Hero hand strength label (shown under street in top-left dealer header)
    let heroHandLabel: string | null = null;
    let heroHandIsMade = false;
    if (heroSeatIndex !== null) {
      const heroSeat = this.seats[heroSeatIndex]!;
      if (heroSeat.inHand && !heroSeat.folded && heroSeat.holeCards && this.board.length >= 3) {
        const ev = evaluateHand([...heroSeat.holeCards, ...this.board]);
        heroHandLabel = ev.label;
        heroHandIsMade = ev.category >= 1;
      }
    }

    // Mask fold-winner cards inside receipt for other viewers unless winner clicked 亮牌
    let receiptForViewer: HandReceipt | null = null;
    if (this.activeReceipt) {
      const r = this.activeReceipt;
      const viewerIsWinner = viewerPlayerId !== null && r.winnerPlayerIds.includes(viewerPlayerId);
      const showFoldWinnerHole = !r.isFoldWin || r.cardsShownByWinner || viewerIsWinner;
      receiptForViewer = {
        ...r,
        canShowCards: r.isFoldWin && viewerIsWinner && !r.cardsShownByWinner,
        winners: r.winners.map((w) => ({
          ...w,
          holeCards: showFoldWinnerHole ? w.holeCards : undefined,
        })),
        ledger: r.ledger.map((e) => ({
          ...e,
          holeCards:
            e.isWinner && r.isFoldWin
              ? showFoldWinnerHole
                ? e.holeCards
                : undefined
              : e.holeCards,
        })),
      };
    }

    return {
      tableId: this.config.tableId,
      name: this.config.name,
      mode: this.config.mode,
      roomCode: this.config.roomCode,
      blinds: [...this.config.blinds],
      buyInRange: [...this.config.buyInRange],
      startingChips: this.config.startingChips,
      handNumber: this.handNumber,
      street: this.street,
      deckRemaining: this.deck.length,
      pot: this.getTotalPot(),
      centerPot: this.centerPot,
      currentBet: this.currentBet,
      minRaise: this.minRaise,
      board: [...this.board],
      seats,
      dealerSeat: this.dealerSeat,
      actingSeat: this.actingSeat,
      turnStartedAt: this.turnStartedAt,
      turnDurationMs: this.config.turnDurationMs,
      heroSeatIndex,
      heroHandLabel,
      heroHandIsMade,
      activeReceipt: receiptForViewer,
      receiptBurning: this.receiptBurning,
      presence: Array.from(this.spectators.values()),
      vfxEvents: [...this.vfxEvents],
    };
  }

  getSummary(): TableSummary {
    const miniSeats: MiniSeatPreview[] = this.seats.map((s) => ({
      seatIndex: s.seatIndex,
      occupied: s.player !== null,
      name: s.player?.name,
      avatarColor: s.player?.avatarColor,
      avatarInitial: s.player?.avatarInitial,
      aiModel: s.player?.aiModel,
      chips: s.chips,
    }));

    const occupiedCount = this.seats.filter((s) => s.player !== null).length;

    return {
      tableId: this.config.tableId,
      name: this.config.name,
      mode: this.config.mode,
      roomCode: this.config.roomCode,
      blinds: [...this.config.blinds],
      buyInRange: [...this.config.buyInRange],
      startingChips: this.config.startingChips,
      handNumber: this.handNumber,
      isPlaying: this.street !== 'waiting',
      occupiedCount,
      maxSeats: this.config.maxSeats,
      spectatorCount: this.spectators.size,
      seats: miniSeats,
    };
  }
}
