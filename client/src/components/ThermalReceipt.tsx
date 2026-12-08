import React, { useMemo } from 'react';
import { Eye } from '@phosphor-icons/react';
import type { HandReceipt } from '@cromma-holdem/shared';
import { receiptWaveOffset } from '../vfx/TableVfxCanvas';
import { AiModelLogo } from './AiLogos';
import { PlayingCard } from './PlayingCard';

interface ThermalReceiptProps {
  receipt: HandReceipt;
  liveMode?: boolean;
  burnProgress?: number; // 0..1 synchronized with organic molten laser incineration!
  onShowCards?: () => void;
  compact?: boolean;
}

function generateBarcodeBars(seed: string): Array<{ x: number; w: number }> {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 2;
  let state = Math.abs(hash) || 1337;
  while (cursor < 276) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const w = (state % 3) + 1;
    const gap = ((state >>> 4) % 3) + 1.5;
    if (cursor + w <= 278) bars.push({ x: cursor, w });
    cursor += w + gap;
  }
  return bars;
}

/** Builds a smooth 28-point organic undulating SVG wave path matching TableVfxCanvas laser burn! */
function buildOrganicBurnWave(prog: number): { clipPolygon: string; svgWavePath: string; svgHeatArea: string } {
  const pts: Array<[number, number]> = [];
  const samples = 24;
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    // Scale wave offset (in px over ~480px receipt height -> % of height)
    const wavePct = (receiptWaveOffset(u, prog) / 480) * 100;
    const yPct = Math.max(0, Math.min(100, prog * 100 + wavePct));
    pts.push([u * 100, yPct]);
  }

  const clipPts = pts.map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join(', ');
  const clipPolygon = `polygon(${clipPts}, 100% 100%, 0% 100%)`;

  const svgWavePath = pts
    .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`)
    .join(' ');
  const lowerPts = [...pts]
    .reverse()
    .map(([x, y]) => `L ${x.toFixed(2)} ${Math.min(100, y + 7.5).toFixed(2)}`)
    .join(' ');
  const svgHeatArea = `${svgWavePath} ${lowerPts} Z`;

  return { clipPolygon, svgWavePath, svgHeatArea };
}

export const ThermalReceipt: React.FC<ThermalReceiptProps> = ({
  receipt,
  liveMode = false,
  burnProgress = 0,
  onShowCards,
  compact = false,
}) => {
  const bars = useMemo(() => generateBarcodeBars(receipt.id), [receipt.id]);
  const coreBoardSet = useMemo(() => new Set(receipt.coreBoardCardIds), [receipt.coreBoardCardIds]);
  const isBurning = burnProgress > 0.005;
  const burnGeom = useMemo(
    () => (isBurning ? buildOrganicBurnWave(burnProgress) : null),
    [isBurning, burnProgress],
  );

  return (
    <div
      style={{
        position: 'relative',
        width: compact ? '100%' : 384,
        maxWidth: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
      }}
    >
      {/* Clean Frameless Matte White Thermal Receipt Slip (1:1 ref_showdown_receipt.png) */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          background: '#FFFFFF',
          border: '1px solid #E2DCD0',
          borderRadius: 10,
          boxShadow: liveMode
            ? '0 20px 44px rgba(24, 18, 10, 0.22), 0 4px 12px rgba(24, 18, 10, 0.1)'
            : '0 6px 22px rgba(24, 18, 10, 0.08)',
          padding: compact ? '12px 13px 12px' : '15px 18px 15px',
          display: 'flex',
          flexDirection: 'column',
          gap: compact ? 9 : 11,
          animation:
            liveMode && !isBurning
              ? 'receipt-extrude 420ms cubic-bezier(0.16, 1, 0.3, 1) forwards'
              : undefined,
          overflow: 'hidden',
          clipPath: burnGeom?.clipPolygon,
        }}
      >
        {/* True Organic Molten-Paper Burn Contour SVG Overlay (White-hot curling lip + Deep soaking caramel heat halo!) */}
        {burnGeom && burnProgress < 0.99 && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
              zIndex: 25,
            }}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="molten-soak" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FF5900" stopOpacity="0.88" />
                <stop offset="45%" stopColor="#FFA726" stopOpacity="0.52" />
                <stop offset="100%" stopColor="#FFD27A" stopOpacity="0" />
              </linearGradient>
              <filter id="flame-blur">
                <feGaussianBlur stdDeviation="0.9" />
              </filter>
            </defs>
            {/* Deep caramelized soaking orange-amber heat gradient below the burn wave */}
            <path d={burnGeom.svgHeatArea} fill="url(#molten-soak)" filter="url(#flame-blur)" />
            {/* Fiery orange-red burn seam */}
            <path
              d={burnGeom.svgWavePath}
              fill="none"
              stroke="#FF4D00"
              strokeWidth="1.8"
              filter="url(#flame-blur)"
            />
            {/* Incandescent white-yellow curling molten paper lip */}
            <path
              d={burnGeom.svgWavePath}
              fill="none"
              stroke="#FFF8D2"
              strokeWidth="0.9"
            />
          </svg>
        )}

        {/* 1. Receipt Header: `#002  5/10` | muted `POT` + bold gold `149` */}
        <div
          className="tabular-nums"
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            paddingBottom: 8,
            borderBottom: '1px dashed #DFD8CB',
            fontFamily: 'var(--font-mono)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <span style={{ fontSize: 13.5, fontWeight: 800, color: '#1A150F' }}>
              #{String(receipt.handNumber).padStart(3, '0')}
            </span>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: '#8E867A' }}>
              {receipt.blinds[0]}/{receipt.blinds[1]}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
            <span style={{ fontSize: 10.5, fontWeight: 700, color: '#9E9689', letterSpacing: '0.06em' }}>
              POT
            </span>
            <span style={{ fontSize: 15, fontWeight: 800, color: '#C9952C' }}>
              {receipt.pot.toLocaleString('en-US')}
            </span>
          </div>
        </div>

        {/* 2. Crisp 42×58px Board Mini-Cards (Core made-hand gold-framed, non-core cleanly dimmed ~32%!) */}
        {receipt.board.length > 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: compact ? 5 : 8,
              padding: '3px 0',
            }}
          >
            {receipt.board.map((card) => {
              const isCore = receipt.isFoldWin || coreBoardSet.has(card.id);
              return (
                <PlayingCard
                  key={card.id}
                  card={card}
                  size={compact ? 'mini' : 'receipt'}
                  goldFrame={!receipt.isFoldWin && isCore}
                  dimmed={!receipt.isFoldWin && !isCore}
                />
              );
            })}
          </div>
        )}

        {/* 3. Refined Flat Warm-Ivory Winner Card(s) (`#FAF8F3`, exact ref_showdown_receipt.png!) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {receipt.winners.map((w) => (
            <div
              key={w.playerId}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '9px 11px',
                borderRadius: 9,
                background: '#FAF8F3',
                border: '1px solid #ECE6DA',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    background: w.aiModel ? '#FFFFFF' : w.avatarColor,
                    border: w.aiModel ? '1px solid #DFD8CB' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    color: '#FFFFFF',
                    fontWeight: 800,
                    fontSize: 14,
                  }}
                >
                  {w.aiModel ? <AiModelLogo model={w.aiModel} size={24} /> : w.avatarInitial}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 800,
                        color: '#1A150F',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        maxWidth: 120,
                      }}
                    >
                      {w.name}
                    </span>
                    {w.isSplit && (
                      <span
                        style={{
                          fontSize: 9.5,
                          fontWeight: 700,
                          padding: '1px 5px',
                          borderRadius: 4,
                          background: '#E7E1D6',
                          color: '#6B6459',
                        }}
                      >
                        平分
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 3 }}>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '1px 6px',
                        borderRadius: 4,
                        background: '#F5C95D',
                        color: '#4B3103',
                      }}
                    >
                      {w.badgeLabel}
                    </span>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 10.5,
                        fontWeight: 700,
                        color: '#8E867A',
                      }}
                    >
                      {w.positionLabel}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Bold Gold Amount + Two Crisp Gold-Framed Hole Cards */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                <span
                  className="tabular-nums"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 15,
                    fontWeight: 800,
                    color: '#C9952C',
                  }}
                >
                  +{w.amountWon.toLocaleString('en-US')}
                </span>
                {w.holeCards && w.holeCards.length === 2 && (
                  <div style={{ display: 'flex', gap: 3 }}>
                    {w.holeCards.map((c) => (
                      <PlayingCard key={c.id} card={c} size="mini" goldFrame />
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* 4. Clean 9-Player Hand Ledger (Crisp 18×18 Initial Tiles + Subtle Empty Diamond Card Outlines!) */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4.5,
            paddingTop: 7,
            borderTop: '1px dashed #DFD8CB',
            maxHeight: liveMode ? (compact ? 168 : 225) : 'none',
            overflowY: liveMode ? 'auto' : 'visible',
          }}
        >
          {receipt.ledger.map((row) => (
            <div
              key={row.playerId}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
                padding: '1.5px 2px',
                opacity: row.isFolded ? 0.62 : 1,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 }}>
                <span
                  style={{
                    width: 19,
                    height: 19,
                    borderRadius: 5,
                    background: row.aiModel ? '#FFFFFF' : row.avatarColor,
                    border: row.aiModel ? '1px solid #E2DBD0' : 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    color: '#FFFFFF',
                    fontSize: 10,
                    fontWeight: 800,
                  }}
                >
                  {row.aiModel ? <AiModelLogo model={row.aiModel} size={14} /> : row.avatarInitial}
                </span>
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: row.isWinner ? 800 : 600,
                    color: '#1A150F',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {row.name}
                </span>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 10,
                    fontWeight: 700,
                    color: '#9A9286',
                    flexShrink: 0,
                  }}
                >
                  {row.positionLabel}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0 }}>
                <span
                  className="tabular-nums"
                  style={{
                    fontFamily: row.isWinner ? 'var(--font-mono)' : 'var(--font-sans)',
                    fontSize: 11,
                    fontWeight: row.isWinner || !row.isFolded ? 800 : 500,
                    color: row.isWinner ? '#C9952C' : row.isFolded ? '#8E867A' : '#2A2620',
                  }}
                >
                  {row.statusLabel}
                </span>
                <div style={{ display: 'flex', gap: 2.5 }}>
                  {row.holeCards && row.holeCards.length === 2 ? (
                    row.holeCards.map((c) => (
                      <div key={c.id} style={{ transform: 'scale(0.84)', transformOrigin: 'center', margin: '-4px -2px' }}>
                        <PlayingCard card={c} size="mini" goldFrame={row.isWinner} />
                      </div>
                    ))
                  ) : (
                    <>
                      {[0, 1].map((slot) => (
                        <span
                          key={slot}
                          style={{
                            width: 16,
                            height: 22,
                            borderRadius: 3,
                            background: '#FAF8F4',
                            border: '1px solid #DFD8CC',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 7,
                            color: '#D5CEC0',
                          }}
                        >
                          ♦
                        </span>
                      ))}
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* 5. Crisp Full-Width Thermal Barcode */}
        <div
          style={{
            paddingTop: 7,
            borderTop: '1px dashed #DFD8CB',
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <svg viewBox="0 0 280 26" style={{ width: '100%', height: 24 }} aria-hidden="true">
            {bars.map((b, i) => (
              <rect key={i} x={b.x} y={0} width={b.w} height={26} fill="#1A150F" opacity="0.9" />
            ))}
          </svg>
        </div>

        {/* 6. Fold-Win `👁 亮牌` Full-Width Jet-Black Button */}
        {liveMode && receipt.canShowCards && onShowCards && (
          <button
            type="button"
            className="hw-btn"
            onClick={onShowCards}
            style={{
              width: '100%',
              minHeight: 38,
              borderRadius: 8,
              background: '#1A150F',
              borderColor: '#0C0A08',
              color: '#FFFFFF',
              fontSize: 13,
              fontWeight: 700,
              boxShadow: '0 2px 6px rgba(0,0,0,0.22)',
            }}
          >
            <Eye size={16} weight="bold" aria-hidden="true" />
            <span>亮牌</span>
          </button>
        )}
      </div>
    </div>
  );
};
