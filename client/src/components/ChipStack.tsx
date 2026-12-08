import React from 'react';

interface ChipStackProps {
  amount: number;
  compact?: boolean;
  showLabel?: boolean;
  maxColumns?: number;
}

interface ChipColumn {
  color: 'red' | 'blue';
  count: number;
}

export function decomposeChips(amount: number, maxColumns = 6): ChipColumn[] {
  if (amount <= 0) return [];
  const totalRed = Math.floor(amount / 25);
  const rem = amount % 25;
  const totalBlue = Math.max(totalRed === 0 ? 1 : 0, Math.ceil(rem / 5));

  const cols: ChipColumn[] = [];
  const cappedRed = Math.min(totalRed, 36);
  const cappedBlue = Math.min(totalBlue, 10);

  let rLeft = cappedRed;
  while (rLeft > 0 && cols.length < maxColumns - (cappedBlue > 0 ? 1 : 0)) {
    const take = Math.min(9, rLeft);
    cols.push({ color: 'red', count: take });
    rLeft -= take;
  }
  if (cappedBlue > 0) {
    cols.push({ color: 'blue', count: Math.min(7, cappedBlue) });
  }
  return cols;
}

const SingleChipSvg: React.FC<{ color: 'red' | 'blue'; w: number }> = ({ color, w }) => {
  const accent = color === 'red' ? '#D8322E' : '#2668BC';
  const rimDark = color === 'red' ? '#8E1A18' : '#18447C';
  const h = Math.round(w * 0.65);
  return (
    <svg width={w} height={h} viewBox="0 0 40 26" style={{ display: 'block' }} aria-hidden="true">
      {/* Thick 3D cylinder rim */}
      <ellipse cx="20" cy="16.5" rx="18" ry="8.2" fill={rimDark} />
      <rect x="2" y="11" width="36" height="5.5" fill={rimDark} />
      {/* Side edge stripes */}
      <rect x="7.5" y="12" width="4.5" height="4.8" fill="#EFE8DA" />
      <rect x="28" y="12" width="4.5" height="4.8" fill="#EFE8DA" />
      {/* Top ivory clay disc */}
      <ellipse cx="20" cy="11" rx="18" ry="8.2" fill="#FCF8EF" stroke="#C5BDB0" strokeWidth="1" />
      {/* 6 Bold radial casino stripes */}
      <g stroke={accent} strokeWidth="3.6" strokeLinecap="butt">
        <line x1="20" y1="3.1" x2="20" y2="6.0" />
        <line x1="20" y1="16.0" x2="20" y2="18.9" />
        <line x1="5.0" y1="7.2" x2="8.8" y2="8.5" />
        <line x1="31.2" y1="13.5" x2="35.0" y2="14.8" />
        <line x1="5.0" y1="14.8" x2="8.8" y2="13.5" />
        <line x1="31.2" y1="8.5" x2="35.0" y2="7.2" />
      </g>
      {/* Inner recessed inlay ring */}
      <ellipse cx="20" cy="11" rx="10.4" ry="4.6" fill="none" stroke={accent} strokeWidth="1" opacity="0.72" />
      <ellipse cx="20" cy="11" rx="7.2" ry="3.1" fill="#F3ECE0" stroke="#D5CBB8" strokeWidth="0.7" />
    </svg>
  );
};

export const ChipStack: React.FC<ChipStackProps> = ({
  amount,
  compact = false,
  showLabel = true,
  maxColumns = 5,
}) => {
  if (amount <= 0) return null;
  const cols = decomposeChips(amount, maxColumns);
  const chipW = compact ? 24 : 34;
  const stepY = compact ? 3.5 : 4.4;

  return (
    <div
      style={{
        display: 'inline-flex',
        flexDirection: 'column',
        alignItems: 'center',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
          gap: compact ? 2 : 3.5,
          filter: 'drop-shadow(0 4px 6px rgba(28, 22, 12, 0.25))',
        }}
      >
        {cols.map((col, cIdx) => {
          const stackH = Math.round(chipW * 0.65) + (col.count - 1) * stepY;
          return (
            <div
              key={cIdx}
              style={{
                position: 'relative',
                width: chipW,
                height: stackH,
              }}
            >
              {Array.from({ length: col.count }).map((_, i) => (
                <div
                  key={i}
                  style={{
                    position: 'absolute',
                    left: 0,
                    bottom: i * stepY,
                  }}
                >
                  <SingleChipSvg color={col.color} w={chipW} />
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {showLabel && (
        <div
          className="tabular-nums"
          style={{
            marginTop: 2,
            padding: compact ? '1px 6px' : '1.5px 9px',
            borderRadius: 99,
            background: '#FFFFFF',
            border: '1px solid #D5CEC0',
            boxShadow: '0 2px 6px rgba(28, 22, 12, 0.14)',
            fontFamily: 'var(--font-mono)',
            fontWeight: 800,
            fontSize: compact ? 10 : 12,
            color: '#1A150F',
            lineHeight: 1.3,
          }}
        >
          {amount.toLocaleString('en-US')}
        </div>
      )}
    </div>
  );
};
