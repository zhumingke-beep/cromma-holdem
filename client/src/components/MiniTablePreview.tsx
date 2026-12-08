import React from 'react';
import type { MiniSeatPreview } from '@cromma-holdem/shared';
import { AiModelLogo } from './AiLogos';

interface MiniTablePreviewProps {
  seats: MiniSeatPreview[];
  hovered?: boolean;
}

const MINI_SEAT_POS: Array<{ x: number; y: number }> = [
  { x: 25, y: 17 }, // 0: TL
  { x: 75, y: 17 }, // 1: TR
  { x: 87, y: 41 }, // 2: RU
  { x: 87, y: 64 }, // 3: RL
  { x: 71, y: 83 }, // 4: BR
  { x: 50, y: 83 }, // 5: BC
  { x: 29, y: 83 }, // 6: BL
  { x: 13, y: 64 }, // 7: LL
  { x: 13, y: 41 }, // 8: LU
];

// Miniature sculpted U-notched stadium SVG path matching TableFrameSvg!
const MINI_NOTCH_PATH =
  'M 52 38 L 96 38 Q 106 38 110 48 L 114 60 Q 118 68 128 68 L 172 68 Q 182 68 186 60 L 190 48 Q 194 38 204 38 L 248 38 A 28 28 0 0 1 276 66 L 276 184 A 28 28 0 0 1 248 212 L 52 212 A 28 28 0 0 1 24 184 L 24 66 A 28 28 0 0 1 52 38 Z';

export const MiniTablePreview: React.FC<MiniTablePreviewProps> = ({ seats, hovered = false }) => {
  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: '1.18 / 1',
        borderRadius: 10,
        background: hovered
          ? 'radial-gradient(circle at 50% 45%, #FBF3DE 0%, #EDE4D1 100%)'
          : '#EAE5DC',
        border: `1px solid ${hovered ? '#E2C379' : '#DDD6C9'}`,
        overflow: 'hidden',
        transition: 'background 200ms ease, border-color 200ms ease',
      }}
    >
      {/* Miniature Multi-Layer Sculpted U-Notched Stadium SVG */}
      <svg
        viewBox="0 0 300 254"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
        aria-hidden="true"
      >
        <path d={MINI_NOTCH_PATH} fill="#EFECE4" stroke="#CCC5B7" strokeWidth="15" strokeLinejoin="round" />
        <path d={MINI_NOTCH_PATH} fill="#EFECE4" stroke="#FAF8F3" strokeWidth="12" strokeLinejoin="round" />
        <path d={MINI_NOTCH_PATH} fill="none" stroke="#9B9385" strokeWidth="7.5" strokeLinejoin="round" />
        <path d={MINI_NOTCH_PATH} fill="none" stroke="#C59D45" strokeWidth="3.2" strokeLinejoin="round" />
        <path d={MINI_NOTCH_PATH} fill="none" stroke="#F6E3A1" strokeWidth="1" strokeLinejoin="round" />
        {/* Miniature sculptural mechanical dealer console nestled inside U-notch */}
        <rect x="115" y="28" width="70" height="32" rx="6" fill="#FAF8F4" stroke="#C7C0B2" strokeWidth="1.5" />
        <rect x="122" y="34" width="14" height="18" rx="2" fill="#DFD8CA" />
        <circle cx="123" cy="54" r="2.2" fill="#DC2B2B" />
        <path d="M 136 46 L 174 37" stroke="#BDB6A8" strokeWidth="6" strokeLinecap="round" />
        <path d="M 136 46 L 174 37" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="136" cy="46" r="5" fill="#F5F2EB" stroke="#ABA394" strokeWidth="1.2" />
      </svg>

      {/* 9 Docked Miniature Seat Pods */}
      {MINI_SEAT_POS.map((pos, idx) => {
        const seat = seats[idx];
        const occ = Boolean(seat?.occupied);
        return (
          <div
            key={idx}
            style={{
              position: 'absolute',
              left: `${pos.x}%`,
              top: `${pos.y}%`,
              transform: 'translate(-50%, -50%)',
              width: 24,
              height: 28,
              borderRadius: 5,
              background: '#FFFFFF',
              border: '1px solid #CFC8B9',
              boxShadow: '0 2px 4px rgba(30,22,12,0.12)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 2,
              gap: 1.5,
            }}
          >
            {occ && seat ? (
              <>
                <div
                  style={{
                    width: 15,
                    height: 15,
                    borderRadius: 3.5,
                    background: seat.aiModel ? '#FFFFFF' : seat.avatarColor || '#6B7B8C',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#FFFFFF',
                    fontSize: 8.5,
                    fontWeight: 800,
                  }}
                >
                  {seat.aiModel ? <AiModelLogo model={seat.aiModel} size={13} /> : seat.avatarInitial}
                </div>
                <div style={{ width: 16, height: 3, borderRadius: 1, background: '#D8D2C5' }} />
              </>
            ) : (
              <div
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 3,
                  background: '#F1ECE3',
                  border: '1px solid #E2DCD0',
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};
