import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LockSimple } from '@phosphor-icons/react';
import type { PlayerActionInput, TableSnapshot } from '@cromma-holdem/shared';
import { mechAudio } from '../audio/mechSynth';

interface BettingDeckProps {
  snapshot: TableSnapshot;
  displayActingSeat: number | null;
  onAction: (action: PlayerActionInput) => void;
  compact?: boolean;
}

export const BettingDeck: React.FC<BettingDeckProps> = ({
  snapshot,
  displayActingSeat,
  onAction,
  compact = false,
}) => {
  const heroSeat = snapshot.heroSeatIndex !== null ? snapshot.seats[snapshot.heroSeatIndex] : null;
  const isSeated = heroSeat !== null && heroSeat.playerId !== null;
  const isMyTurn =
    isSeated &&
    displayActingSeat === snapshot.heroSeatIndex &&
    snapshot.actingSeat === snapshot.heroSeatIndex &&
    snapshot.street !== 'waiting' &&
    snapshot.street !== 'showdown' &&
    !heroSeat.folded &&
    !heroSeat.allIn;

  const toCall = isSeated ? Math.max(0, snapshot.currentBet - heroSeat.bet) : 0;
  const maxTotal = isSeated ? heroSeat.bet + heroSeat.chips : 0;
  const bb = snapshot.blinds[1];
  const minRaiseTarget = useMemo(() => {
    if (!isSeated) return 0;
    const target = snapshot.currentBet === 0 ? bb : snapshot.currentBet + snapshot.minRaise;
    return Math.min(maxTotal, Math.max(bb, target));
  }, [isSeated, snapshot.currentBet, snapshot.minRaise, bb, maxTotal]);

  const [raiseTarget, setRaiseTarget] = useState(minRaiseTarget);
  const lastDetentRef = useRef(minRaiseTarget);
  const [turnPct, setTurnPct] = useState(100);

  useEffect(() => {
    setRaiseTarget(minRaiseTarget);
    lastDetentRef.current = minRaiseTarget;
  }, [minRaiseTarget, snapshot.handNumber, snapshot.street, snapshot.actingSeat]);

  useEffect(() => {
    if (!isMyTurn || snapshot.mode === 'single' || !snapshot.turnStartedAt) {
      setTurnPct(100);
      return;
    }
    const tick = () => {
      const elapsed = Date.now() - snapshot.turnStartedAt!;
      const rem = Math.max(0, 1 - elapsed / Math.max(1000, snapshot.turnDurationMs));
      setTurnPct(rem * 100);
    };
    tick();
    const id = window.setInterval(tick, 120);
    return () => window.clearInterval(id);
  }, [isMyTurn, snapshot.mode, snapshot.turnStartedAt, snapshot.turnDurationMs]);

  // Spectator Footer Bar
  if (!isSeated) {
    return (
      <div
        className="hw-chassis hw-chassis-rivets"
        style={{
          padding: compact ? '10px 14px' : '12px 28px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2,
          width: compact ? '100%' : 'auto',
          minWidth: compact ? 0 : 340,
        }}
      >
        <div style={{ fontSize: compact ? 13 : 15, fontWeight: 800, color: '#1A150F', letterSpacing: '0.06em' }}>
          观战中
        </div>
        <div style={{ fontSize: compact ? 11 : 12, color: '#7D7568' }}>
          点空座的「坐下」入座
        </div>
      </div>
    );
  }

  const canRaise = isMyTurn && maxTotal > snapshot.currentBet && heroSeat.chips > toCall;
  const isOpeningBet = snapshot.currentBet === 0;
  const sliderDisabled = !canRaise || maxTotal <= minRaiseTarget;

  const setPreset = (mode: 'min' | 'half' | 'pot') => {
    if (!canRaise) return;
    mechAudio.playKeyClick(1.18);
    if (mode === 'min') {
      setRaiseTarget(minRaiseTarget);
      return;
    }
    const basePot = snapshot.pot + toCall;
    const add = mode === 'half' ? Math.round(basePot * 0.5) : basePot;
    const next = Math.min(maxTotal, Math.max(minRaiseTarget, snapshot.currentBet + add));
    setRaiseTarget(next);
  };

  const handleSliderChange = (val: number) => {
    setRaiseTarget(val);
    if (Math.abs(val - lastDetentRef.current) >= Math.max(5, Math.floor((maxTotal - minRaiseTarget) / 24))) {
      lastDetentRef.current = val;
      mechAudio.playSliderDetent();
    }
  };

  const callAmount = Math.min(heroSeat.chips, toCall);
  const callDigits =
    isMyTurn && toCall > 0 ? String(callAmount).padStart(3, ' ').split('') : [' ', ' ', ' '];

  const sliderPct =
    maxTotal > minRaiseTarget
      ? ((raiseTarget - minRaiseTarget) / (maxTotal - minRaiseTarget)) * 100
      : 0;

  return (
    <div
      className="hw-chassis hw-chassis-rivets"
      style={{
        width: '100%',
        maxWidth: compact ? '100%' : 520,
        minWidth: 0,
        padding: compact ? '7px 8px 9px' : '9px 14px 11px',
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? 7 : 9,
        overflow: 'hidden',
      }}
    >
      {/* Precision LED Turn Countdown Seam Bar (Online Mode Hero Turn!) */}
      {isMyTurn && snapshot.mode !== 'single' && (
        <div
          style={{
            position: 'absolute',
            left: 10,
            right: 10,
            top: 0,
            height: 3,
            borderRadius: '0 0 3px 3px',
            background: '#E8E2D6',
            overflow: 'hidden',
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${turnPct}%`,
              background: turnPct > 45 ? '#2A9B4F' : turnPct > 22 ? '#E5A32E' : '#DC2B2B',
              transition: 'width 120ms linear, background-color 200ms ease',
            }}
          />
        </div>
      )}
      {/* TOP ROW: Amber Turn Lamp + Recessed Raise Readout + Upper-Edge Millimeter Ruler Fader + Quick Caps */}
      <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 5 : 8, minWidth: 0 }}>
        {/* Left Turn Status Lamp */}
        <div
          title={isMyTurn ? '轮到你行动' : '等待其他玩家'}
          style={{
            width: compact ? 20 : 24,
            height: 26,
            borderRadius: 5,
            background: isMyTurn ? '#FDF0CC' : '#EAE5DC',
            border: `1px solid ${isMyTurn ? '#D9A73D' : '#CFC8BA'}`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 1.5,
            flexShrink: 0,
            boxShadow: isMyTurn ? '0 0 8px rgba(245, 166, 35, 0.36)' : 'inset 0 1px 2px rgba(0,0,0,0.1)',
          }}
        >
          <span
            style={{
              width: 5.5,
              height: 5.5,
              borderRadius: '50%',
              background: isMyTurn ? '#F5A623' : '#BAB2A4',
              boxShadow: isMyTurn ? '0 0 5px #F5A623' : 'none',
            }}
          />
          {isMyTurn ? (
            <span style={{ fontSize: 8.5, fontWeight: 800, color: '#845507', lineHeight: 1 }}>你</span>
          ) : (
            <LockSimple size={8.5} weight="bold" color="#9A9285" aria-hidden="true" />
          )}
        </div>

        {/* Recessed Numeric Bet/Raise Display */}
        <div
          className="tabular-nums"
          style={{
            minWidth: compact ? 44 : 58,
            height: 26,
            padding: '0 7px',
            borderRadius: 5,
            background: '#EBE6DD',
            border: '1px solid #C8C1B2',
            boxShadow: 'inset 0 1.5px 3px rgba(32, 24, 14, 0.16)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            fontFamily: 'var(--font-mono)',
            fontWeight: 800,
            fontSize: compact ? 12 : 13.5,
            color: isMyTurn ? '#1A150F' : '#A69E90',
            flexShrink: 0,
          }}
        >
          {isMyTurn ? raiseTarget : 0}
        </div>

        {/* Precision Upper-Edge Millimeter Ruler Fader (NO thick yellow progress fill — exact Braun/OP-1 detail!) */}
        <div
          style={{
            flex: 1,
            minWidth: 68,
            position: 'relative',
            height: 26,
            display: 'flex',
            alignItems: 'center',
            padding: '0 6px',
            borderRadius: 5,
            background: 'linear-gradient(180deg, #EFEBE2 0%, #F7F4EE 100%)',
            border: '1px solid #CFC8B9',
            boxShadow: 'inset 0 1.5px 3px rgba(32, 24, 14, 0.12)',
          }}
        >
          {/* Upper-edge precision ruler scale ticks (minor + every-5th major tick) */}
          <div
            style={{
              position: 'absolute',
              left: 10,
              right: 12,
              top: 2,
              height: 7,
              backgroundImage:
                'repeating-linear-gradient(90deg, #9C9486 0px, #9C9486 1px, transparent 1px, transparent 25px), repeating-linear-gradient(90deg, #C7C0B2 0px, #C7C0B2 1px, transparent 1px, transparent 5px)',
              backgroundSize: '100% 7px, 100% 4px',
              backgroundRepeat: 'no-repeat',
              pointerEvents: 'none',
            }}
          />
          {/* Thin Recessed Dark-Stone Center Track Groove */}
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: 3,
              marginTop: 5,
              borderRadius: 99,
              background: '#8E8679',
              boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.35), 0 1px 0 rgba(255,255,255,0.8)',
            }}
          />
          {/* Crisp Crimson Max End-Cap */}
          <div
            style={{
              position: 'absolute',
              right: 3,
              top: 4,
              bottom: 4,
              width: 3.5,
              borderRadius: 1.5,
              background: isMyTurn ? '#DC2B2B' : '#D5A9A9',
              pointerEvents: 'none',
            }}
          />
          <input
            type="range"
            aria-label="加注金额滑块"
            min={minRaiseTarget}
            max={Math.max(minRaiseTarget, maxTotal)}
            step={Math.max(1, snapshot.blinds[0])}
            value={Math.min(Math.max(raiseTarget, minRaiseTarget), Math.max(minRaiseTarget, maxTotal))}
            disabled={sliderDisabled}
            onChange={(e) => handleSliderChange(Number(e.target.value))}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              margin: 0,
              opacity: 0,
              cursor: sliderDisabled ? 'not-allowed' : 'ew-resize',
            }}
          />
          {/* Brushed-Silver 3-Ribbed Tactile Fader Thumb */}
          <div
            style={{
              position: 'absolute',
              left: `calc(${sliderDisabled ? 0 : sliderPct}% * 0.84 + 5px)`,
              width: 14,
              height: 20,
              borderRadius: 3.5,
              background: 'linear-gradient(180deg, #FFFFFF 0%, #EAE4D8 55%, #D6CFC1 100%)',
              border: '1px solid #9D9587',
              boxShadow: '0 2px 5px rgba(24, 18, 10, 0.25), inset 0 1px 0 #FFFFFF',
              pointerEvents: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1.5,
            }}
          >
            <span style={{ width: 1, height: 9, background: '#9C9486' }} />
            <span style={{ width: 1, height: 9, background: '#787165' }} />
            <span style={{ width: 1, height: 9, background: '#9C9486' }} />
          </div>
        </div>

        {/* 3 Crisp Dark-Rimmed Quick Preset Keycaps */}
        <div style={{ display: 'flex', gap: 3.5, flexShrink: 0 }}>
          {(
            [
              ['min', '最小'],
              ['half', '半池'],
              ['pot', '满池'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="hw-btn"
              disabled={!canRaise}
              onClick={() => setPreset(key)}
              style={{
                height: 25,
                padding: compact ? '0 5.5px' : '0 8.5px',
                fontSize: compact ? 10 : 11,
                fontWeight: 700,
                borderRadius: 5,
                borderColor: canRaise ? '#554F46' : '#C8C1B4',
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* BOTTOM ROW: 4 Jewel-Like Physical Switches Seated Inside Deeply Recessed `.hw-keywell` Sockets! */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1.32fr 1.12fr 1fr',
          gap: compact ? 6 : 9,
          alignItems: 'stretch',
        }}
      >
        {/* 1. 弃牌 (Oxblood Crimson Keycap inside Key-Well) */}
        <div className="hw-keywell">
          <button
            type="button"
            className="hw-btn"
            disabled={!isMyTurn}
            onClick={() => { mechAudio.playKeyClick(0.85); onAction({ type: 'fold' }); }}
            style={{
              width: '100%',
              height: compact ? 44 : 40,
              borderRadius: 8,
              background: isMyTurn
                ? 'linear-gradient(180deg, #AC3A36 0%, #852421 100%)'
                : 'linear-gradient(180deg, #D9C6C2 0%, #CBB7B2 100%)',
              borderColor: isMyTurn ? '#5B1513' : '#BFA9A4',
              color: isMyTurn ? '#FFFFFF' : '#947F7B',
              fontSize: compact ? 13 : 14,
              fontWeight: 800,
              letterSpacing: '0.06em',
              boxShadow: isMyTurn
                ? '0 1px 0 rgba(255,255,255,0.22) inset, 0 2px 0 #4B100E, 0 3px 6px rgba(91,21,19,0.32)'
                : 'none',
            }}
          >
            弃牌
          </button>
        </div>

        {/* 2. 过牌 / 跟注 + Sleek Thin Recessed Horizontal Odometer Slit inside Key-Well */}
        <div className="hw-keywell">
          <button
            type="button"
            className="hw-btn"
            disabled={!isMyTurn}
            onClick={() => {
              mechAudio.playKeyClick(1.05);
              onAction(toCall > 0 ? { type: 'call' } : { type: 'check' });
            }}
            style={{
              width: '100%',
              height: compact ? 44 : 40,
              borderRadius: 8,
              flexDirection: 'column',
              gap: 2,
              padding: '2px 6px',
              background: isMyTurn
                ? 'linear-gradient(180deg, #F8D684 0%, #E1AF46 100%)'
                : 'linear-gradient(180deg, #EFE8D6 0%, #E4DCC8 100%)',
              borderColor: isMyTurn ? '#76571B' : '#CCC3AF',
              color: isMyTurn ? '#1A150F' : '#9A9180',
              boxShadow: isMyTurn
                ? '0 1px 0 rgba(255,255,255,0.65) inset, 0 2px 0 #6B4D15, 0 3px 6px rgba(130,96,24,0.28)'
                : 'none',
            }}
          >
            <span style={{ fontSize: toCall > 0 ? (compact ? 12 : 12.5) : (compact ? 13 : 14), fontWeight: 800, lineHeight: 1 }}>
              {toCall > 0 ? '跟注' : '过牌'}
            </span>
            {/* Sleek thin horizontal white odometer slit (shown only when calling chips!) */}
            {toCall > 0 && (
              <div
                className="tabular-nums"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 2,
                  padding: '0.5px 5px',
                  height: 13,
                  borderRadius: 3,
                  background: isMyTurn ? '#FFFDF8' : '#E7E2D6',
                  border: `1px solid ${isMyTurn ? '#9C7830' : '#C8C0AF'}`,
                  boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.16)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 9.5,
                  fontWeight: 800,
                  color: '#1A150F',
                  letterSpacing: '0.12em',
                }}
              >
                {callDigits.map((d, i) => (
                  <span key={i} style={{ minWidth: 7, textAlign: 'center' }}>
                    {d}
                  </span>
                ))}
              </div>
            )}
          </button>
        </div>

        {/* 3. 下注 / 加注 (Glossy Obsidian Keycap inside Key-Well) */}
        <div className="hw-keywell">
          <button
            type="button"
            className="hw-btn"
            disabled={!canRaise}
            onClick={() => {
              mechAudio.playKeyClick(1.12);
              if (raiseTarget >= maxTotal) onAction({ type: 'allin' });
              else if (isOpeningBet) onAction({ type: 'bet', amount: raiseTarget });
              else onAction({ type: 'raise', amount: raiseTarget });
            }}
            style={{
              width: '100%',
              height: compact ? 44 : 40,
              borderRadius: 8,
              background: canRaise
                ? 'linear-gradient(180deg, #353029 0%, #1B1712 100%)'
                : 'linear-gradient(180deg, #BDB8B0 0%, #ACA69D 100%)',
              borderColor: canRaise ? '#0C0A08' : '#9B958C',
              color: canRaise ? '#FFFFFF' : '#736E66',
              fontSize: compact ? 13 : 14,
              fontWeight: 800,
              letterSpacing: '0.06em',
              boxShadow: canRaise
                ? '0 1px 0 rgba(255,255,255,0.18) inset, 0 2px 0 #080705, 0 3px 6px rgba(0,0,0,0.28)'
                : 'none',
            }}
          >
            {isOpeningBet ? '下注' : '加注'}
          </button>
        </div>

        {/* 4. 全下 (Full 44px Touch Target Obsidian Keycap with Integrated Bottom Hazard Strip!) */}
        <div className="hw-keywell">
          <button
            type="button"
            className="hw-btn"
            disabled={!isMyTurn || heroSeat.chips <= 0}
            onClick={() => { mechAudio.playKeyClick(0.92); onAction({ type: 'allin' }); }}
            style={{
              width: '100%',
              height: compact ? 44 : 40,
              padding: 0,
              borderRadius: 8,
              overflow: 'hidden',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 0,
              background: isMyTurn
                ? 'linear-gradient(180deg, #353029 0%, #1B1712 100%)'
                : 'linear-gradient(180deg, #BDB8B0 0%, #ACA69D 100%)',
              borderColor: isMyTurn ? '#0C0A08' : '#9B958C',
              color: isMyTurn ? '#FFFFFF' : '#736E66',
              fontSize: compact ? 13 : 14,
              fontWeight: 800,
              letterSpacing: '0.06em',
              boxShadow: isMyTurn
                ? '0 1px 0 rgba(255,255,255,0.18) inset, 0 2px 0 #080705, 0 3px 6px rgba(0,0,0,0.28)'
                : 'none',
            }}
          >
            <span style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              全下
            </span>
            <span
              className="hazard-stripes"
              aria-hidden="true"
              style={{
                width: '100%',
                height: 5,
                display: 'block',
                opacity: isMyTurn ? 0.96 : 0.35,
              }}
            />
          </button>
        </div>
      </div>
    </div>
  );
};
