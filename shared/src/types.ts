export type Suit = 's' | 'h' | 'd' | 'c';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  rank: Rank;
  suit: Suit;
  id: string; // e.g. 'As', 'Th', '9c'
}

export type Street = 'waiting' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';

export type HandCategory = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface HandEvaluation {
  category: HandCategory;
  label: string;
  score: number;
  bestFive: Card[];
  coreCardIds: string[];
}

export type AiModelId =
  | 'deepseek'
  | 'qwen'
  | 'kimi'
  | 'glm'
  | 'minimax'
  | 'claude'
  | 'gpt'
  | 'gemini';

export type SeatActionKind =
  | 'blind_sb'
  | 'blind_bb'
  | 'fold'
  | 'check'
  | 'call'
  | 'bet'
  | 'raise'
  | 'allin';

export interface PlayerActionPill {
  kind: SeatActionKind;
  text: string;
  amount?: number;
  ts: number;
}

export interface SeatState {
  seatIndex: number; // 0..8 clockwise from top-left
  playerId: string | null;
  name: string;
  avatarColor: string;
  avatarInitial: string;
  aiModel?: AiModelId;
  agentBadge?: string;
  chips: number;
  bet: number;
  totalCommitted: number;
  holeCards: Card[] | null; // null if hidden or empty
  cardCount: number; // 0 or 2
  folded: boolean;
  allIn: boolean;
  inHand: boolean;
  connected: boolean;
  isDealer: boolean;
  isSB: boolean;
  isBB: boolean;
  positionLabel: string; // BTN, SB, BB, UTG, UTG+1, MP, LJ, HJ, CO
  lastAction?: PlayerActionPill;
  showdownRankLabel?: string;
}

export interface ReceiptWinner {
  playerId: string;
  name: string;
  avatarColor: string;
  avatarInitial: string;
  aiModel?: AiModelId;
  seatIndex: number;
  positionLabel: string;
  amountWon: number;
  isSplit: boolean;
  badgeLabel: string; // '不战而胜' or hand rank e.g. '两对'
  holeCards?: Card[];
  coreCardIds?: string[];
}

export interface ReceiptLedgerEntry {
  playerId: string;
  name: string;
  avatarColor: string;
  avatarInitial: string;
  aiModel?: AiModelId;
  seatIndex: number;
  positionLabel: string;
  netDelta: number;
  statusLabel: string; // '+2,082', '翻前弃', '翻牌弃', '转牌弃', '河牌弃', or showdown rank e.g. '一对'
  holeCards?: Card[];
  coreCardIds?: string[];
  isWinner: boolean;
  isFolded: boolean;
}

export interface HandReceipt {
  id: string;
  handNumber: number;
  tableId: string;
  tableName: string;
  blinds: [number, number];
  pot: number;
  timestamp: number;
  board: Card[];
  coreBoardCardIds: string[];
  isFoldWin: boolean;
  winnerPlayerIds: string[];
  canShowCards: boolean;
  cardsShownByWinner: boolean;
  winners: ReceiptWinner[];
  ledger: ReceiptLedgerEntry[];
}

export interface PresenceUser {
  playerId: string;
  name: string;
  avatarColor: string;
  avatarInitial: string;
  seated: boolean;
  seatIndex?: number;
}

export type TableMode = 'single' | 'public' | 'private';

export interface TableVfxEvent {
  seq: number;
  type:
    | 'blind_posted'
    | 'hole_cards_dealt'
    | 'player_action'
    | 'player_fold_laser'
    | 'chips_to_pot'
    | 'board_dealt'
    | 'showdown_reveal'
    | 'receipt_ready'
    | 'receipt_burn';
  ts: number;
  seatIndex?: number;
  seatIndices?: number[];
  kind?: SeatActionKind;
  amount?: number;
  isAllIn?: boolean;
  fromSeats?: { seatIndex: number; amount: number }[];
  newPot?: number;
  street?: Street;
  cards?: Card[];
  startIndex?: number;
  reveals?: { seatIndex: number; cards: Card[]; handLabel: string }[];
  winnerSeats?: number[];
  handNumber?: number;
}

export interface TableSnapshot {
  tableId: string;
  name: string;
  mode: TableMode;
  roomCode?: string;
  blinds: [number, number];
  buyInRange: [number, number];
  startingChips?: number;
  handNumber: number;
  street: Street;
  deckRemaining: number;
  pot: number; // total pot including current street bets (top odometer)
  centerPot: number; // collected pot below dealer box (gold pill)
  currentBet: number;
  minRaise: number;
  board: Card[];
  seats: SeatState[];
  dealerSeat: number;
  actingSeat: number | null;
  turnStartedAt: number | null;
  turnDurationMs: number;
  heroSeatIndex: number | null;
  heroHandLabel: string | null;
  heroHandIsMade: boolean;
  activeReceipt: HandReceipt | null;
  receiptBurning: boolean;
  presence: PresenceUser[];
  vfxEvents: TableVfxEvent[];
}

export interface MiniSeatPreview {
  seatIndex: number;
  occupied: boolean;
  name?: string;
  avatarColor?: string;
  avatarInitial?: string;
  aiModel?: AiModelId;
  chips?: number;
}

export interface TableSummary {
  tableId: string;
  name: string;
  mode: TableMode;
  roomCode?: string;
  blinds: [number, number];
  buyInRange: [number, number];
  startingChips?: number;
  handNumber: number;
  isPlaying: boolean;
  occupiedCount: number;
  maxSeats: number;
  spectatorCount: number;
  seats: MiniSeatPreview[];
}

export interface UserProfile {
  playerId: string;
  name: string;
  avatarColor: string;
  avatarInitial: string;
  agentBadge: string;
  coins: number;
  handsPlayed: number;
  handsWon: number;
  netProfit: number;
  biggestPot: number;
  inviteCode: string;
  invitedCount: number;
  lastReliefAt: number;
}

export interface LeaderboardEntry {
  rank: number;
  playerId: string;
  name: string;
  avatarColor: string;
  avatarInitial: string;
  value: number;
  displayValue: string;
  handsPlayed?: number;
}

export interface LeaderboardPayload {
  coinBalance: LeaderboardEntry[];
  netProfit: LeaderboardEntry[];
  winRate: LeaderboardEntry[];
  biggestPot: LeaderboardEntry[];
  myNetRank: number | null;
}

export type PlayerActionInput =
  | { type: 'fold' }
  | { type: 'check' }
  | { type: 'call' }
  | { type: 'bet'; amount: number }
  | { type: 'raise'; amount: number }
  | { type: 'allin' };

export type ClientMessage =
  | { type: 'auth'; token?: string; name?: string; avatarColor?: string; agentBadge?: string; inviteRef?: string }
  | { type: 'update_profile'; name?: string; avatarColor?: string; agentBadge?: string }
  | { type: 'claim_relief' }
  | { type: 'subscribe_lobby' }
  | { type: 'create_private_room'; name: string; sb: number; bb: number; minBuyIn: number; maxBuyIn: number; fillAiCount: number }
  | { type: 'join_by_code'; roomCode: string }
  | { type: 'join_table'; tableId: string }
  | { type: 'leave_table' }
  | { type: 'sit_down'; seatIndex: number; buyIn: number }
  | { type: 'stand_up' }
  | { type: 'action'; action: PlayerActionInput }
  | { type: 'show_cards' }
  | { type: 'get_history'; tableId?: string }
  | { type: 'get_leaderboard' }
  | { type: 'ping'; ts: number };

export type ServerMessage =
  | { type: 'welcome'; token: string; profile: UserProfile }
  | { type: 'profile_updated'; profile: UserProfile }
  | { type: 'lobby_update'; tables: TableSummary[] }
  | { type: 'room_created'; tableId: string; roomCode: string }
  | { type: 'table_snapshot'; snapshot: TableSnapshot }
  | { type: 'history_data'; receipts: HandReceipt[] }
  | { type: 'leaderboard_data'; data: LeaderboardPayload }
  | { type: 'error'; message: string }
  | { type: 'pong'; ts: number };
