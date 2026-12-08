import type { Card, HandCategory, HandEvaluation } from './types.js';

export const HAND_CATEGORY_LABELS: Record<HandCategory, string> = {
  0: '高牌',
  1: '一对',
  2: '两对',
  3: '三条',
  4: '顺子',
  5: '同花',
  6: '葫芦',
  7: '四条',
  8: '同花顺',
  9: '皇家同花顺',
};

function encodeScore(category: HandCategory, tiebreakers: number[]): number {
  // Base-15 packing: category * 15^5 + t0 * 15^4 + ... + t4
  let score = category;
  for (let i = 0; i < 5; i++) {
    score = score * 15 + (tiebreakers[i] ?? 0);
  }
  return score;
}

function evaluateFive(cards: Card[]): HandEvaluation {
  const sorted = [...cards].sort((a, b) => b.rank - a.rank);
  const ranks = sorted.map((c) => c.rank);
  const isFlush = sorted.every((c) => c.suit === sorted[0]!.suit);

  // Check straight (including A-5-4-3-2 wheel)
  let isStraight = false;
  let straightHigh = 0;
  const uniqueRanks = Array.from(new Set(ranks));
  if (uniqueRanks.length === 5) {
    if (uniqueRanks[0]! - uniqueRanks[4]! === 4) {
      isStraight = true;
      straightHigh = uniqueRanks[0]!;
    } else if (
      uniqueRanks[0] === 14 &&
      uniqueRanks[1] === 5 &&
      uniqueRanks[2] === 4 &&
      uniqueRanks[3] === 3 &&
      uniqueRanks[4] === 2
    ) {
      isStraight = true;
      straightHigh = 5;
    }
  }

  // Group by rank count
  const counts = new Map<number, Card[]>();
  for (const c of sorted) {
    const list = counts.get(c.rank) ?? [];
    list.push(c);
    counts.set(c.rank, list);
  }
  const groups = Array.from(counts.entries()).sort((a, b) => {
    if (b[1].length !== a[1].length) return b[1].length - a[1].length;
    return b[0] - a[0];
  });

  if (isFlush && isStraight) {
    const category: HandCategory = straightHigh === 14 ? 9 : 8;
    return {
      category,
      label: HAND_CATEGORY_LABELS[category],
      score: encodeScore(category, [straightHigh]),
      bestFive: sorted,
      coreCardIds: sorted.map((c) => c.id),
    };
  }

  if (groups[0]![1].length === 4) {
    const quadRank = groups[0]![0];
    const kickerRank = groups[1]![0];
    return {
      category: 7,
      label: HAND_CATEGORY_LABELS[7],
      score: encodeScore(7, [quadRank, kickerRank]),
      bestFive: [...groups[0]![1], ...groups[1]![1]],
      coreCardIds: groups[0]![1].map((c) => c.id),
    };
  }

  if (groups[0]![1].length === 3 && groups[1]![1].length === 2) {
    const tripRank = groups[0]![0];
    const pairRank = groups[1]![0];
    return {
      category: 6,
      label: HAND_CATEGORY_LABELS[6],
      score: encodeScore(6, [tripRank, pairRank]),
      bestFive: [...groups[0]![1], ...groups[1]![1]],
      coreCardIds: sorted.map((c) => c.id),
    };
  }

  if (isFlush) {
    return {
      category: 5,
      label: HAND_CATEGORY_LABELS[5],
      score: encodeScore(5, ranks),
      bestFive: sorted,
      coreCardIds: sorted.map((c) => c.id),
    };
  }

  if (isStraight) {
    return {
      category: 4,
      label: HAND_CATEGORY_LABELS[4],
      score: encodeScore(4, [straightHigh]),
      bestFive: sorted,
      coreCardIds: sorted.map((c) => c.id),
    };
  }

  if (groups[0]![1].length === 3) {
    const tripRank = groups[0]![0];
    const kickers = groups.slice(1).map((g) => g[0]);
    return {
      category: 3,
      label: HAND_CATEGORY_LABELS[3],
      score: encodeScore(3, [tripRank, ...kickers]),
      bestFive: [...groups[0]![1], ...groups[1]![1], ...groups[2]![1]],
      coreCardIds: groups[0]![1].map((c) => c.id),
    };
  }

  if (groups[0]![1].length === 2 && groups[1]![1].length === 2) {
    const highPair = groups[0]![0];
    const lowPair = groups[1]![0];
    const kicker = groups[2]![0];
    const core = [...groups[0]![1], ...groups[1]![1]];
    return {
      category: 2,
      label: HAND_CATEGORY_LABELS[2],
      score: encodeScore(2, [highPair, lowPair, kicker]),
      bestFive: [...core, ...groups[2]![1]],
      coreCardIds: core.map((c) => c.id),
    };
  }

  if (groups[0]![1].length === 2) {
    const pairRank = groups[0]![0];
    const kickers = groups.slice(1).map((g) => g[0]);
    return {
      category: 1,
      label: HAND_CATEGORY_LABELS[1],
      score: encodeScore(1, [pairRank, ...kickers]),
      bestFive: [...groups[0]![1], ...groups[1]![1], ...groups[2]![1], ...groups[3]![1]],
      coreCardIds: groups[0]![1].map((c) => c.id),
    };
  }

  return {
    category: 0,
    label: HAND_CATEGORY_LABELS[0],
    score: encodeScore(0, ranks),
    bestFive: sorted,
    coreCardIds: [sorted[0]!.id],
  };
}

/**
 * Evaluate best Texas Hold'em hand from 2..7 cards.
 * - For 5..7 cards: checks every C(n,5) combination and returns the exact maximum.
 * - For 2..4 cards (preflop preview): detects pocket pair / trips / high card.
 */
export function evaluateHand(cards: Card[]): HandEvaluation {
  if (cards.length < 5) {
    const sorted = [...cards].sort((a, b) => b.rank - a.rank);
    const counts = new Map<number, Card[]>();
    for (const c of sorted) {
      const arr = counts.get(c.rank) ?? [];
      arr.push(c);
      counts.set(c.rank, arr);
    }
    const groups = Array.from(counts.entries()).sort((a, b) =>
      b[1].length !== a[1].length ? b[1].length - a[1].length : b[0] - a[0],
    );
    if (groups[0] && groups[0][1].length === 2) {
      return {
        category: 1,
        label: HAND_CATEGORY_LABELS[1],
        score: encodeScore(1, [groups[0][0], ...groups.slice(1).map((g) => g[0])]),
        bestFive: sorted,
        coreCardIds: groups[0][1].map((c) => c.id),
      };
    }
    return {
      category: 0,
      label: HAND_CATEGORY_LABELS[0],
      score: encodeScore(0, sorted.map((c) => c.rank)),
      bestFive: sorted,
      coreCardIds: sorted[0] ? [sorted[0].id] : [],
    };
  }

  if (cards.length === 5) {
    return evaluateFive(cards);
  }

  let best: HandEvaluation | null = null;
  const n = cards.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const ev = evaluateFive([cards[a]!, cards[b]!, cards[c]!, cards[d]!, cards[e]!]);
            if (!best || ev.score > best.score) {
              best = ev;
            }
          }
        }
      }
    }
  }
  return best!;
}
