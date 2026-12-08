import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ClockCounterClockwise,
  DeviceRotate,
  GearSix,
  SignOut,
  SpeakerHigh,
  SpeakerSlash,
  Ticket,
} from '@phosphor-icons/react';
import { evaluateHand, type PlayerActionInput, type TableSnapshot } from '@cromma-holdem/shared';
import { mechAudio } from '../audio/mechSynth';
import type { ConnectionStatus } from '../net/client';
import { TableVfxCanvas, type TableGeometry } from '../vfx/TableVfxCanvas';
import { usePresentedTable } from '../vfx/usePresentedTable';
import { BettingDeck } from './BettingDeck';
import { ChipStack } from './ChipStack';
import { DealerConsole } from './DealerConsole';
import { PlayingCard } from './PlayingCard';
import { PresenceWidget } from './PresenceWidget';
import { SeatPod } from './SeatPod';
import { TableFrameSvg } from './TableFrameSvg';
import { ThermalReceipt } from './ThermalReceipt';

interface TableViewProps {
  snapshot: TableSnapshot;
  connectionStatus: ConnectionStatus;
  onAction: (action: PlayerActionInput) => void;
  onShowCards: () => void;
  onLeave: () => void;
  onStandUp: () => void;
  onOpenHistory: () => void;
  onOpenInvite: () => void;
  onOpenSettings: () => void;
  onSitSeatClick: (seatIndex: number) => void;
  muted: boolean;
  onToggleMute: () => void;
}

interface ComputedSeatPlacement {
  x: number;
  y: number;
  betX: number;
  betY: number;
  cardX: number;
  cardY: number;
  cardPlacement: 'above' | 'below' | 'left' | 'right';
}

export const TableView: React.FC<TableViewProps> = ({
  snapshot,
  connectionStatus,
  onAction,
  onShowCards,
  onLeave,
  onStandUp,
  onOpenHistory,
  onOpenInvite,
  onOpenSettings,
  onSitSeatClick,
  muted,
  onToggleMute,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [winSize, setWinSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 820,
  }));
  const [stageSize, setStageSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? Math.max(460, window.innerHeight - 150) : 670,
  }));
  const [layoutOverride, setLayoutOverride] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [burnProgress, setBurnProgress] = useState(0);
  const [shaking, setShaking] = useState(false);

  // Client Presentation Director — controls exact staged choreography & rhythm!
  const presented = usePresentedTable(snapshot);

  // Tactile subtle tabletop micro-shake when anyone slams All-In
  useEffect(() => {
    if (presented.allInPulse <= 0) return;
    setShaking(true);
    const id = window.setTimeout(() => setShaking(false), 260);
    return () => window.clearTimeout(id);
  }, [presented.allInPulse]);

  // Subtle urgent watch-escapement tick in last 5s of online Hero turn
  useEffect(() => {
    if (
      snapshot.mode === 'single' ||
      snapshot.heroSeatIndex === null ||
      presented.displayActingSeat !== snapshot.heroSeatIndex ||
      !snapshot.turnStartedAt
    ) {
      return;
    }
    const id = window.setInterval(() => {
      const remaining = snapshot.turnDurationMs - (Date.now() - snapshot.turnStartedAt!);
      if (remaining > 0 && remaining <= 5500) {
        mechAudio.playUrgentTick();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [snapshot.mode, snapshot.heroSeatIndex, presented.displayActingSeat, snapshot.turnStartedAt, snapshot.turnDurationMs]);

  // Highlight core made-hand cards (live for Hero postflop OR showdown winning cards!)
  const coreHighlightIds = useMemo<Set<string>>(() => {
    const out = new Set<string>();
    if (presented.showShowdownPills && snapshot.activeReceipt && !snapshot.activeReceipt.isFoldWin) {
      for (const id of snapshot.activeReceipt.coreBoardCardIds) out.add(id);
      for (const w of snapshot.activeReceipt.winners) {
        for (const id of w.coreCardIds ?? []) out.add(id);
      }
      return out;
    }
    if (snapshot.heroSeatIndex !== null && presented.visibleBoardCount >= 3) {
      const hero = snapshot.seats[snapshot.heroSeatIndex];
      if (hero && !hero.folded && hero.holeCards && hero.holeCards.length === 2) {
        const visibleBoard = snapshot.board.slice(0, presented.visibleBoardCount);
        const ev = evaluateHand([...hero.holeCards, ...visibleBoard]);
        if (ev.category >= 1) {
          for (const id of ev.coreCardIds) out.add(id);
        }
      }
    }
    return out;
  }, [presented.showShowdownPills, presented.visibleBoardCount, snapshot]);

  useEffect(() => {
    const onResize = () => setWinSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const prevActingRef = useRef<number | null>(null);
  useEffect(() => {
    if (
      snapshot.heroSeatIndex !== null &&
      presented.displayActingSeat === snapshot.heroSeatIndex &&
      prevActingRef.current !== snapshot.heroSeatIndex
    ) {
      mechAudio.playChime(false);
    }
    prevActingRef.current = presented.displayActingSeat;
  }, [presented.displayActingSeat, snapshot.heroSeatIndex]);

  useEffect(() => {
    if (!snapshot.activeReceipt || !snapshot.receiptBurning) {
      setBurnProgress(0);
    }
  }, [snapshot.activeReceipt?.id, snapshot.receiptBurning]);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setStageSize({ w: r.width, h: r.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Only auto-portrait on true phone portrait screens (never hijack desktop/square!)
  const isNaturalPortrait = winSize.w < 680 && winSize.h > winSize.w * 1.12;
  const isPortrait =
    layoutOverride === 'auto' ? isNaturalPortrait : layoutOverride === 'portrait';
  const compact = isPortrait || winSize.w < 840;

  // Exact SVG Rail Inset & Dealer Console U-Notch Dimensions
  const railInset = useMemo(() => {
    const w = stageSize.w;
    const h = stageSize.h;
    if (isPortrait) {
      return {
        left: Math.max(36, Math.round(w * 0.09)),
        right: Math.max(36, Math.round(w * 0.09)),
        top: 66,
        bottom: 52,
      };
    }
    return {
      left: Math.max(76, Math.round(w * 0.088)),
      right: Math.max(76, Math.round(w * 0.088)),
      top: Math.max(66, Math.round(h * 0.11)),
      bottom: Math.max(58, Math.round(h * 0.105)),
    };
  }, [stageSize, isPortrait]);

  const notch = useMemo(() => {
    const innerW = Math.max(200, stageSize.w - railInset.left - railInset.right);
    if (isPortrait) {
      return { width: Math.min(218, innerW * 0.62), depth: 56 };
    }
    return { width: Math.min(340, innerW * 0.36), depth: 92 };
  }, [stageSize.w, railInset, isPortrait]);

  // Dynamic Museum-Grade Card Sizing (104×148px on Desktop, 54×76px on Portrait!)
  const cardSizing = useMemo(() => {
    const innerW = Math.max(240, stageSize.w - railInset.left - railInset.right);
    if (isPortrait) {
      const boardW = Math.max(44, Math.min(50, Math.floor((innerW - 34) / 5.4)));
      const heroW = Math.max(66, Math.min(76, Math.floor(innerW * 0.21)));
      const oppW = Math.max(38, Math.min(44, Math.floor(innerW * 0.12)));
      return { boardW, boardH: Math.round(boardW * 1.42), heroW, oppW };
    }
    // Landscape: generous CrommaCode ~104×148px board & hero cards!
    const boardW = Math.max(76, Math.min(106, Math.floor((innerW - 210) / 5.35)));
    const heroW = Math.max(78, Math.min(104, Math.round(boardW * 0.98)));
    const oppW = Math.max(58, Math.min(78, Math.round(boardW * 0.74)));
    return { boardW, boardH: Math.round(boardW * 1.42), heroW, oppW };
  }, [stageSize.w, railInset, isPortrait]);

  // Compute Exact Rail-Clamped Coordinates for All 9 Seat Pods + Non-Colliding Bet Spots
  const seatPlacements = useMemo<ComputedSeatPlacement[]>(() => {
    const w = stageSize.w;
    const h = stageSize.h;
    const x1 = railInset.left;
    const x2 = w - railInset.right;
    const y1 = railInset.top;
    const y2 = h - railInset.bottom;
    const rw = x2 - x1;
    const rh = y2 - y1;

    if (isPortrait) {
      const specs: Array<{
        x: number; y: number; betX: number; betY: number; cardPlacement: 'above' | 'below' | 'left' | 'right';
      }> = [
        // 0: Top-Left straddling top rail corner
        { x: x1 + rw * 0.12, y: y1 + 2, betX: x1 + rw * 0.27, betY: y1 + rh * 0.24, cardPlacement: 'below' },
        // 1: Top-Right straddling top rail corner
        { x: x2 - rw * 0.12, y: y1 + 2, betX: x2 - rw * 0.27, betY: y1 + rh * 0.24, cardPlacement: 'below' },
        // 2: Right-Upper on right rail
        { x: x2, y: y1 + rh * 0.30, betX: x2 - rw * 0.30, betY: y1 + rh * 0.34, cardPlacement: 'left' },
        // 3: Right-Lower on right rail
        { x: x2, y: y1 + rh * 0.56, betX: x2 - rw * 0.30, betY: y1 + rh * 0.62, cardPlacement: 'left' },
        // 4: Bottom-Right corner
        { x: x2 - rw * 0.12, y: y2 - rh * 0.09, betX: x2 - rw * 0.24, betY: y2 - rh * 0.24, cardPlacement: 'above' },
        // 5: Bottom-Center HERO straddling bottom rail
        { x: w * 0.5, y: y2 + 2, betX: w * 0.5, betY: y2 - rh * 0.24, cardPlacement: 'above' },
        // 6: Bottom-Left corner
        { x: x1 + rw * 0.12, y: y2 - rh * 0.09, betX: x1 + rw * 0.24, betY: y2 - rh * 0.24, cardPlacement: 'above' },
        // 7: Left-Lower on left rail
        { x: x1, y: y1 + rh * 0.56, betX: x1 + rw * 0.30, betY: y1 + rh * 0.62, cardPlacement: 'right' },
        // 8: Left-Upper on left rail
        { x: x1, y: y1 + rh * 0.30, betX: x1 + rw * 0.30, betY: y1 + rh * 0.34, cardPlacement: 'right' },
      ];
      return specs.map((s) => ({
        ...s,
        cardX: s.x + (s.cardPlacement === 'left' ? -36 : s.cardPlacement === 'right' ? 36 : 0),
        cardY: s.y + (s.cardPlacement === 'above' ? -46 : s.cardPlacement === 'below' ? 42 : 0),
      }));
    }

    // Landscape 1:1 CrommaCode Rail-Clamped Perimeter Placement!
    const specs: Array<{
      x: number; y: number; betX: number; betY: number; cardPlacement: 'above' | 'below' | 'left' | 'right';
    }> = [
      // 0: Top-Left (DeepSeek V4.1) — straddling top rail left of dealer U-notch
      { x: x1 + rw * 0.18, y: y1, betX: x1 + rw * 0.22, betY: y1 + rh * 0.28, cardPlacement: 'below' },
      // 1: Top-Right (Qwen4 Max) — straddling top rail right of dealer U-notch
      { x: x2 - rw * 0.18, y: y1, betX: x2 - rw * 0.22, betY: y1 + rh * 0.28, cardPlacement: 'below' },
      // 2: Right-Upper (Kimi K3.1 Pro) — clamped onto right rail
      { x: x2, y: y1 + rh * 0.34, betX: x2 - rw * 0.17, betY: y1 + rh * 0.38, cardPlacement: 'left' },
      // 3: Right-Lower (GLM-5.3) — clamped onto right rail
      { x: x2, y: y1 + rh * 0.67, betX: x2 - rw * 0.17, betY: y1 + rh * 0.64, cardPlacement: 'left' },
      // 4: Bottom-Right (MiniMax M4) — clamped onto bottom rail
      { x: x2 - rw * 0.22, y: y2, betX: x2 - rw * 0.23, betY: y2 - rh * 0.24, cardPlacement: 'above' },
      // 5: Bottom-Center (HERO) — clamped onto bottom rail
      { x: w * 0.5, y: y2, betX: w * 0.5 - 42, betY: y2 - rh * 0.24, cardPlacement: 'above' },
      // 6: Bottom-Left (Claude Opus 5.5) — clamped onto bottom rail
      { x: x1 + rw * 0.22, y: y2, betX: x1 + rw * 0.23, betY: y2 - rh * 0.24, cardPlacement: 'above' },
      // 7: Left-Lower (GPT-6.2 Astra) — clamped onto left rail
      { x: x1, y: y1 + rh * 0.67, betX: x1 + rw * 0.17, betY: y1 + rh * 0.64, cardPlacement: 'right' },
      // 8: Left-Upper (Gemini 4.0 Neon) — clamped onto left rail
      { x: x1, y: y1 + rh * 0.34, betX: x1 + rw * 0.17, betY: y1 + rh * 0.38, cardPlacement: 'right' },
    ];
    return specs.map((s) => ({
      ...s,
      cardX: s.x + (s.cardPlacement === 'left' ? -68 : s.cardPlacement === 'right' ? 68 : 0),
      cardY: s.y + (s.cardPlacement === 'above' ? -72 : s.cardPlacement === 'below' ? 66 : 0),
    }));
  }, [stageSize, railInset, isPortrait]);

  // Pixel Geometry for 60fps CAD Robotic Arm, Collimated Laser & 3D Chip Physics
  const geometry = useMemo<TableGeometry>(() => {
    const w = stageSize.w;
    const h = stageSize.h;
    // Lower shuffler bay starts strictly below the upper telemetry deck (~66px landscape / ~54px portrait)
    const dealerTopY = isPortrait ? 6 : 8;
    const dealerBayTop = dealerTopY + (isPortrait ? 56 : 70);
    const dealerOrigin = {
      x: w * 0.5 - (isPortrait ? 26 : 44),
      y: dealerBayTop + (isPortrait ? 30 : 46),
    };
    const dealerPark = {
      x: w * 0.5 + (isPortrait ? 56 : 92),
      y: dealerBayTop + (isPortrait ? 28 : 42),
    };
    const shoeExit = {
      x: w * 0.5,
      y: dealerBayTop + (isPortrait ? 52 : 84),
    };
    const potY = dealerBayTop + (isPortrait ? 92 : 138);
    const centerPot = { x: w * 0.5, y: potY };

    const gap = isPortrait ? 3.5 : 7;
    const step = cardSizing.boardW + gap;
    const boardY = isPortrait ? railInset.top + (h - railInset.top - railInset.bottom) * 0.42 : h * 0.505;
    const boardSlots = [0, 1, 2, 3, 4].map((i) => ({
      x: w * 0.5 + (i - 2) * step,
      y: boardY,
    }));

    const rw = Math.min(384, w - 28);
    const rh = Math.min(480, h - 180);
    const receiptBox = {
      x: (w - rw) * 0.5,
      y: Math.max(dealerBayTop + 26, Math.min(dealerBayTop + (isPortrait ? 38 : 66), h - rh - 76)),
      w: rw,
      h: rh,
    };

    return {
      width: w,
      height: h,
      isPortrait,
      dealerBayTop,
      dealerOrigin,
      dealerPark,
      shoeExit,
      centerPot,
      boardSlots,
      boardCardW: cardSizing.boardW,
      seatCenters: seatPlacements.map((s) => ({ x: s.x, y: s.y })),
      seatCardSpots: seatPlacements.map((s) => ({ x: s.cardX, y: s.cardY })),
      seatBetSpots: seatPlacements.map((s) => ({ x: s.betX, y: s.betY })),
      receiptBox,
    };
  }, [stageSize, railInset, isPortrait, cardSizing, seatPlacements]);

  const handleToggleLayout = useCallback(() => {
    mechAudio.playKeyClick(1.1);
    setLayoutOverride((prev) => {
      const currentPortrait = prev === 'auto' ? isNaturalPortrait : prev === 'portrait';
      return currentPortrait ? 'landscape' : 'portrait';
    });
  }, [isNaturalPortrait]);

  // Keyboard shortcuts (F = Fold, C/Space = Check/Call)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (snapshot.heroSeatIndex === null || presented.displayActingSeat !== snapshot.heroSeatIndex) return;
      const heroSeat = snapshot.seats[snapshot.heroSeatIndex];
      if (!heroSeat) return;
      if (e.key === 'f' || e.key === 'F') {
        onAction({ type: 'fold' });
      } else if (e.key === 'c' || e.key === 'C' || e.key === ' ') {
        e.preventDefault();
        const toCall = Math.max(0, snapshot.currentBet - heroSeat.bet);
        onAction(toCall > 0 ? { type: 'call' } : { type: 'check' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [snapshot, presented.displayActingSeat, onAction]);

  const canSitEmpty = snapshot.mode !== 'single' && snapshot.heroSeatIndex === null;
  const isSeatedOnline = snapshot.mode !== 'single' && snapshot.heroSeatIndex !== null;

  return (
    <div
      className="drafting-mat"
      style={{
        width: '100%',
        maxWidth: '100vw',
        height: '100%',
        display: 'flex',
        justifyContent: 'center',
        overflow: 'hidden',
        paddingTop: 'var(--safe-top)',
        paddingBottom: 'var(--safe-bottom)',
        paddingLeft: 'var(--safe-left)',
        paddingRight: 'var(--safe-right)',
      }}
    >
      {/* Cohesive Centered Shell (100% wide in Landscape; unified ≤440px Mobile Shell in Portrait!) */}
      <div
        style={{
          width: '100%',
          maxWidth: isPortrait ? 440 : '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          overflow: 'hidden',
          boxShadow: isPortrait && winSize.w > 480 ? '0 0 0 1px #DFD8CB, 0 20px 60px rgba(24,18,10,0.12)' : undefined,
          background: isPortrait && winSize.w > 480 ? 'rgba(255, 253, 251, 0.55)' : undefined,
        }}
      >
        {/* Top Hardware Utility Bar */}
        <header
          style={{
            height: isPortrait ? 46 : 38,
            padding: isPortrait ? '0 8px' : '0 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: isPortrait ? 5 : 8,
            flexShrink: 0,
            zIndex: 45,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, flex: '1 1 auto' }}>
            {isPortrait && (
              <button
                type="button"
                className="hw-btn"
                onClick={() => { mechAudio.playKeyClick(); onLeave(); }}
                style={{ height: 30, padding: '0 8px', fontSize: 11.5, whiteSpace: 'nowrap', flexShrink: 0 }}
                aria-label="返回大厅"
              >
                <ArrowLeft size={13} weight="bold" aria-hidden="true" />
                <span>大厅</span>
              </button>
            )}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: isPortrait ? '3px 8px' : '3px 10px',
                borderRadius: 99,
                background: 'rgba(255, 253, 251, 0.92)',
                border: '1px solid #DCD6C9',
                fontSize: isPortrait ? 11 : 12,
                fontWeight: 700,
                color: '#1A150F',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                minWidth: 0,
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{snapshot.name}</span>
              {snapshot.roomCode && (
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 10.5,
                    color: '#B88424',
                    background: '#FDF4DC',
                    padding: '0 4px',
                    borderRadius: 4,
                    border: '1px solid #E5CE95',
                    flexShrink: 0,
                  }}
                >
                  {isPortrait ? snapshot.roomCode : `房号 ${snapshot.roomCode}`}
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: isPortrait ? 4 : 5, flexShrink: 0 }}>
            {isPortrait && (
              <>
                <button
                  type="button"
                  className="hw-btn"
                  onClick={() => { mechAudio.playKeyClick(); onOpenInvite(); }}
                  style={{ height: 30, width: 30, padding: 0, flexShrink: 0 }}
                  aria-label="邀请朋友"
                  title="邀请朋友"
                >
                  <Ticket size={14} weight="bold" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="hw-btn"
                  onClick={() => { mechAudio.playKeyClick(); onOpenHistory(); }}
                  style={{ height: 30, width: 30, padding: 0, flexShrink: 0 }}
                  aria-label="牌局历史"
                  title="牌局历史"
                >
                  <ClockCounterClockwise size={14} weight="bold" aria-hidden="true" />
                </button>
              </>
            )}
            {isSeatedOnline && (
              <button
                type="button"
                className="hw-btn"
                onClick={() => { mechAudio.playKeyClick(); onStandUp(); }}
                style={{ height: 30, padding: isPortrait ? '0 7px' : '0 9px', fontSize: 11, whiteSpace: 'nowrap', flexShrink: 0 }}
              >
                <SignOut size={13} weight="bold" aria-hidden="true" />
                <span>站起</span>
              </button>
            )}
            <button
              type="button"
              className="hw-btn"
              onClick={handleToggleLayout}
              style={{ height: 30, padding: isPortrait ? '0 7px' : '0 9px', fontSize: 11, whiteSpace: 'nowrap', flexShrink: 0 }}
              title="切换竖屏单手 / 1:1横屏"
            >
              <DeviceRotate size={13} weight="bold" aria-hidden="true" />
              <span>{isPortrait ? '横屏' : '竖屏'}</span>
            </button>
            <button
              type="button"
              className="hw-btn"
              onClick={() => { mechAudio.playKeyClick(); onOpenSettings(); }}
              style={{ height: 30, width: 30, padding: 0, flexShrink: 0 }}
              aria-label="牌面与音效设置"
              title="牌面风格与音效设置"
            >
              <GearSix size={14} weight="bold" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="hw-btn"
              onClick={onToggleMute}
              style={{ height: 30, width: 30, padding: 0, flexShrink: 0 }}
              aria-label={muted ? '开启音效' : '静音'}
            >
              {muted ? <SpeakerSlash size={14} weight="bold" aria-hidden="true" /> : <SpeakerHigh size={14} weight="bold" aria-hidden="true" />}
            </button>
          </div>
        </header>

        {/* Main Playable Tabletop Stage */}
        <div
          ref={stageRef}
          style={{
            flex: 1,
            position: 'relative',
            width: '100%',
            minHeight: 0,
            animation: shaking ? 'table-allin-shake 250ms ease-out' : undefined,
          }}
        >
          {/* Precision Multi-Layer SVG U-Notched Ceramic-Brass Stadium Frame + Voronoi Porcelain Felt */}
          <TableFrameSvg
            width={stageSize.w}
            height={stageSize.h}
            isPortrait={isPortrait}
            railInset={railInset}
            notch={notch}
          />

          {/* Top-Center Mechanical Dealer Console Nestled Directly Into the SVG U-Notch */}
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: isPortrait ? 6 : 8,
              transform: 'translateX(-50%)',
              zIndex: 12,
            }}
          >
            <DealerConsole
              blinds={snapshot.blinds}
              street={snapshot.street}
              totalPot={snapshot.pot}
              deckRemaining={snapshot.deckRemaining}
              heroHandLabel={presented.visibleBoardCount >= 3 ? snapshot.heroHandLabel : null}
              heroHandIsMade={snapshot.heroHandIsMade}
              compact={isPortrait}
            />
          </div>

          {/* Center Collected Pot Chip Stack + Gold-Bordered Pot Pill (hidden when 0, exact ref_table_flop.png!) */}
          {presented.displayCenterPot > 0 && (
            <div
              style={{
                position: 'absolute',
                left: geometry.centerPot.x,
                top: geometry.centerPot.y,
                transform: 'translate(-50%, -50%)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 4,
                zIndex: 11,
                pointerEvents: 'none',
              }}
            >
              <ChipStack
                amount={presented.displayCenterPot}
                compact={isPortrait}
                showLabel={false}
                maxColumns={6}
              />
              <div
                className="tabular-nums"
                style={{
                  minWidth: isPortrait ? 38 : 48,
                  padding: isPortrait ? '1.5px 9px' : '2.5px 14px',
                  borderRadius: 8,
                  background: '#FCF8EE',
                  border: '1.5px solid #DFC487',
                  boxShadow: '0 2px 6px rgba(42, 32, 14, 0.1)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: isPortrait ? 11.5 : 13.5,
                  fontWeight: 800,
                  color: '#1A150F',
                  textAlign: 'center',
                }}
              >
                {presented.displayCenterPot.toLocaleString('en-US')}
              </div>
            </div>
          )}

          {/* Full-Scale 5-Slot Community Board (ZERO dashed placeholders! Sequential 3D flips via PresentationDirector!) */}
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: geometry.boardSlots[0]?.y ?? stageSize.h * 0.5,
              transform: 'translate(-50%, -50%)',
              width: cardSizing.boardW * 5 + (isPortrait ? 16 : 28),
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-start',
              gap: isPortrait ? 4 : 7,
              zIndex: 12,
              pointerEvents: 'none',
            }}
          >
            {snapshot.board.slice(0, presented.visibleBoardCount).map((card, slotIdx) => {
              const flipped = presented.flippedBoardIndices.has(slotIdx);
              const isCore = flipped && coreHighlightIds.has(card.id);
              const isShowdownDimmed =
                flipped &&
                presented.showShowdownPills &&
                Boolean(snapshot.activeReceipt) &&
                !snapshot.activeReceipt!.isFoldWin &&
                coreHighlightIds.size > 0 &&
                !isCore;
              return (
                <PlayingCard
                  key={card.id}
                  card={card}
                  faceDown={!flipped}
                  size={isPortrait ? 'sm' : 'xl'}
                  width={cardSizing.boardW}
                  height={cardSizing.boardH}
                  goldFrame={isCore}
                  dimmed={isShowdownDimmed}
                />
              );
            })}
          </div>

          {/* Empty Multiplayer Table Prompt */}
          {snapshot.street === 'waiting' && snapshot.board.length === 0 && !snapshot.activeReceipt && (
            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: '52%',
                transform: 'translate(-50%, -50%)',
                padding: '7px 16px',
                borderRadius: 99,
                background: 'rgba(255, 253, 251, 0.88)',
                border: '1px solid #DDD6C9',
                fontSize: isPortrait ? 12 : 13.5,
                fontWeight: 600,
                color: '#7D7568',
                zIndex: 9,
                pointerEvents: 'none',
              }}
            >
              {snapshot.seats.filter((s) => s.playerId).length < 2
                ? '至少需要 2 位玩家入座即可自动发牌'
                : '准备发牌中...'}
            </div>
          )}

          {/* Per-Seat Active Street Bet Chip Stacks (Wait until flying chips land -> zero double-pop!) */}
          {snapshot.seats.map((seat, idx) => {
            if (seat.bet <= 0 || presented.flyingBetSeats.has(idx)) return null;
            const pos = seatPlacements[idx]!;
            return (
              <div
                key={`bet-${idx}`}
                style={{
                  position: 'absolute',
                  left: pos.betX,
                  top: pos.betY,
                  transform: 'translate(-50%, -50%)',
                  zIndex: 14,
                }}
              >
                <ChipStack
                  amount={seat.bet}
                  compact={isPortrait}
                  maxColumns={seat.allIn ? 6 : 3}
                />
              </div>
            );
          })}

          {/* 9 Stepped Two-Tier Seat Pods Physically Clamped Onto the Brass Rail Centerline! */}
          {snapshot.seats.map((seat, idx) => {
            const pos = seatPlacements[idx]!;
            return (
              <div
                key={idx}
                style={{
                  position: 'absolute',
                  left: pos.x,
                  top: pos.y,
                  transform: 'translate(-50%, -50%)',
                  zIndex: snapshot.heroSeatIndex === idx ? 22 : 16,
                }}
              >
                <SeatPod
                  seat={seat}
                  isHero={snapshot.heroSeatIndex === idx}
                  isActing={presented.displayActingSeat === idx}
                  turnStartedAt={snapshot.turnStartedAt}
                  turnDurationMs={snapshot.turnDurationMs}
                  canSitHere={canSitEmpty}
                  onSitClick={onSitSeatClick}
                  compact={compact}
                  cardPlacement={pos.cardPlacement}
                  holeCardsReady={presented.holeCardsDealt}
                  heroCardsFlipped={presented.heroCardsFlipped}
                  showShowdownPill={presented.showShowdownPills}
                  heroCardW={cardSizing.heroW}
                  oppCardW={cardSizing.oppW}
                  highlightCardIds={coreHighlightIds}
                />
              </div>
            );
          })}

          {/* Live Frameless Thermal Receipt Overlay (Emerged from beneath Dealer Console Lip!) */}
          {presented.showReceipt && snapshot.activeReceipt && (
            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: geometry.receiptBox.y,
                transform: 'translateX(-50%)',
                width: geometry.receiptBox.w,
                zIndex: snapshot.receiptBurning ? 30 : 38,
              }}
            >
              <ThermalReceipt
                receipt={snapshot.activeReceipt}
                liveMode
                burnProgress={burnProgress}
                onShowCards={onShowCards}
                compact={isPortrait}
              />
            </div>
          )}

          {/* 60fps CAD Robotic Arm + Collimated Prismatic Laser + Chunky 3D Chip Physics Canvas */}
          <TableVfxCanvas
            geometry={geometry}
            events={presented.timedVfxEvents}
            onReceiptBurnProgress={setBurnProgress}
          />
        </div>

        {/* Bottom Dock: 1:1 Landscape 3-Zone Hardware Deck OR Cohesive Portrait Betting Deck */}
        <footer
          style={{
            width: '100%',
            padding: isPortrait ? '2px 8px 8px' : '4px 18px 14px',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: isPortrait ? 'center' : 'space-between',
            gap: 12,
            flexShrink: 0,
            zIndex: 40,
          }}
        >
          {/* Bottom-Left 3-Button Recessed Key-Well Module (Landscape 1:1 CrommaCode!) */}
          {!isPortrait && (
            <div
              className="hw-chassis hw-chassis-rivets"
              style={{
                padding: '7px 8px',
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
                width: 128,
                flexShrink: 0,
              }}
            >
              {(
                [
                  ['返回大厅', onLeave],
                  ['邀请朋友', onOpenInvite],
                  ['牌局历史', onOpenHistory],
                ] as const
              ).map(([label, handler]) => (
                <div key={label} className="hw-keywell" style={{ padding: 2.5, borderRadius: 9 }}>
                  <button
                    type="button"
                    className="hw-btn"
                    onClick={() => { mechAudio.playKeyClick(); handler(); }}
                    style={{
                      height: 32,
                      fontSize: 12.5,
                      fontWeight: 700,
                      width: '100%',
                      borderRadius: 7,
                      borderColor: '#4A443C',
                    }}
                  >
                    {label}
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Bottom-Center Teenage-Engineering Recessed Key-Well Betting Deck */}
          <div
            style={{
              flex: isPortrait ? '1 1 100%' : '1 1 510px',
              minWidth: 0,
              maxWidth: isPortrait ? '100%' : 520,
              display: 'flex',
              justifyContent: 'center',
            }}
          >
            <BettingDeck
              snapshot={snapshot}
              displayActingSeat={presented.displayActingSeat}
              onAction={onAction}
              compact={isPortrait}
            />
          </div>

          {/* Bottom-Right Presence & Connection Widget (Landscape) */}
          {!isPortrait && (
            <div style={{ minWidth: 128, display: 'flex', justifyContent: 'flex-end', flexShrink: 0 }}>
              <PresenceWidget
                presence={snapshot.presence}
                status={snapshot.mode === 'single' ? 'connected' : connectionStatus}
                compact={false}
              />
            </div>
          )}
        </footer>
      </div>
    </div>
  );
};
