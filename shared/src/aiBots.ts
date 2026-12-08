import { evaluateHand } from './evaluator.js';
import type { AiModelId, Card, PlayerActionInput, TableSnapshot } from './types.js';

export interface AiPersona {
  id: AiModelId;
  playerId: string;
  name: string;
  avatarColor: string;
  avatarInitial: string;
  defaultSeat: number;
  vpip: number;       // willingness to enter pots (0..1)
  aggression: number; // raise/bet preference (0..1)
  bluffFreq: number;  // frequency of opportunistic bluffs (0..1)
  tightness: number;  // call threshold under pressure (0..1)
}

export const AI_PERSONAS: readonly AiPersona[] = [
  {
    id: 'deepseek',
    playerId: 'ai_deepseek',
    name: 'DeepSeek V4.1',
    avatarColor: '#4D6BFE',
    avatarInitial: 'D',
    defaultSeat: 0,
    vpip: 0.30,
    aggression: 0.58,
    bluffFreq: 0.14,
    tightness: 0.65,
  },
  {
    id: 'qwen',
    playerId: 'ai_qwen',
    name: 'Qwen4 Max',
    avatarColor: '#082DFF',
    avatarInitial: 'Q',
    defaultSeat: 1,
    vpip: 0.34,
    aggression: 0.52,
    bluffFreq: 0.12,
    tightness: 0.58,
  },
  {
    id: 'kimi',
    playerId: 'ai_kimi',
    name: 'Kimi K3.1 Pro',
    avatarColor: '#1E1D1B',
    avatarInitial: 'K',
    defaultSeat: 2,
    vpip: 0.42,
    aggression: 0.66,
    bluffFreq: 0.22,
    tightness: 0.48,
  },
  {
    id: 'glm',
    playerId: 'ai_glm',
    name: 'GLM-5.3',
    avatarColor: '#3859FF',
    avatarInitial: 'G',
    defaultSeat: 3,
    vpip: 0.38,
    aggression: 0.44,
    bluffFreq: 0.10,
    tightness: 0.52,
  },
  {
    id: 'minimax',
    playerId: 'ai_minimax',
    name: 'MiniMax M4',
    avatarColor: '#E2167E',
    avatarInitial: 'M',
    defaultSeat: 4,
    vpip: 0.46,
    aggression: 0.72,
    bluffFreq: 0.24,
    tightness: 0.44,
  },
  {
    id: 'claude',
    playerId: 'ai_claude',
    name: 'Claude Opus 5.5',
    avatarColor: '#D97757',
    avatarInitial: 'C',
    defaultSeat: 6,
    vpip: 0.32,
    aggression: 0.60,
    bluffFreq: 0.15,
    tightness: 0.62,
  },
  {
    id: 'gpt',
    playerId: 'ai_gpt',
    name: 'GPT-6.2 Astra',
    avatarColor: '#181818',
    avatarInitial: 'G',
    defaultSeat: 7,
    vpip: 0.36,
    aggression: 0.62,
    bluffFreq: 0.18,
    tightness: 0.56,
  },
  {
    id: 'gemini',
    playerId: 'ai_gemini',
    name: 'Gemini 4.0 Neon',
    avatarColor: '#3186FF',
    avatarInitial: 'G',
    defaultSeat: 8,
    vpip: 0.40,
    aggression: 0.64,
    bluffFreq: 0.19,
    tightness: 0.50,
  },
] as const;

export function getAiPersona(playerId: string): AiPersona | undefined {
  return AI_PERSONAS.find((p) => p.playerId === playerId);
}

function preflopStrength(cards: Card[]): number {
  if (cards.length < 2) return 0.3;
  const [a, b] = [cards[0]!, cards[1]!].sort((x, y) => y.rank - x.rank);
  const paired = a.rank === b.rank;
  const suited = a.suit === b.suit;
  const gap = a.rank - b.rank;

  if (paired) {
    // 22 -> 0.56, TT -> 0.84, AA -> 0.99
    return Math.min(0.99, 0.50 + (a.rank / 14) * 0.49);
  }
  let score = (a.rank * 1.45 + b.rank * 0.85) / 33; // ~0.2..0.95
  if (suited) score += 0.08;
  if (gap === 1) score += 0.06;
  else if (gap === 2) score += 0.03;
  else if (gap >= 5) score -= 0.06;
  if (a.rank === 14 && b.rank >= 10) score += 0.12;
  if (a.rank === 13 && b.rank >= 11) score += 0.08;
  return Math.max(0.08, Math.min(0.94, score));
}

function postflopStrength(hole: Card[], board: Card[]): number {
  const ev = evaluateHand([...hole, ...board]);
  const baseByCat = [0.22, 0.52, 0.74, 0.83, 0.88, 0.91, 0.95, 0.98, 0.99, 1.0];
  let strength = baseByCat[ev.category] ?? 0.25;

  // Check if our hole cards actually contribute to top pair / overpair
  const boardMax = board.reduce((m, c) => Math.max(m, c.rank), 0);
  if (ev.category === 1) {
    const holeUsed = hole.some((c) => ev.coreCardIds.includes(c.id));
    if (!holeUsed) {
      strength = 0.34; // board pair only
    } else if (hole[0]!.rank === hole[1]!.rank && hole[0]!.rank > boardMax) {
      strength = 0.70; // overpair
    } else if (hole.some((c) => c.rank === boardMax)) {
      strength = 0.65; // top pair
    }
  }

  // Draw equity bonus on flop/turn
  if (board.length < 5 && ev.category < 4) {
    const all = [...hole, ...board];
    const suitCounts = new Map<string, number>();
    for (const c of all) suitCounts.set(c.suit, (suitCounts.get(c.suit) ?? 0) + 1);
    const hasFlushDraw = Array.from(suitCounts.values()).some((cnt) => cnt === 4);
    if (hasFlushDraw) strength = Math.min(0.76, strength + 0.16);

    const uniqueRanks = Array.from(new Set(all.map((c) => c.rank))).sort((a, b) => a - b);
    for (let i = 0; i <= uniqueRanks.length - 4; i++) {
      if (uniqueRanks[i + 3]! - uniqueRanks[i]! <= 4) {
        strength = Math.min(0.74, strength + 0.12);
        break;
      }
    }
  }

  return Math.max(0.05, Math.min(0.99, strength));
}

export function decideAiAction(
  snapshot: TableSnapshot,
  seatIndex: number,
  holeCards: Card[],
  rng: () => number = Math.random,
): PlayerActionInput {
  const seat = snapshot.seats[seatIndex];
  if (!seat || !seat.playerId) return { type: 'fold' };

  const persona = getAiPersona(seat.playerId) ?? AI_PERSONAS[0]!;
  const toCall = Math.max(0, snapshot.currentBet - seat.bet);
  const bb = snapshot.blinds[1];
  const pot = Math.max(bb, snapshot.pot);
  const potOdds = toCall > 0 ? toCall / (pot + toCall) : 0;

  const rawStrength =
    snapshot.board.length === 0
      ? preflopStrength(holeCards)
      : postflopStrength(holeCards, snapshot.board);

  // Add slight personality noise so bots feel organic & varied
  const noise = (rng() - 0.5) * 0.16;
  const strength = Math.max(0.02, Math.min(0.99, rawStrength + noise));

  const stackRatio = toCall / Math.max(1, seat.chips);

  // Facing a bet
  if (toCall > 0) {
    // Huge shove protection: only call big shoves with strong hands
    if (stackRatio >= 0.6 && strength < 0.72) {
      return { type: 'fold' };
    }

    // Monster hand -> raise or all-in
    if (strength > 0.80 && seat.chips > toCall && rng() < persona.aggression + 0.15) {
      const targetRaise = Math.max(
        snapshot.currentBet + snapshot.minRaise,
        Math.round((snapshot.currentBet + pot * (0.55 + rng() * 0.35)) / 5) * 5,
      );
      const maxTotal = seat.bet + seat.chips;
      if (targetRaise >= maxTotal * 0.85) {
        return { type: 'allin' };
      }
      return { type: 'raise', amount: Math.min(maxTotal, Math.max(snapshot.currentBet + snapshot.minRaise, targetRaise)) };
    }

    // Occasional bluff reraise in small pots
    if (
      snapshot.board.length > 0 &&
      toCall <= pot * 0.6 &&
      seat.chips > toCall * 3 &&
      rng() < persona.bluffFreq * 0.35
    ) {
      const targetRaise = Math.min(
        seat.bet + seat.chips,
        snapshot.currentBet + Math.max(snapshot.minRaise, Math.round(pot * 0.5)),
      );
      return { type: 'raise', amount: targetRaise };
    }

    // Call threshold adjusted by pot odds & personality
    const required = Math.max(
      potOdds + 0.12 + (persona.tightness - 0.5) * 0.18,
      snapshot.board.length === 0 ? 1 - persona.vpip * 1.35 : 0.36,
    );

    if (strength >= required || (toCall <= bb && strength >= 0.36)) {
      if (toCall >= seat.chips) return { type: 'allin' };
      return { type: 'call' };
    }

    return { type: 'fold' };
  }

  // No bet to call (can check or bet)
  const shouldBetValue = strength > 0.60 && rng() < persona.aggression + 0.12;
  const shouldBluff = rng() < persona.bluffFreq * 0.65;

  if ((shouldBetValue || shouldBluff) && seat.chips >= bb) {
    const fraction = strength > 0.82 ? 0.66 : 0.45 + rng() * 0.25;
    let betAmt = Math.max(bb, Math.round((pot * fraction) / 5) * 5);
    if (betAmt === 0) betAmt = bb;
    if (betAmt >= seat.chips * 0.85) {
      return strength > 0.78 ? { type: 'allin' } : { type: 'check' };
    }
    return { type: 'bet', amount: Math.min(seat.chips, betAmt) };
  }

  return { type: 'check' };
}
