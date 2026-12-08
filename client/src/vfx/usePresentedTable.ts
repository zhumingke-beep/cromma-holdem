import { useEffect, useRef, useState } from 'react';
import type { Card, TableSnapshot, TableVfxEvent } from '@cromma-holdem/shared';
import { mechAudio } from '../audio/mechSynth';

export interface PresentedTableState {
  /** Number of board cards currently landed & visible on DOM (0..5) */
  visibleBoardCount: number;
  /** Board card indices that have already landed (triggers 3D rotateY flip on mount) */
  flippedBoardIndices: Set<number>;
  /** Whether hero's hole cards have finished dealing */
  holeCardsDealt: boolean;
  /** Whether hero's hole cards have executed their 3D flip face-up */
  heroCardsFlipped: boolean;
  /** Whether the active receipt is ready to extrude (delayed cleanly after showdown pills!) */
  showReceipt: boolean;
  /** Whether to show showdown rank pills before receipt arrives */
  showShowdownPills: boolean;
  /** Seats whose newly tossed bet chips are still mid-flight (hide static DOM stack briefly) */
  flyingBetSeats: Set<number>;
  /** Visually held center pot value (updates when pot sweep lands!) */
  displayCenterPot: number;
  /** Visually gated acting seat (waits until board deal / hole deal finishes) */
  displayActingSeat: number | null;
  /** Increments on All-In eruption to trigger subtle tabletop micro-shake */
  allInPulse: number;
  /** Synthesized & timed VFX events delivered to the 60fps Canvas */
  timedVfxEvents: TableVfxEvent[];
}

/**
 * Presentation Director — decouples instant authoritative engine state transitions
 * into CrommaCode's exact tactile beat-by-beat choreography:
 *
 * 1. Blinds post -> 420ms -> Hole cards deal -> 720ms -> First turn illuminates
 * 2. Street transition: Bet chips sweep to center pot (480ms) -> Center pot updates
 *    -> Robotic arm suction-delivers EACH board card sequentially (360ms each) -> 3D flip!
 * 3. All-In Runout: Multi-street sweat pauses (Flop -> 650ms -> Turn -> 800ms -> River -> 600ms)
 * 4. Showdown: Pot sweeps (500ms) -> Cards flip + Hand-Rank Pills stagger (1250ms) -> Thermal Receipt extrudes!
 */
export function usePresentedTable(snapshot: TableSnapshot): PresentedTableState {
  const [visibleBoardCount, setVisibleBoardCount] = useState(snapshot.board.length);
  const [flippedBoardIndices, setFlippedBoardIndices] = useState<Set<number>>(
    () => new Set(snapshot.board.map((_, i) => i)),
  );
  const [holeCardsDealt, setHoleCardsDealt] = useState(snapshot.street !== 'waiting' && snapshot.board.length > 0);
  const [heroCardsFlipped, setHeroCardsFlipped] = useState(snapshot.board.length > 0);
  const [showReceipt, setShowReceipt] = useState(Boolean(snapshot.activeReceipt));
  const [showShowdownPills, setShowShowdownPills] = useState(false);
  const [flyingBetSeats, setFlyingBetSeats] = useState<Set<number>>(new Set());
  const [displayCenterPot, setDisplayCenterPot] = useState(snapshot.centerPot);
  const [gatingTurn, setGatingTurn] = useState(false);
  const [allInPulse, setAllInPulse] = useState(0);
  const [timedVfxEvents, setTimedVfxEvents] = useState<TableVfxEvent[]>([]);

  // Initialize lastHandRef to 0 so Hand #1 plays the full Blind -> Deal -> 3D Flip choreography!
  const lastHandRef = useRef<number>(0);
  const lastBoardLenRef = useRef<number>(snapshot.board.length);
  const lastSeqRef = useRef<number>(0);
  const lastReceiptIdRef = useRef<string | null>(snapshot.activeReceipt?.id ?? null);
  const synthSeqRef = useRef<number>(100000);
  const timersRef = useRef<number[]>([]);

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  };

  const clearTimers = () => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  };

  const emitCanvasEvent = (ev: Omit<TableVfxEvent, 'seq' | 'ts'>) => {
    synthSeqRef.current += 1;
    const full: TableVfxEvent = { ...ev, seq: synthSeqRef.current, ts: Date.now() };
    setTimedVfxEvents((prev) => [...prev.slice(-36), full]);
  };

  // Cleanup timers on unmount or table switch
  useEffect(() => {
    return () => clearTimers();
  }, [snapshot.tableId]);

  useEffect(() => {
    const newEvents = snapshot.vfxEvents.filter((e) => e.seq > lastSeqRef.current);
    const now = Date.now();
    const isInitialJoin = lastSeqRef.current === 0 && newEvents.length > 0;
    if (newEvents.length > 0) {
      lastSeqRef.current = newEvents[newEvents.length - 1]!.seq;
    }

    // Initial table join mid-hand: snap cleanly without replaying stale history
    if (isInitialJoin && snapshot.board.length > 0) {
      lastHandRef.current = snapshot.handNumber;
      setVisibleBoardCount(snapshot.board.length);
      setFlippedBoardIndices(new Set(snapshot.board.map((_, i) => i)));
      setHoleCardsDealt(true);
      setHeroCardsFlipped(true);
      setDisplayCenterPot(snapshot.centerPot);
      setShowReceipt(Boolean(snapshot.activeReceipt));
      setGatingTurn(false);
      return;
    }

    // 1. New Hand Detected (including Hand #1 right after sitting down!)
    if (snapshot.handNumber > 0 && snapshot.handNumber !== lastHandRef.current) {
      clearTimers();
      lastHandRef.current = snapshot.handNumber;
      lastBoardLenRef.current = 0;
      lastReceiptIdRef.current = null;
      setVisibleBoardCount(0);
      setFlippedBoardIndices(new Set());
      setShowReceipt(false);
      setShowShowdownPills(false);
      setDisplayCenterPot(0);
      setFlyingBetSeats(new Set());
      setHoleCardsDealt(false);
      setHeroCardsFlipped(false);
      setGatingTurn(true);

      const blinds = newEvents.filter((e) => e.type === 'blind_posted');
      const holeDeal = newEvents.find((e) => e.type === 'hole_cards_dealt');

      // Stage SB then BB chips (220ms apart)
      blinds.forEach((b, idx) => {
        const delay = idx * 220;
        schedule(() => {
          if (b.seatIndex !== undefined) {
            setFlyingBetSeats((prev) => new Set(prev).add(b.seatIndex!));
            schedule(() => {
              setFlyingBetSeats((prev) => {
                const next = new Set(prev);
                next.delete(b.seatIndex!);
                return next;
              });
            }, 340);
          }
          emitCanvasEvent(b);
        }, delay);
      });

      // Stage Hole Card Deal -> Land face-down -> 3D flip face-up!
      const dealStart = blinds.length > 0 ? 480 : 120;
      if (holeDeal) {
        schedule(() => {
          emitCanvasEvent(holeDeal);
        }, dealStart);
        schedule(() => {
          setHoleCardsDealt(true);
        }, dealStart + 380);
        schedule(() => {
          setHeroCardsFlipped(true);
          mechAudio.playCardFlip(0);
          mechAudio.playCardFlip(0.075);
        }, dealStart + 520);
        schedule(() => {
          setGatingTurn(false);
        }, dealStart + 820);
      } else {
        setHoleCardsDealt(true);
        setHeroCardsFlipped(true);
        setGatingTurn(false);
      }
      return;
    }

    // 2. Normal In-Hand Events (Actions, Fold Lasers, Pot Sweeps, Board Deals, Showdown, Receipt Burn)
    let cursorMs = 0;
    let dealtStreetsThisTick = 0;

    for (const ev of newEvents) {
      if (now - ev.ts > 2600 && ev.type !== 'receipt_burn' && ev.type !== 'receipt_ready') continue;

      if (ev.type === 'player_action') {
        const sIdx = ev.seatIndex;
        const isAllIn = Boolean(ev.isAllIn);
        const amt = ev.amount ?? 0;
        if (isAllIn) {
          setAllInPulse((n) => n + 1);
        }
        if (sIdx !== undefined && amt > 0) {
          setFlyingBetSeats((prev) => new Set(prev).add(sIdx));
          const landMs = isAllIn ? 780 : 340;
          schedule(() => {
            setFlyingBetSeats((prev) => {
              const next = new Set(prev);
              next.delete(sIdx);
              return next;
            });
          }, landMs);
          emitCanvasEvent(ev);
          cursorMs = Math.max(cursorMs, isAllIn ? 620 : 280);
        } else {
          if (ev.kind === 'check') {
            mechAudio.playCheckKnock();
          }
          emitCanvasEvent(ev);
        }
      } else if (ev.type === 'player_fold_laser') {
        emitCanvasEvent(ev);
      } else if (ev.type === 'chips_to_pot') {
        const sweepDelay = cursorMs;
        const targetPot = ev.newPot ?? snapshot.centerPot;
        setGatingTurn(true);
        schedule(() => {
          emitCanvasEvent(ev);
        }, sweepDelay);
        schedule(() => {
          setDisplayCenterPot(targetPot);
        }, sweepDelay + 480);
        cursorMs = sweepDelay + 540;
      } else if (ev.type === 'board_dealt') {
        // Sequential suction-arm board deal: ONE card at a time + 3D flip upon landing!
        const cards: Card[] = ev.cards ?? [];
        const startIdx = ev.startIndex ?? lastBoardLenRef.current;
        if (dealtStreetsThisTick > 0) {
          // Dramatic All-In multi-street sweat pause (Flop -> 680ms -> Turn -> 820ms -> River)!
          cursorMs += dealtStreetsThisTick === 1 ? 680 : 820;
        }
        dealtStreetsThisTick += 1;

        setGatingTurn(true);
        cards.forEach((card, i) => {
          const slotIdx = startIdx + i;
          const cardLaunch = cursorMs + i * 380;
          // Emit single-card suction-arm delivery event
          schedule(() => {
            emitCanvasEvent({
              type: 'board_dealt',
              street: ev.street,
              cards: [card],
              startIndex: slotIdx,
            });
          }, cardLaunch);

          // Card lands face-down in DOM at +310ms, then flips face-up 3D at +350ms!
          schedule(() => {
            setVisibleBoardCount((prev) => Math.max(prev, slotIdx + 1));
          }, cardLaunch + 300);
          schedule(() => {
            setFlippedBoardIndices((prev) => {
              const next = new Set(prev);
              next.add(slotIdx);
              return next;
            });
            mechAudio.playCardFlip(0);
          }, cardLaunch + 360);
        });

        cursorMs += cards.length * 380 + 260;
        lastBoardLenRef.current = Math.max(lastBoardLenRef.current, startIdx + cards.length);
      } else if (ev.type === 'showdown_reveal') {
        const revealAt = cursorMs + 140;
        const winnerSeats = snapshot.activeReceipt?.winners.map((w) => w.seatIndex) ?? [];
        const heroWon =
          snapshot.heroSeatIndex !== null && winnerSeats.includes(snapshot.heroSeatIndex);
        schedule(() => {
          setShowShowdownPills(true);
          mechAudio.playChime(heroWon || winnerSeats.length > 0);
          emitCanvasEvent({ ...ev, winnerSeats });
        }, revealAt);
        cursorMs = revealAt + 1180;
      } else if (ev.type === 'receipt_ready') {
        const receiptAt = Math.max(cursorMs + 180, 620);
        const receiptId = snapshot.activeReceipt?.id ?? null;
        const winnerSeats = snapshot.activeReceipt?.isFoldWin
          ? (snapshot.activeReceipt?.winners.map((w) => w.seatIndex) ?? [])
          : [];
        lastReceiptIdRef.current = receiptId;
        schedule(() => {
          setShowReceipt(true);
          emitCanvasEvent({ ...ev, winnerSeats });
        }, receiptAt);
        cursorMs = receiptAt + 200;
      } else if (ev.type === 'receipt_burn') {
        setShowReceipt(true);
        emitCanvasEvent(ev);
      }
    }

    // Release turn gate cleanly after staged animations complete
    if (cursorMs > 0) {
      schedule(() => {
        setGatingTurn(false);
        setVisibleBoardCount(snapshot.board.length);
        setDisplayCenterPot(snapshot.centerPot);
      }, cursorMs + 80);
    } else if (snapshot.board.length > lastBoardLenRef.current) {
      // Fallback sync if board jumped without events
      lastBoardLenRef.current = snapshot.board.length;
      setVisibleBoardCount(snapshot.board.length);
      setFlippedBoardIndices(new Set(snapshot.board.map((_, i) => i)));
      setDisplayCenterPot(snapshot.centerPot);
    }

    // Sync receipt clear cleanly
    if (!snapshot.activeReceipt && lastReceiptIdRef.current !== null) {
      lastReceiptIdRef.current = null;
      setShowReceipt(false);
      setShowShowdownPills(false);
    }
  }, [snapshot]);

  return {
    visibleBoardCount: Math.min(visibleBoardCount, snapshot.board.length),
    flippedBoardIndices,
    holeCardsDealt,
    heroCardsFlipped,
    showReceipt: showReceipt && Boolean(snapshot.activeReceipt),
    showShowdownPills,
    flyingBetSeats,
    displayCenterPot,
    displayActingSeat: gatingTurn ? null : snapshot.actingSeat,
    allInPulse,
    timedVfxEvents,
  };
}
