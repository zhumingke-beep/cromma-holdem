import type { HandEvaluation } from './types.js';

export interface PotContributor {
  seatIndex: number;
  playerId: string;
  committed: number;
  folded: boolean;
  evalResult?: HandEvaluation;
}

export interface PotSlice {
  amount: number;
  eligibleSeatIndices: number[];
}

export interface PotPayout {
  seatIndex: number;
  playerId: string;
  amount: number;
  isSplit: boolean;
}

/**
 * Builds main pot + side pots accurately from arbitrary all-in commitments.
 */
export function buildSidePots(contributors: PotContributor[]): PotSlice[] {
  const activeLevels = Array.from(
    new Set(
      contributors
        .filter((c) => c.committed > 0 && !c.folded)
        .map((c) => c.committed),
    ),
  ).sort((a, b) => a - b);

  // Include max committed level in case a folded player committed more (rare dead money)
  const maxCommitted = contributors.reduce((m, c) => Math.max(m, c.committed), 0);
  if (activeLevels.length === 0) {
    return maxCommitted > 0
      ? [{ amount: contributors.reduce((s, c) => s + c.committed, 0), eligibleSeatIndices: [] }]
      : [];
  }

  const slices: PotSlice[] = [];
  let prev = 0;
  for (const level of activeLevels) {
    let sliceAmount = 0;
    for (const c of contributors) {
      if (c.committed > prev) {
        sliceAmount += Math.min(c.committed, level) - prev;
      }
    }
    const eligible = contributors
      .filter((c) => !c.folded && c.committed >= level)
      .map((c) => c.seatIndex);
    if (sliceAmount > 0) {
      // Merge with previous slice if identical eligible set
      const last = slices[slices.length - 1];
      if (
        last &&
        last.eligibleSeatIndices.length === eligible.length &&
        last.eligibleSeatIndices.every((s, idx) => s === eligible[idx])
      ) {
        last.amount += sliceAmount;
      } else {
        slices.push({ amount: sliceAmount, eligibleSeatIndices: eligible });
      }
    }
    prev = level;
  }

  // Any leftover dead money above the highest active commitment returns to the highest active level
  if (maxCommitted > prev && slices.length > 0) {
    let extra = 0;
    for (const c of contributors) {
      if (c.committed > prev) extra += c.committed - prev;
    }
    slices[slices.length - 1]!.amount += extra;
  }

  return slices;
}

/**
 * Resolves all pot slices and assigns odd chips clockwise starting left of dealerSeat.
 */
export function distributePots(
  contributors: PotContributor[],
  dealerSeat: number,
  maxSeats = 9,
): { payouts: PotPayout[]; potSlices: PotSlice[] } {
  const potSlices = buildSidePots(contributors);
  const bySeat = new Map<number, PotContributor>();
  for (const c of contributors) bySeat.set(c.seatIndex, c);

  const totals = new Map<number, { amount: number; isSplit: boolean }>();

  for (const slice of potSlices) {
    const eligible = slice.eligibleSeatIndices
      .map((idx) => bySeat.get(idx))
      .filter((c): c is PotContributor => Boolean(c && !c.folded));

    if (eligible.length === 0) continue;

    let winners: PotContributor[];
    if (eligible.length === 1) {
      winners = [eligible[0]!];
    } else {
      let maxScore = -1;
      for (const c of eligible) {
        const sc = c.evalResult?.score ?? 0;
        if (sc > maxScore) maxScore = sc;
      }
      winners = eligible.filter((c) => (c.evalResult?.score ?? 0) === maxScore);
    }

    // Order winners clockwise starting first left of dealerSeat for odd chip rule
    winners.sort((a, b) => {
      const da = (a.seatIndex - dealerSeat - 1 + maxSeats * 2) % maxSeats;
      const db = (b.seatIndex - dealerSeat - 1 + maxSeats * 2) % maxSeats;
      return da - db;
    });

    const baseShare = Math.floor(slice.amount / winners.length);
    let remainder = slice.amount % winners.length;
    const isSplit = winners.length > 1;

    for (const w of winners) {
      const bonus = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder--;
      const prev = totals.get(w.seatIndex) ?? { amount: 0, isSplit: false };
      totals.set(w.seatIndex, {
        amount: prev.amount + baseShare + bonus,
        isSplit: prev.isSplit || isSplit,
      });
    }
  }

  const payouts: PotPayout[] = [];
  for (const [seatIndex, info] of totals.entries()) {
    const c = bySeat.get(seatIndex)!;
    payouts.push({
      seatIndex,
      playerId: c.playerId,
      amount: info.amount,
      isSplit: info.isSplit,
    });
  }

  payouts.sort((a, b) => b.amount - a.amount);
  return { payouts, potSlices };
}
