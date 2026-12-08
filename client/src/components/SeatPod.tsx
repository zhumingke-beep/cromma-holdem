import React, { useEffect, useState } from 'react';
import { Robot } from '@phosphor-icons/react';
import type { AiModelId, SeatActionKind, SeatState } from '@cromma-holdem/shared';
import { AiModelLogo } from './AiLogos';
import { Odometer } from './Odometer';
import { PlayingCard } from './PlayingCard';

interface SeatPodProps {
  seat: SeatState;
  isHero: boolean;
  isActing: boolean;
  turnStartedAt: number | null;
  turnDurationMs: number;
  canSitHere: boolean;
  onSitClick?: (seatIndex: number) => void;
  compact?: boolean;
  cardPlacement: 'above' | 'below' | 'left' | 'right';
  /** Controlled by PresentationDirector so cards appear smoothly when delivered */
  holeCardsReady: boolean;
  heroCardsFlipped?: boolean;
  showShowdownPill: boolean;
  heroCardW?: number;
  oppCardW?: number;
  highlightCardIds?: Set<string>;
}

const COMPACT_AI_SHORT_NAMES: Record<AiModelId, string> = {
  deepseek: 'DeepSeek',
  qwen: 'Qwen4',
  kimi: 'Kimi K3.1',
  glm: 'GLM-5.3',
  minimax: 'MiniMax M4',
  claude: 'Claude 5.5',
  gpt: 'GPT-6.2',
  gemini: 'Gemini 4.0',
};

function getActionPillStyle(kind: SeatActionKind): React.CSSProperties {
  switch (kind) {
    case 'blind_sb':
    case 'blind_bb':
      return {
        background: '#26221D',
        color: '#FFFDFB',
        border: '1px solid #12100D',
      };
    case 'call':
      return {
        background: 'linear-gradient(180deg, #4B9EF6 0%, #3B8CE6 100%)',
        color: '#FFFFFF',
        border: '1px solid #3AC3F5',
        boxShadow: '0 3px 10px rgba(59, 140, 230, 0.38)',
      };
    case 'bet':
    case 'raise':
      return {
        background: 'linear-gradient(180deg, #FBC84B 0%, #F8BA32 100%)',
        color: '#1A150F',
        border: '1px solid #D99A18',
        boxShadow: '0 3px 10px rgba(248, 186, 50, 0.38)',
      };
    case 'fold':
      return {
        background: 'linear-gradient(180deg, #E6DFD3 0%, #DED6C9 100%)',
        color: '#2A2620',
        border: '1px solid #A8A196',
        boxShadow: '0 2px 0 #908B83, 0 3px 6px rgba(0,0,0,0.14)',
      };
    case 'check':
      return {
        background: '#1A150F',
        color: '#FFFFFF',
        border: '1px solid #0E0B08',
      };
    case 'allin':
      return {
        background: 'linear-gradient(180deg, #FA3637 0%, #EE2627 100%)',
        color: '#FFFFFF',
        border: '1px solid #B81617',
        boxShadow: '0 4px 12px rgba(238, 38, 39, 0.45)',
      };
  }
}

export const SeatPod: React.FC<SeatPodProps> = ({
  seat,
  isHero,
  isActing,
  turnStartedAt,
  turnDurationMs,
  canSitHere,
  onSitClick,
  compact = false,
  cardPlacement,
  holeCardsReady,
  heroCardsFlipped = true,
  showShowdownPill,
  heroCardW,
  oppCardW,
  highlightCardIds,
}) => {
  const [urgent, setUrgent] = useState(false);

  useEffect(() => {
    if (!isActing || !turnStartedAt) {
      setUrgent(false);
      return;
    }
    const check = () => {
      const elapsed = Date.now() - turnStartedAt;
      setUrgent(elapsed >= turnDurationMs * 0.55);
    };
    check();
    const id = window.setInterval(check, 250);
    return () => window.clearInterval(id);
  }, [isActing, turnStartedAt, turnDurationMs]);

  const occupied = seat.playerId !== null;
  // Stepped Two-Tier Inverted-T Cartridge Dimensions (1:1 CrommaCode silhouette!)
  const baseW = compact ? 82 : 134;
  const topBoxSz = compact ? 44 : 70;
  const avatarInnerSz = compact ? 36 : 58;
  const showActionPill = seat.lastAction && Date.now() - seat.lastAction.ts < 2500;

  // Molded Ceramic Rail-Clamp Bracket Ears protruding left & right of the pod onto the brass rail
  const RailClamps = () => (
    <>
      <div
        style={{
          position: 'absolute',
          left: -5,
          bottom: compact ? 14 : 20,
          width: 6,
          height: compact ? 14 : 20,
          borderRadius: '3px 0 0 3px',
          background: 'linear-gradient(180deg, #FFFFFF 0%, #D9D2C5 100%)',
          border: '1px solid #BFB7A9',
          borderRight: 'none',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: -5,
          bottom: compact ? 14 : 20,
          width: 6,
          height: compact ? 14 : 20,
          borderRadius: '0 3px 3px 0',
          background: 'linear-gradient(180deg, #FFFFFF 0%, #D9D2C5 100%)',
          border: '1px solid #BFB7A9',
          borderLeft: 'none',
          pointerEvents: 'none',
        }}
      />
    </>
  );

  // Empty Seat Pod (Online Multiplayer: blank white socket + golden amber `坐下` switch)
  if (!occupied) {
    return (
      <div
        style={{
          position: 'relative',
          width: baseW,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        <RailClamps />
        <div
          className="hw-chassis"
          style={{
            width: topBoxSz,
            height: topBoxSz,
            borderRadius: compact ? '10px 10px 3px 3px' : '13px 13px 4px 4px',
            padding: 5,
            marginBottom: -4,
            zIndex: 2,
          }}
        >
          <div
            style={{
              width: '100%',
              height: '100%',
              borderRadius: compact ? 7 : 9,
              background: '#F2EEE6',
              border: '1px solid #DDD6C8',
              boxShadow: 'inset 0 2px 5px rgba(34, 28, 18, 0.09)',
            }}
          />
        </div>
        <div
          className="hw-chassis"
          style={{
            width: '100%',
            padding: compact ? '6px 5px 5px' : '8px 7px 7px',
            borderRadius: compact ? 9 : 11,
            zIndex: 3,
          }}
        >
          {canSitHere ? (
            <button
              type="button"
              className="hw-btn"
              onClick={() => onSitClick?.(seat.seatIndex)}
              style={{
                width: '100%',
                minHeight: compact ? 28 : 32,
                fontSize: compact ? 11.5 : 13,
                fontWeight: 800,
                background: 'linear-gradient(180deg, #FCE09B 0%, #F3C15A 100%)',
                borderColor: '#B88929',
                color: '#1A150F',
                boxShadow: '0 1px 0 rgba(255,255,255,0.75) inset, 0 2px 0 #9B711C',
              }}
            >
              坐下
            </button>
          ) : (
            <div
              style={{
                width: '100%',
                height: compact ? 22 : 24,
                borderRadius: 6,
                background: '#EFEBE2',
                border: '1px solid #DDD6C9',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 10,
                color: '#A59E92',
                fontFamily: 'var(--font-mono)',
              }}
            >
              空座
            </div>
          )}
        </div>
      </div>
    );
  }

  const displayName =
    compact && seat.aiModel ? COMPACT_AI_SHORT_NAMES[seat.aiModel] : seat.name;

  const showCards = holeCardsReady && seat.cardCount > 0 && !seat.folded;
  const hasFaceUp =
    Boolean(seat.holeCards && seat.holeCards.length === 2) &&
    (!isHero || heroCardsFlipped);

  const heroW = heroCardW ?? (compact ? 70 : 102);
  const heroH = Math.round(heroW * 1.42);
  const oppW = oppCardW ?? (compact ? 42 : 74);
  const oppH = Math.round(oppW * 1.42);

  // Exact CrommaCode Layering:
  // - Hero cards fan proudly ABOVE the Hero pod
  // - Opponent cards tuck physically BEHIND the pod's inner edge (`zIndex: 1` < pod `zIndex: 3`) so ~65% peeks onto the felt!
  const cardAnchorStyle: React.CSSProperties = isHero
    ? {
        position: 'absolute',
        bottom: 'calc(100% + 6px)',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 6,
      }
    : cardPlacement === 'above'
      ? {
          position: 'absolute',
          bottom: 'calc(100% - 14px)',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 1,
        }
      : cardPlacement === 'below'
        ? {
            position: 'absolute',
            top: 'calc(100% - 16px)',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1,
          }
        : cardPlacement === 'right'
          ? {
              position: 'absolute',
              left: 'calc(100% - 18px)',
              top: '44%',
              transform: 'translateY(-50%)',
              zIndex: 1,
            }
          : {
              position: 'absolute',
              right: 'calc(100% - 18px)',
              top: '44%',
              transform: 'translateY(-50%)',
              zIndex: 1,
            };

  const ledColor = seat.allIn
    ? '#DC2B2B'
    : seat.inHand && !seat.folded
      ? '#2A9B4F'
      : null;

  return (
    <div
      style={{
        position: 'relative',
        width: baseW,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
      }}
    >
      {/* Live Coding-Agent Pill in Online Mode */}
      {!seat.aiModel && seat.agentBadge && !(isHero && showCards) && (
        <div
          style={{
            position: 'absolute',
            bottom: 'calc(100% + 4px)',
            left: '50%',
            transform: 'translateX(-50%)',
            whiteSpace: 'nowrap',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 3,
            padding: '1.5px 7px',
            borderRadius: 99,
            background: 'rgba(255, 253, 251, 0.95)',
            border: '1px solid #DCD6C9',
            boxShadow: '0 2px 6px rgba(26, 21, 15, 0.08)',
            fontSize: 9.5,
            fontWeight: 600,
            color: '#4F483E',
            zIndex: 8,
            pointerEvents: 'none',
          }}
        >
          <Robot size={10} weight="duotone" color="#7D7468" aria-hidden="true" />
          <span>{seat.agentBadge}</span>
        </div>
      )}

      {/* Hole Cards (Hero fanned large above; Opponents tucked realistically behind pod inner edge!) */}
      {showCards && (
        <div
          style={{
            ...cardAnchorStyle,
            display: 'flex',
            alignItems: 'center',
            gap: isHero ? (compact ? 6 : 9) : 0,
            pointerEvents: isHero ? 'auto' : 'none',
            animation: 'card-deal-in 260ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          {[0, 1].map((idx) => {
            const cObj = hasFaceUp ? seat.holeCards![idx] : null;
            const isHighlighted = Boolean(cObj && highlightCardIds?.has(cObj.id));
            return (
              <div
                key={idx}
                style={{
                  marginLeft: !isHero && idx === 1 ? -Math.round(oppW * 0.44) : 0,
                }}
              >
                <PlayingCard
                  card={cObj}
                  faceDown={!hasFaceUp}
                  size={isHero ? (compact ? 'md' : 'xl') : compact ? 'sm' : 'lg'}
                  width={isHero ? heroW : oppW}
                  height={isHero ? heroH : oppH}
                  goldFrame={isHighlighted}
                  interactive={isHero && hasFaceUp}
                  tiltDeg={isHero ? (idx === 0 ? -2.6 : 2.6) : 0}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Showdown Hand Rank Pill (Jet-black capsule + bright gold text!) */}
      {showShowdownPill && seat.showdownRankLabel && (
        <div
          style={{
            position: 'absolute',
            top: isHero ? -28 : -14,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: compact ? '2.5px 9px' : '3.5px 12px',
            borderRadius: 99,
            background: '#1A150F',
            color: '#FACD75',
            border: '1px solid #4A4030',
            boxShadow: '0 6px 16px rgba(0, 0, 0, 0.34)',
            fontSize: compact ? 11 : 13,
            fontWeight: 800,
            letterSpacing: '0.05em',
            whiteSpace: 'nowrap',
            zIndex: 18,
            pointerEvents: 'none',
          }}
        >
          {seat.showdownRankLabel}
        </div>
      )}

      {/* Transient Action Pill */}
      {showActionPill && seat.lastAction && !showShowdownPill && (
        <div
          key={`${seat.lastAction.ts}-${seat.lastAction.text}`}
          style={{
            position: 'absolute',
            top: isHero ? -22 : -14,
            left: '50%',
            padding: compact ? '2px 8px' : '3.5px 11px',
            borderRadius: 99,
            fontSize: compact ? 10 : 12,
            fontWeight: 800,
            whiteSpace: 'nowrap',
            zIndex: 17,
            pointerEvents: 'none',
            animation: 'pill-pop 2.4s cubic-bezier(0.16, 1, 0.3, 1) forwards',
            ...getActionPillStyle(seat.lastAction.kind),
          }}
        >
          {seat.lastAction.text}
        </div>
      )}

      {/* Rail Clamp Ears */}
      <RailClamps />

      {/* TIER 1: Narrower Sculpted Square Avatar Bezel Housing */}
      <div
        className="hw-chassis"
        style={{
          position: 'relative',
          width: topBoxSz,
          height: topBoxSz,
          borderRadius: compact ? '11px 11px 3px 3px' : '14px 14px 4px 4px',
          padding: compact ? 4 : 6,
          marginBottom: -4,
          zIndex: 3,
          borderColor: seat.allIn ? '#DC2B2B' : '#D5CEC0',
          boxShadow: isActing
            ? `0 0 0 1.5px ${urgent ? '#DC2B2B' : '#2A9B4F'}, 0 6px 18px ${urgent ? 'rgba(220,43,43,0.3)' : 'rgba(42,155,79,0.28)'}`
            : undefined,
        }}
      >
        {/* Clockwise Orbiting Turn-Timer Comet Ring */}
        {isActing && (
          <div
            style={{
              position: 'absolute',
              inset: -3.5,
              borderRadius: compact ? 13 : 16,
              overflow: 'hidden',
              padding: 2.5,
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                position: 'absolute',
                inset: '-50%',
                background: urgent
                  ? 'conic-gradient(from 0deg, rgba(220,43,43,0.2) 0deg, rgba(220,43,43,0.3) 210deg, #FF7070 315deg, #DC2B2B 360deg)'
                  : 'conic-gradient(from 0deg, rgba(42,155,79,0.2) 0deg, rgba(42,155,79,0.3) 210deg, #6CE894 315deg, #2A9B4F 360deg)',
                animation: `orbit-spin ${urgent ? '1.1s' : '1.75s'} linear infinite`,
              }}
            />
            <div
              style={{
                position: 'relative',
                width: '100%',
                height: '100%',
                borderRadius: compact ? 10 : 13,
                background: urgent ? 'rgba(220, 43, 43, 0.14)' : 'rgba(42, 155, 79, 0.12)',
              }}
            />
          </div>
        )}

        {/* Inner Recessed Avatar Well */}
        <div
          style={{
            position: 'relative',
            width: avatarInnerSz,
            height: avatarInnerSz,
            borderRadius: compact ? 7 : 10,
            background: seat.aiModel ? '#FFFFFF' : seat.avatarColor,
            border: `1px solid ${seat.allIn ? '#DC2B2B' : '#DDD6C9'}`,
            boxShadow: seat.aiModel
              ? 'inset 0 2px 4px rgba(32, 24, 14, 0.08)'
              : 'inset 0 2px 6px rgba(0, 0, 0, 0.18)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            zIndex: 2,
          }}
        >
          {seat.aiModel ? (
            <AiModelLogo model={seat.aiModel} size={compact ? 25 : 40} />
          ) : (
            <span style={{ color: '#FFFFFF', fontWeight: 800, fontSize: compact ? 16 : 24 }}>
              {seat.avatarInitial}
            </span>
          )}
        </div>

        {/* Glowing Corner In-Hand Dome LED */}
        {ledColor && (
          <span
            style={{
              position: 'absolute',
              right: 2,
              bottom: 3,
              width: compact ? 8 : 10.5,
              height: compact ? 8 : 10.5,
              borderRadius: '50%',
              background:
                ledColor === '#DC2B2B'
                  ? 'radial-gradient(circle at 35% 35%, #FF8A8A 0%, #DC2B2B 70%)'
                  : 'radial-gradient(circle at 35% 35%, #7CF0A0 0%, #2A9B4F 70%)',
              border: '1.5px solid #FFFDFB',
              boxShadow: `0 0 6px ${ledColor === '#DC2B2B' ? 'rgba(220,43,43,0.8)' : 'rgba(42,155,79,0.8)'}`,
              zIndex: 5,
            }}
          />
        )}
      </div>

      {/* TIER 2: Wider Stepped Nameplate + Continuous Recessed Drum Odometer Tray */}
      <div
        className="hw-chassis"
        style={{
          position: 'relative',
          width: '100%',
          padding: compact ? '5px 4px 4px' : '6px 6px 6px',
          borderRadius: compact ? 9 : 11,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: compact ? 2.5 : 3.5,
          zIndex: 4,
          borderColor: seat.allIn ? '#DC2B2B' : '#D5CEC0',
        }}
      >
        {/* Sleek Metallic Dealer Button `D` tucked cleanly on the stepped right shoulder! */}
        {seat.isDealer && (
          <span
            title="庄家按钮 (Dealer)"
            style={{
              position: 'absolute',
              right: 4,
              top: -10,
              width: compact ? 15 : 18,
              height: compact ? 15 : 18,
              borderRadius: '50%',
              background: 'linear-gradient(180deg, #FFFFFF 0%, #DED7C9 100%)',
              border: '1px solid #968D7E',
              boxShadow: '0 2px 4px rgba(0,0,0,0.22)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: 'var(--font-mono)',
              fontSize: compact ? 8.5 : 10,
              fontWeight: 800,
              color: '#1A150F',
              zIndex: 6,
            }}
          >
            D
          </span>
        )}

        {/* Crisp Untruncated Nameplate */}
        <div
          title={seat.name}
          style={{
            width: '100%',
            textAlign: 'center',
            fontSize: compact ? 9.5 : displayName.length >= 14 ? 10.5 : 11,
            fontWeight: 700,
            color: '#1A150F',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            lineHeight: 1.15,
            letterSpacing: '-0.015em',
          }}
        >
          {displayName}
        </div>

        {/* Continuous Recessed Mechanical Stack Odometer OR Pure Diagonal Hazard-Stripe Plate (1:1 All-In!) */}
        {seat.allIn ? (
          <div
            className="hazard-stripes"
            title="全下 (All-In)"
            style={{
              width: '100%',
              height: compact ? 16 : 20,
              borderRadius: 5,
              border: '1px solid #B52424',
              boxShadow: 'inset 0 1.5px 3px rgba(0,0,0,0.22)',
            }}
          />
        ) : (
          <Odometer value={seat.chips} digits={4} size="xs" />
        )}
      </div>
    </div>
  );
};
