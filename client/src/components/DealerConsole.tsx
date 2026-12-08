import React from 'react';
import type { Street } from '@cromma-holdem/shared';
import { Odometer } from './Odometer';

interface DealerConsoleProps {
  blinds: [number, number];
  street: Street;
  totalPot: number;
  deckRemaining: number;
  heroHandLabel: string | null;
  heroHandIsMade: boolean;
  compact?: boolean;
}

function streetToZh(street: Street): string {
  switch (street) {
    case 'waiting': return '等待开局';
    case 'preflop': return '翻牌前';
    case 'flop': return '翻牌';
    case 'turn': return '转牌';
    case 'river': return '河牌';
    case 'showdown': return '河牌';
  }
}

export const DealerConsole: React.FC<DealerConsoleProps> = ({
  blinds,
  street,
  totalPot,
  deckRemaining,
  heroHandLabel,
  heroHandIsMade,
  compact = false,
}) => {
  const showBlinds = blinds[0] > 0 || blinds[1] > 0;
  const deckStr = String(Math.max(0, deckRemaining)).padStart(3, '0');

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        pointerEvents: 'none',
        userSelect: 'none',
      }}
    >
      {/* Fused Upper Telemetry Deck: Blinds/Street LCD + 5-digit Total Pot Odometer */}
      <div
        className="hw-chassis hw-chassis-rivets"
        style={{
          display: 'flex',
          alignItems: 'stretch',
          gap: compact ? 8 : 14,
          padding: compact ? '5px 10px 6px' : '7px 14px 8px',
          borderRadius: compact ? '10px 10px 3px 3px' : '11px 11px 4px 4px',
          width: compact ? 202 : 292,
          borderBottomColor: '#CEC7B8',
          zIndex: 3,
        }}
      >
        {/* Left: Blinds + Street LCD + Live Hand Strength */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div
            className="tabular-nums"
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: compact ? 9 : 10.5,
              fontWeight: 700,
              color: '#7A7265',
            }}
          >
            盲注 {showBlinds ? `${blinds[0]} / ${blinds[1]}` : '0 / 0'}
          </div>
          <div
            style={{
              padding: compact ? '2px 7px' : '2.5px 9px',
              borderRadius: 5,
              background: 'linear-gradient(180deg, #E5E0D5 0%, #EFEBE2 100%)',
              border: '1px solid #C9C2B3',
              boxShadow: 'inset 0 1.5px 2.5px rgba(32, 24, 14, 0.14)',
              fontSize: compact ? 11.5 : 13.5,
              fontWeight: 800,
              color: '#1A150F',
              letterSpacing: '0.06em',
            }}
          >
            {streetToZh(street)}
          </div>
          {heroHandLabel && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: compact ? 9.5 : 11,
                fontWeight: heroHandIsMade ? 800 : 600,
                color: heroHandIsMade ? '#B57B14' : '#857D70',
                paddingLeft: 2,
              }}
            >
              {heroHandIsMade && (
                <span
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: '50%',
                    background: '#E5A32E',
                    boxShadow: '0 0 5px rgba(229, 163, 46, 0.75)',
                  }}
                />
              )}
              <span>{heroHandLabel}</span>
            </div>
          )}
        </div>

        {/* Right: Total Pot 5-digit Mechanical Odometer */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'space-between', gap: 3 }}>
          <span style={{ fontSize: compact ? 9 : 10.5, fontWeight: 700, color: '#7A7265' }}>
            总筹码
          </span>
          <Odometer
            value={showBlinds ? totalPot : null}
            digits={5}
            size={compact ? 'xs' : 'sm'}
            sound
          />
        </div>
      </div>

      {/* Lower Sculpted Industrial Card-Shuffler Bay (Nestled Tightly Inside SVG U-Notch!) */}
      <div
        className="hw-chassis hw-chassis-rivets"
        style={{
          marginTop: -2,
          width: compact ? 202 : 316,
          height: compact ? 64 : 104,
          borderRadius: compact ? '4px 4px 12px 12px' : '6px 6px 14px 14px',
          background: 'linear-gradient(180deg, #ECE7DD 0%, #FAF8F3 26%, #EFEAE0 88%, #DDD6C8 100%)',
          padding: compact ? '8px 10px' : '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          position: 'relative',
          boxShadow:
            '0 1px 0 rgba(255,255,255,0.95) inset, 0 10px 22px rgba(28, 20, 10, 0.18), 0 3px 6px rgba(28, 20, 10, 0.1)',
        }}
      >
        {/* Left Bay: 3 Vertical Columns of Deeply Milled Heatsink Louvers */}
        <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 4 : 6 }}>
          {[0, 1, 2].map((col) => (
            <div
              key={col}
              style={{
                width: compact ? 18 : 26,
                height: compact ? 38 : 60,
                borderRadius: 4,
                background: 'linear-gradient(180deg, #CFC8BA 0%, #DFD8CA 50%, #C7C0B2 100%)',
                border: '1px solid #B5AEA0',
                boxShadow: 'inset 0 2px 5px rgba(28, 22, 12, 0.24)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-evenly',
                padding: '4px 3px',
              }}
            >
              {[0, 1, 2, 3, 4].map((slot) => (
                <div
                  key={slot}
                  style={{
                    height: compact ? 2 : 3,
                    borderRadius: 2,
                    background: '#8E8679',
                    boxShadow: '0 1px 0 rgba(255,255,255,0.55)',
                  }}
                />
              ))}
            </div>
          ))}
        </div>

        {/* Center Bay: 3 Tiny Amber LEDs + Backlit Amber `051` Deck Counter + Card Chute */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: compact ? 3 : 5 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {[0, 1, 2].map((led) => (
              <span
                key={led}
                style={{
                  width: compact ? 4.5 : 6,
                  height: compact ? 4.5 : 6,
                  borderRadius: '50%',
                  background: 'radial-gradient(circle at 35% 35%, #FFE8A3 0%, #F4B038 70%, #B87410 100%)',
                  boxShadow: '0 0 5px rgba(244, 176, 56, 0.9)',
                }}
              />
            ))}
          </div>
          <div
            className="tabular-nums"
            style={{
              padding: compact ? '1.5px 6px' : '2.5px 9px',
              borderRadius: 4,
              background: 'linear-gradient(180deg, #FBF0C7 0%, #F6E39F 100%)',
              border: '1px solid #C9A64D',
              boxShadow: 'inset 0 1.5px 3px rgba(120, 82, 12, 0.22)',
              fontFamily: 'var(--font-mono)',
              fontSize: compact ? 10 : 12.5,
              fontWeight: 800,
              color: '#6E4A0B',
              letterSpacing: '0.14em',
            }}
          >
            {deckStr}
          </div>
          {/* Dark Recessed Card Shoe Ejection Chute */}
          <div
            style={{
              width: compact ? 46 : 68,
              height: compact ? 4.5 : 6,
              borderRadius: 99,
              background: '#221E19',
              boxShadow: 'inset 0 1px 2px #000, 0 1px 0 rgba(255,255,255,0.75)',
            }}
          />
        </div>

        {/* Right Bay: Machined Square Card-Magazine Hatch with Pull Slot */}
        <div
          style={{
            width: compact ? 44 : 74,
            height: compact ? 42 : 64,
            borderRadius: 7,
            background: 'linear-gradient(180deg, #FAF7F1 0%, #EAE4D8 100%)',
            border: '1px solid #C2BAA9',
            boxShadow: 'inset 0 1px 0 #FFFFFF, 0 2px 5px rgba(32, 24, 12, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
          }}
        >
          {/* Vertical machined pull recess */}
          <div
            style={{
              width: compact ? 6 : 9,
              height: compact ? 22 : 34,
              borderRadius: 99,
              background: 'linear-gradient(90deg, #C7C0B2 0%, #E6E0D4 100%)',
              border: '1px solid #B5AEA0',
              boxShadow: 'inset 1px 1px 3px rgba(28, 22, 12, 0.2)',
            }}
          />
        </div>

        {/* Iconic Glossy Ruby-Red Domed Jewel Indicator in Chrome Collar (Bottom-Left) */}
        <div
          style={{
            position: 'absolute',
            left: compact ? 6 : 9,
            bottom: compact ? 5 : 8,
            width: compact ? 11 : 14,
            height: compact ? 11 : 14,
            borderRadius: '50%',
            background: 'linear-gradient(180deg, #E5E0D6 0%, #9E9688 100%)',
            padding: 2,
            boxShadow: '0 1.5px 3px rgba(0,0,0,0.22)',
          }}
        >
          <div
            style={{
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              background: 'radial-gradient(circle at 32% 30%, #FFA3A0 0%, #DC2B2B 55%, #841212 100%)',
              boxShadow: '0 0 7px rgba(220, 43, 43, 0.7)',
            }}
          />
        </div>
      </div>
    </div>
  );
};
