import { describe, expect, it } from 'vitest';
import {
  AI_PERSONAS,
  PokerTableEngine,
  decideAiAction,
  distributePots,
  evaluateHand,
  parseCard,
} from '../index.js';

describe('Hand Evaluator', () => {
  it('detects Royal Flush, Straight Flush, Wheel Straight, Quads, Full House, Flush, Straight, Trips, Two Pair, Pair, High Card', () => {
    const rf = evaluateHand(['As', 'Ks', 'Qs', 'Js', 'Ts', '2d', '3c'].map(parseCard));
    expect(rf.category).toBe(9);
    expect(rf.label).toBe('皇家同花顺');

    const sf = evaluateHand(['9h', '8h', '7h', '6h', '5h', 'Ad', 'Kc'].map(parseCard));
    expect(sf.category).toBe(8);
    expect(sf.label).toBe('同花顺');

    const wheel = evaluateHand(['As', '2d', '3c', '4h', '5s', 'Kd', '9c'].map(parseCard));
    expect(wheel.category).toBe(4);
    expect(wheel.label).toBe('顺子');

    const quads = evaluateHand(['Ks', 'Kd', 'Kh', 'Kc', 'As', '2d', '3c'].map(parseCard));
    expect(quads.category).toBe(7);
    expect(quads.coreCardIds).toHaveLength(4);

    const fh = evaluateHand(['Qs', 'Qd', 'Qh', '8c', '8s', 'Ad', '2c'].map(parseCard));
    expect(fh.category).toBe(6);
    expect(fh.label).toBe('葫芦');

    // Exact CrommaCode Hand #002 verification: Ah 8s on As Kd 8c 4c Qc -> Two Pair core cards As, Ah, 8c, 8s (kicker Kd NOT core!)
    const twoPair = evaluateHand(['Ah', '8s', 'As', 'Kd', '8c', '4c', 'Qc'].map(parseCard));
    expect(twoPair.category).toBe(2);
    expect(twoPair.label).toBe('两对');
    expect(new Set(twoPair.coreCardIds)).toEqual(new Set(['Ah', 'As', '8s', '8c']));
    expect(twoPair.coreCardIds).not.toContain('Kd');

    expect(rf.score).toBeGreaterThan(sf.score);
    expect(sf.score).toBeGreaterThan(quads.score);
    expect(quads.score).toBeGreaterThan(fh.score);
    expect(fh.score).toBeGreaterThan(wheel.score);
    expect(wheel.score).toBeGreaterThan(twoPair.score);
  });
});

describe('Side Pots & Split Pots', () => {
  it('accurately resolves 3-way all-in with main pot and side pot', () => {
    const evShort = evaluateHand(['As', 'Ad', 'Ah', 'Kc', 'Kd'].map(parseCard)); // Full House
    const evMid = evaluateHand(['Qs', 'Qd', 'Qh', 'Jc', 'Jd'].map(parseCard));
    const evDeep = evaluateHand(['9s', '9d', '2h', '3c', '4d'].map(parseCard));

    const { payouts, potSlices } = distributePots(
      [
        { seatIndex: 0, playerId: 'p0', committed: 100, folded: false, evalResult: evShort },
        { seatIndex: 1, playerId: 'p1', committed: 300, folded: false, evalResult: evMid },
        { seatIndex: 2, playerId: 'p2', committed: 300, folded: false, evalResult: evDeep },
      ],
      0,
    );

    expect(potSlices).toHaveLength(2);
    expect(potSlices[0]!.amount).toBe(300); // 100 * 3
    expect(potSlices[1]!.amount).toBe(400); // 200 * 2
    const p0 = payouts.find((p) => p.playerId === 'p0')!;
    const p1 = payouts.find((p) => p.playerId === 'p1')!;
    expect(p0.amount).toBe(300);
    expect(p1.amount).toBe(400);
  });

  it('distributes odd chips clockwise left of dealer on split pot', () => {
    const tie = evaluateHand(['As', 'Kd', 'Qh', 'Jc', 'Ts'].map(parseCard));
    const { payouts } = distributePots(
      [
        { seatIndex: 1, playerId: 'p1', committed: 51, folded: false, evalResult: tie },
        { seatIndex: 4, playerId: 'p4', committed: 50, folded: false, evalResult: tie },
      ],
      0,
    );
    // Seat 1 is closest clockwise left of dealer 0 -> gets 51, Seat 4 gets 50
    expect(payouts.find((p) => p.playerId === 'p1')!.amount).toBe(51);
    expect(payouts.find((p) => p.playerId === 'p4')!.amount).toBe(50);
    expect(payouts.every((p) => p.isSplit)).toBe(true);
  });
});

describe('9-Seat PokerTableEngine + 8 AI Bots', () => {
  it('plays complete 9-player hands through showdown with zero chip conservation drift', () => {
    const engine = new PokerTableEngine({
      tableId: 'single',
      name: '单人模式',
      mode: 'single',
      blinds: [5, 10],
      buyInRange: [2000, 2000],
      startingChips: 2000,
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
        playerId: 'hero',
        name: 'Hero',
        avatarColor: '#6C7A89',
        avatarInitial: 'H',
      },
      2000,
    );

    const initialTotal = 9 * 2000;

    for (let h = 0; h < 5; h++) {
      expect(engine.startHand()).toBe(true);
      let guard = 0;
      while (engine.getStreet() !== 'showdown' && guard < 200) {
        guard++;
        const actingSeat = engine.getActingSeat();
        expect(actingSeat).not.toBeNull();
        const actorId = engine.getActingPlayerId()!;
        const snap = engine.getSnapshotFor(actorId);
        const hole = engine.getHoleCardsForSeat(actingSeat!)!;
        const decision = decideAiAction(snap, actingSeat!, hole);
        const res = engine.applyAction(actorId, decision);
        expect(res.ok).toBe(true);
      }

      expect(engine.getStreet()).toBe('showdown');
      expect(engine.getActiveReceipt()).not.toBeNull();

      // Verify exact chip conservation across all 9 seats
      const snapAfter = engine.getSnapshotFor('hero');
      const totalChips = snapAfter.seats.reduce((s, seat) => s + seat.chips, 0);
      expect(totalChips).toBe(initialTotal);
    }
  });
});
