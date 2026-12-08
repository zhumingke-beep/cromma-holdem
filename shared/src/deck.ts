import type { Card, Rank, Suit } from './types.js';

export const SUITS: readonly Suit[] = ['s', 'h', 'd', 'c'] as const;
export const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const;

export function rankToChar(rank: Rank): string {
  switch (rank) {
    case 14: return 'A';
    case 13: return 'K';
    case 12: return 'Q';
    case 11: return 'J';
    case 10: return 'T';
    default: return String(rank);
  }
}

export function rankToDisplay(rank: Rank): string {
  switch (rank) {
    case 14: return 'A';
    case 13: return 'K';
    case 12: return 'Q';
    case 11: return 'J';
    case 10: return '10';
    default: return String(rank);
  }
}

export function suitToSymbol(suit: Suit): string {
  switch (suit) {
    case 's': return '♠';
    case 'h': return '♥';
    case 'd': return '♦';
    case 'c': return '♣';
  }
}

export function isRedSuit(suit: Suit): boolean {
  return suit === 'h' || suit === 'd';
}

export function makeCard(rank: Rank, suit: Suit): Card {
  return { rank, suit, id: `${rankToChar(rank)}${suit}` };
}

export function parseCard(id: string): Card {
  const s = id.slice(-1) as Suit;
  const rStr = id.slice(0, -1).toUpperCase();
  let rank: Rank;
  switch (rStr) {
    case 'A': rank = 14; break;
    case 'K': rank = 13; break;
    case 'Q': rank = 12; break;
    case 'J': rank = 11; break;
    case 'T':
    case '10': rank = 10; break;
    default: rank = Number(rStr) as Rank; break;
  }
  return makeCard(rank, s);
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push(makeCard(rank, suit));
    }
  }
  return deck;
}

function secureRandomInt(maxExclusive: number): number {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
    let val = 0;
    do {
      globalThis.crypto.getRandomValues(buf);
      val = buf[0]!;
    } while (val >= limit);
    return val % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

export function shuffleDeck(cards: Card[] = createDeck()): Card[] {
  const arr = [...cards];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}
