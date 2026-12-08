import React, { useEffect, useRef } from 'react';
import { mechAudio } from '../audio/mechSynth';

interface OdometerProps {
  value: number | null; // null displays '-' dashes
  digits?: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  sound?: boolean;
  highlight?: boolean;
  className?: string;
}

const SIZE_STYLES: Record<NonNullable<OdometerProps['size']>, { w: number; h: number; font: number; gap: number }> = {
  xs: { w: 12, h: 15, font: 10, gap: 1.5 },
  sm: { w: 15, h: 20, font: 12, gap: 2 },
  md: { w: 18, h: 24, font: 13.5, gap: 2 },
  lg: { w: 20, h: 27, font: 15, gap: 2.5 },
};

export const Odometer: React.FC<OdometerProps> = ({
  value,
  digits = 4,
  size = 'sm',
  sound = false,
  highlight = false,
  className = '',
}) => {
  const prevRef = useRef<number | null>(value);
  const cfg = SIZE_STYLES[size];

  useEffect(() => {
    if (sound && value !== null && prevRef.current !== null && value !== prevRef.current) {
      mechAudio.playOdometerTick();
    }
    prevRef.current = value;
  }, [value, sound]);

  const chars: string[] = [];
  if (value === null) {
    for (let i = 0; i < digits; i++) chars.push('-');
  } else {
    const safe = Math.max(0, Math.floor(value));
    const str = String(safe);
    const totalLen = Math.max(digits, str.length);
    const padded = str.padStart(totalLen, '0');
    for (let i = 0; i < padded.length; i++) chars.push(padded[i]!);
  }

  const firstNonZero = chars.findIndex((c) => c !== '0' && c !== '-');

  return (
    <div
      className={`tabular-nums ${className}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: cfg.gap,
        padding: size === 'xs' ? '1px 2px' : '2px 3px',
        borderRadius: size === 'xs' ? 4 : 6,
        background: highlight ? '#FAF4E6' : '#ECE7DD',
        border: `1px solid ${highlight ? '#D7C18E' : '#CFC8BA'}`,
        boxShadow: 'inset 0 1.5px 3px rgba(34, 28, 18, 0.16), 0 1px 0 rgba(255,255,255,0.8)',
      }}
      aria-label={value === null ? '无数值' : String(value)}
    >
      {chars.map((ch, idx) => {
        const isLeadingZero = ch === '0' && (firstNonZero === -1 ? idx < chars.length - 1 : idx < firstNonZero);
        const digitNum = ch >= '0' && ch <= '9' ? Number(ch) : null;
        return (
          <div
            key={idx}
            style={{
              width: cfg.w,
              height: cfg.h,
              borderRadius: 3,
              overflow: 'hidden',
              position: 'relative',
              background: 'linear-gradient(180deg, #E8E3D9 0%, #FFFFFF 22%, #FFFDFB 78%, #E1DBD0 100%)',
              border: '1px solid #D5CEC0',
              boxShadow: 'inset 0 1px 1.5px rgba(0,0,0,0.08)',
              fontFamily: 'var(--font-mono)',
              fontWeight: 700,
              fontSize: cfg.font,
              lineHeight: `${cfg.h}px`,
              textAlign: 'center',
              color: isLeadingZero ? '#B9B1A2' : '#1A150F',
            }}
          >
            {digitNum === null ? (
              <span>{ch}</span>
            ) : (
              <div
                style={{
                  transform: `translateY(-${digitNum * cfg.h}px)`,
                  transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
                  willChange: 'transform',
                }}
              >
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                  <div key={d} style={{ height: cfg.h, lineHeight: `${cfg.h}px` }}>
                    {d}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
