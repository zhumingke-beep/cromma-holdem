import React, { useEffect, useRef, useState } from 'react';
import { rankToDisplay, suitToSymbol, type Card, type Rank, type Suit } from '@cromma-holdem/shared';
import { useCardPrefs } from '../context/CardPrefsContext';

export type CardSize = 'mini' | 'receipt' | 'sm' | 'md' | 'lg' | 'xl';

interface PlayingCardProps {
  card?: Card | null;
  faceDown?: boolean;
  size?: CardSize;
  width?: number;
  height?: number;
  goldFrame?: boolean;
  dimmed?: boolean;
  tiltDeg?: number;
  interactive?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

const CARD_DIMS: Record<CardSize, { w: number; h: number; r: number }> = {
  mini: { w: 34, h: 46, r: 5 },
  receipt: { w: 44, h: 60, r: 6 },
  sm: { w: 54, h: 76, r: 6.5 },
  md: { w: 72, h: 102, r: 8 },
  lg: { w: 84, h: 118, r: 9 },
  xl: { w: 104, h: 148, r: 10 },
};

function getSuitColor(suit: Suit): string {
  return suit === 'h' || suit === 'd' ? '#D91E2B' : '#14161B';
}

function getSuitSoftTint(suit: Suit): string {
  return suit === 'h' || suit === 'd' ? 'rgba(217, 30, 43, 0.065)' : 'rgba(20, 22, 27, 0.055)';
}

/** Razor-sharp optical playing-card suit vectors with balanced stroke mass */
const SuitSvg: React.FC<{ suit: Suit; color: string; size: number; sculpted?: boolean }> = ({
  suit,
  color,
  size,
  sculpted = false,
}) => {
  switch (suit) {
    case 's':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>
          <path
            d="M12 2C12 2 3.6 10 3.6 14.7c0 2.9 2.2 4.7 4.7 4.7 1.4 0 2.4-.7 3-1.7-.2 1.9-.9 3.4-2.8 4.4h7c-1.9-1-2.6-2.5-2.8-4.4.6 1 1.6 1.7 3 1.7 2.5 0 4.7-1.8 4.7-4.7C20.4 10 12 2 12 2z"
            fill={color}
          />
          {sculpted && (
            <path
              d="M12 5.4C10 7.9 6.6 11.4 6.6 14.3c0 1.4.9 2.2 2 2.2"
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          )}
        </svg>
      );
    case 'h':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>
          <path
            d="M12 21.6C12 21.6 3.1 15.2 3.1 9c0-3.1 2.4-5.5 5.3-5.5 1.7 0 3.1.9 3.6 2.3.5-1.4 1.9-2.3 3.6-2.3 2.9 0 5.3 2.4 5.3 5.5 0 6.2-8.9 12.6-8.9 12.6z"
            fill={color}
          />
          {sculpted && (
            <path
              d="M6.4 8.8c0-1.6 1.1-2.8 2.4-2.8"
              fill="none"
              stroke="rgba(255,255,255,0.34)"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
          )}
        </svg>
      );
    case 'd':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>
          <path d="M12 1.8L20.5 12 12 22.2 3.5 12z" fill={color} />
          {sculpted && (
            <path d="M12 4.8L6.8 12l5.2 0z" fill="rgba(255,255,255,0.18)" />
          )}
        </svg>
      );
    case 'c':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>
          <circle cx="12" cy="7.1" r="4.35" fill={color} />
          <circle cx="7.1" cy="13.5" r="4.35" fill={color} />
          <circle cx="16.9" cy="13.5" r="4.35" fill={color} />
          <path d="M10.5 13h3l2.2 8.7H8.3z" fill={color} />
          {sculpted && (
            <circle cx="10.8" cy="5.8" r="1.2" fill="rgba(255,255,255,0.28)" />
          )}
        </svg>
      );
  }
};

/** Burnished Antique-Gold Foil Ace with Clean Center-Lower Rosette (Zero Index Collision!) */
const GildedAceCenter: React.FC<{ suit: Suit; color: string; compactCard: boolean }> = ({
  suit,
  color,
  compactCard,
}) => (
  <svg viewBox="0 0 100 142" style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden="true">
    <defs>
      <linearGradient id="ace-sheen-v3" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFF7D6" stopOpacity="0.52" />
        <stop offset="46%" stopColor="#EAC685" stopOpacity="0" />
        <stop offset="100%" stopColor="#9C6E1E" stopOpacity="0.22" />
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="100" height="142" fill="url(#ace-sheen-v3)" />
    <rect x="6" y="6" width="88" height="130" rx="4.5" fill="none" stroke="#9F7423" strokeWidth="1.15" opacity="0.78" />
    <rect x="9.5" y="9.5" width="81" height="123" rx="3" fill="none" stroke="#FFF4C8" strokeWidth="0.85" opacity="0.8" />
    <g transform={compactCard ? 'translate(54, 88)' : 'translate(52, 82)'}>
      <circle r={compactCard ? 25 : 27} fill="none" stroke="#9E7322" strokeWidth="0.95" opacity="0.74" />
      <circle r={compactCard ? 22 : 24} fill="none" stroke="#FFF5CF" strokeWidth="0.8" strokeDasharray="2.2 2.2" opacity="0.88" />
      {Array.from({ length: 16 }).map((_, i) => {
        const a = (i * Math.PI) / 8;
        const rIn = compactCard ? 18 : 19.5;
        const rOut = compactCard ? (i % 2 === 0 ? 28 : 23) : (i % 2 === 0 ? 30 : 25);
        return (
          <line
            key={i}
            x1={Math.cos(a) * rIn}
            y1={Math.sin(a) * rIn}
            x2={Math.cos(a) * rOut}
            y2={Math.sin(a) * rOut}
            stroke="#966C1E"
            strokeWidth={i % 2 === 0 ? 1 : 0.6}
            opacity="0.72"
          />
        );
      })}
      <circle r={compactCard ? 18.5 : 20.5} fill="#FFF3CA" stroke="#9D7222" strokeWidth="1.2" />
      <g transform="translate(-17, -17)">
        <SuitSvg suit={suit} color={color} size={34} sculpted />
      </g>
    </g>
  </svg>
);

/** Refined Heritage French Woodblock Court Portrait (cleanly inset below & right of jumbo index!) */
const CourtArtSvg: React.FC<{
  rank: 11 | 12 | 13;
  suit: Suit;
  suitColor: string;
  compactCard: boolean;
}> = ({ rank, suit, suitColor, compactCard }) => {
  const crimson = '#D42230';
  const royalBlue = '#1D56B8';
  const antiqueGold = '#E0A83A';
  const ink = '#1B1712';
  const robeA = suit === 'h' || suit === 'd' ? crimson : '#1E232B';
  const robeB = rank === 12 ? antiqueGold : royalBlue;

  // Compact cards (portrait 48–72px): crisp royal crown/medallion + huge suit (zero cluttered tiny face!)
  if (compactCard) {
    return (
      <svg viewBox="0 0 100 142" style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden="true">
        <rect x="7" y="7" width="86" height="128" rx="4.5" fill="none" stroke="#E2D9C8" strokeWidth="1.2" />
        {/* Crisp Royal Emblem nestled cleanly in lower-right space */}
        <g transform="translate(56, 88)">
          <circle r="27" fill="#FAF5EA" stroke="#D2BA84" strokeWidth="1.4" />
          <circle r="23.5" fill="none" stroke="#E8DAC0" strokeWidth="0.8" />
          {/* Crown / Coronet / Plume Crest */}
          {rank === 13 && (
            <path d="M-12 -8 L-10 -19 L-4 -13 L0 -21 L4 -13 L10 -19 L12 -8 Z" fill={antiqueGold} stroke={ink} strokeWidth="1.1" />
          )}
          {rank === 12 && (
            <g>
              <path d="M-11 -8 L-8.5 -18.5 L-3 -13 L0 -20.5 L3 -13 L8.5 -18.5 L11 -8 Z" fill={antiqueGold} stroke={ink} strokeWidth="1.05" />
              <circle cx="0" cy="-21" r="1.9" fill={crimson} />
            </g>
          )}
          {rank === 11 && (
            <g>
              <path d="M-12 -8 C-10 -18.5 10 -18.5 12 -8 Z" fill={royalBlue} stroke={ink} strokeWidth="1.05" />
              <path d="M6 -16 Q15 -20 16 -12 Q11 -13 8 -11" fill={crimson} stroke={ink} strokeWidth="0.85" />
            </g>
          )}
          <g transform="translate(-13, -5)">
            <SuitSvg suit={suit} color={suitColor} size={26} sculpted />
          </g>
        </g>
      </svg>
    );
  }

  // Full desktop card: classic single-portrait heirloom woodblock cleanly placed in lower-right frame so top-left jumbo index is 100% unobstructed!
  return (
    <svg viewBox="0 0 100 142" style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden="true">
      {/* Subtle outer hairline border */}
      <rect x="6" y="6" width="88" height="130" rx="4.5" fill="none" stroke="#E5DEC9" strokeWidth="1.1" />
      {/* Framed Royal Engraving Box positioned cleanly away from Jumbo top-left rank */}
      <rect x="26" y="34" width="62" height="94" rx="4" fill="#F8F3E8" stroke="#A6987D" strokeWidth="1.25" />
      <rect x="28.5" y="36.5" width="57" height="89" rx="2.5" fill="none" stroke="#D5AE56" strokeWidth="0.85" />

      <g transform="translate(7, 20)">
        {/* Brocade Royal Mantle */}
        <path d="M23 106 L27 72 L40 62 L60 62 L73 72 L77 106 Z" fill={robeA} stroke={ink} strokeWidth="1.25" />
        {/* Checkered Tabard */}
        <path d="M36 106 L38 64 L50 75 L62 64 L64 106 Z" fill={robeB} stroke={ink} strokeWidth="1" />
        {/* Gold Heraldic Diamonds */}
        <path d="M43 83 L50 75 L57 83 L50 91 Z" fill={antiqueGold} stroke={ink} strokeWidth="0.85" />
        <rect x="25" y="96" width="50" height="5.5" fill={antiqueGold} stroke={ink} strokeWidth="0.85" />
        <circle cx="38" cy="98.8" r="1.7" fill={crimson} />
        <circle cx="50" cy="98.8" r="2" fill={royalBlue} />
        <circle cx="62" cy="98.8" r="1.7" fill={crimson} />

        {/* Pleated White Collar */}
        <path d="M38 63 Q50 70 62 63 L58 58 Q50 63 42 58 Z" fill="#FFFFFF" stroke={ink} strokeWidth="0.95" />

        {/* Hair & Engraved Face */}
        <path
          d={rank === 12 ? 'M37 42 C34 51 35 61 41 61 L59 61 C65 61 66 51 63 42 Z' : 'M38 42 C36 50 37 60 42 61 L58 61 C63 60 64 50 62 42 Z'}
          fill={rank === 13 ? '#D6C29C' : antiqueGold}
          stroke={ink}
          strokeWidth="1"
        />
        <ellipse cx="50" cy="50" rx="9.5" ry="11" fill="#FBEBD2" stroke={ink} strokeWidth="1.05" />
        <path d="M44.5 47.5 L48.5 47.5 M51.5 47.5 L55.5 47.5" stroke={ink} strokeWidth="1.05" strokeLinecap="round" />
        <circle cx="46.6" cy="49.6" r="1.15" fill={ink} />
        <circle cx="53.4" cy="49.6" r="1.15" fill={ink} />
        <path d="M50 48.5 L49.3 53 L51.1 53" fill="none" stroke="#8C6B4B" strokeWidth="0.85" />
        {rank === 13 ? (
          <path d="M42 55.5 Q50 63 58 55.5 Q54.5 58 50 56.8 Q45.5 58 42 55.5 Z" fill="#C9B084" stroke={ink} strokeWidth="0.8" />
        ) : (
          <path d="M47.4 56 Q50 57.8 52.6 56" fill="none" stroke="#B53835" strokeWidth="1.05" strokeLinecap="round" />
        )}

        {/* Crown / Coronet / Cap */}
        {rank === 13 && (
          <g>
            <path d="M39 40 L40.5 29 L45.5 34.5 L50 26.5 L54.5 34.5 L59.5 29 L61 40 Z" fill={antiqueGold} stroke={ink} strokeWidth="1" />
            <rect x="39" y="38.2" width="22" height="3.2" fill={crimson} stroke={ink} strokeWidth="0.8" />
            <circle cx="50" cy="26" r="1.7" fill={crimson} />
          </g>
        )}
        {rank === 12 && (
          <g>
            <path d="M40 40 L42 30.5 L46.5 35 L50 28 L53.5 35 L58 30.5 L60 40 Z" fill={antiqueGold} stroke={ink} strokeWidth="1" />
            <circle cx="50" cy="27.5" r="1.9" fill={crimson} />
            <circle cx="42" cy="30" r="1.3" fill={royalBlue} />
            <circle cx="58" cy="30" r="1.3" fill={royalBlue} />
          </g>
        )}
        {rank === 11 && (
          <g>
            <path d="M38 40.5 C39 30 61 30 62 40.5 Z" fill={royalBlue} stroke={ink} strokeWidth="1" />
            <path d="M56 32 Q66 26 68 35 Q62 34 59 36.5" fill={crimson} stroke={ink} strokeWidth="0.85" />
            <rect x="38" y="38.5" width="24" height="2.8" fill={antiqueGold} stroke={ink} strokeWidth="0.75" />
          </g>
        )}

        {/* Scepter + Heraldic Suit Badge inside Portrait */}
        <line x1="29" y1="34" x2="29" y2="96" stroke={antiqueGold} strokeWidth="2.4" />
        <path d="M25 35 L29 28 L33 35 L29 38.5 Z" fill={rank === 12 ? crimson : '#D9E2EC'} stroke={ink} strokeWidth="0.9" />
        <g transform="translate(61, 22)">
          <SuitSvg suit={suit} color={suitColor} size={15} />
        </g>
      </g>
    </svg>
  );
};

/** Traditional symmetrical pip coordinates for optional Classic Pips mode */
const PIP_LAYOUTS: Record<number, Array<[number, number, boolean?]>> = {
  2: [[50, 19], [50, 81, true]],
  3: [[50, 18], [50, 50], [50, 82, true]],
  4: [[27, 19], [73, 19], [27, 81, true], [73, 81, true]],
  5: [[27, 19], [73, 19], [50, 50], [27, 81, true], [73, 81, true]],
  6: [[27, 18], [73, 18], [27, 50], [73, 50], [27, 82, true], [73, 82, true]],
  7: [[27, 17], [73, 17], [50, 34], [27, 50], [73, 50], [27, 83, true], [73, 83, true]],
  8: [[27, 17], [73, 17], [50, 34], [27, 50], [73, 50], [50, 66, true], [27, 83, true], [73, 83, true]],
  9: [[27, 15], [73, 15], [27, 38], [73, 38], [50, 50], [27, 62, true], [73, 62, true], [27, 85, true], [73, 85, true]],
  10: [[27, 15], [73, 15], [50, 27], [27, 38], [73, 38], [27, 62, true], [73, 62, true], [50, 73, true], [27, 85, true], [73, 85, true]],
};

/** Dense Art-Deco Guilloché Honey-Gold Card Back (1:1 CrommaCode filigree) */
const CardBackFace: React.FC<{ r: number }> = ({ r }) => (
  <div
    style={{
      position: 'absolute',
      inset: 0,
      borderRadius: r,
      background: '#FFFDF8',
      padding: Math.max(2.5, r * 0.45),
      border: '1.2px solid #C2A66E',
      boxShadow: '0 7px 16px rgba(24, 18, 10, 0.2), 0 2px 4px rgba(24, 18, 10, 0.12)',
      backfaceVisibility: 'hidden',
      transform: 'rotateY(180deg)',
    }}
  >
    <div
      style={{
        width: '100%',
        height: '100%',
        borderRadius: Math.max(2, r - 3),
        background: 'linear-gradient(155deg, #F5CA6D 0%, #EBB751 54%, #DA9A2E 100%)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <svg viewBox="0 0 80 116" style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden="true">
        <defs>
          <pattern id="guilloche-lattice-v3" width="12" height="12" patternUnits="userSpaceOnUse">
            <path d="M6 0 L12 6 L6 12 L0 6 Z" fill="none" stroke="#FCE7B6" strokeWidth="0.65" opacity="0.58" />
            <circle cx="6" cy="6" r="1" fill="#C4851E" opacity="0.42" />
          </pattern>
        </defs>
        <rect x="6" y="6" width="68" height="104" rx="2.5" fill="url(#guilloche-lattice-v3)" />
        <rect x="4" y="4" width="72" height="108" rx="3.5" fill="none" stroke="#FCE8B9" strokeWidth="1.3" />
        <rect x="7.5" y="7.5" width="65" height="101" rx="2" fill="none" stroke="#B97D1B" strokeWidth="0.95" opacity="0.75" />
        <path d="M9 19 Q19 19 19 9 M71 19 Q61 19 61 9 M9 97 Q19 97 19 107 M71 97 Q61 97 61 107" fill="none" stroke="#FCE8B9" strokeWidth="1" />
        <ellipse cx="40" cy="58" rx="18" ry="26" fill="#EBB751" stroke="#FCE7B6" strokeWidth="1.2" />
        <ellipse cx="40" cy="58" rx="14" ry="21" fill="none" stroke="#B87C1A" strokeWidth="0.85" strokeDasharray="2 1.8" />
        <path d="M40 42 L49 58 L40 74 L31 58 Z" fill="#FCE8B9" opacity="0.9" />
        <path d="M40 48 L45 58 L40 68 L35 58 Z" fill="#D59528" />
        <circle cx="40" cy="58" r="2.6" fill="#FFF4D4" />
      </svg>
    </div>
  </div>
);

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  faceDown = false,
  size = 'md',
  width,
  height,
  goldFrame = false,
  dimmed = false,
  tiltDeg = 0,
  interactive = false,
  className = '',
  style,
}) => {
  const { prefs } = useCardPrefs();
  const baseDims = CARD_DIMS[size];
  const w = width ?? baseDims.w;
  const h = height ?? baseDims.h;
  const r = Math.max(4.5, Math.min(11, Math.round(w * 0.095)));
  const isMiniReceipt = w <= 46;
  const isCompactCard = w < 78;
  const showBack = faceDown || !card;

  // Trigger realistic specular light glint whenever a card transitions from face-down -> face-up!
  const prevShowBackRef = useRef(showBack);
  const [justFlipped, setJustFlipped] = useState(false);
  useEffect(() => {
    if (prevShowBackRef.current && !showBack) {
      setJustFlipped(true);
      const t = window.setTimeout(() => setJustFlipped(false), 540);
      prevShowBackRef.current = showBack;
      return () => window.clearTimeout(t);
    }
    prevShowBackRef.current = showBack;
  }, [showBack]);

  const isAce = card?.rank === 14;
  const isCourt = card ? card.rank >= 11 && card.rank <= 13 : false;
  const inkColor = card ? getSuitColor(card.suit) : '#14161B';
  const softTint = card ? getSuitSoftTint(card.suit) : 'transparent';
  const rankStr = card ? rankToDisplay(card.rank) : '';
  const isTen = rankStr === '10';

  // Pure porcelain-white stock pops crisply against the warm #F4F1EA table felt!
  const faceBg = isAce
    ? 'linear-gradient(148deg, #FCE7A8 0%, #ECC56C 52%, #D49E3C 100%)'
    : 'linear-gradient(172deg, #FFFFFF 0%, #FDFBF8 66%, #F6F1E8 100%)';

  const borderColor = goldFrame
    ? '#DDA32E'
    : isAce
      ? '#AE8028'
      : '#ACA395';

  const borderWidth = goldFrame ? 2.2 : 1.2;

  // Use Jumbo High-Readability mode by default (and ALWAYS on compact <=76px cards so numbers never blur!)
  const useJumboLayout = prefs.cardStyle === 'jumbo' || isCompactCard;

  // Generous, crisp optical typography — ZERO index/suit collision!
  const indexFont = useJumboLayout
    ? Math.round(w * (isCompactCard ? (isTen ? 0.37 : 0.38) : (isTen ? 0.32 : 0.31)))
    : Math.round(w * (isTen ? 0.24 : 0.235));
  const indexSuit = useJumboLayout
    ? Math.round(w * (isCompactCard ? 0.235 : 0.19))
    : Math.round(w * 0.145);
  const indexGap = Math.max(2, Math.round(h * 0.022));
  const pipSize = Math.round(w * 0.165);
  const jumboCenterSuit = Math.round(w * (isCompactCard ? 0.46 : 0.48));

  const rankFontFamily = isTen ? 'var(--font-card-ten)' : 'var(--font-card-rank)';

  return (
    <div
      className={`${interactive ? 'hero-card-interactive' : ''} ${className}`.trim()}
      style={{
        width: w,
        height: h,
        perspective: 950,
        opacity: dimmed ? 0.34 : 1,
        filter: dimmed ? 'saturate(0.35)' : undefined,
        transform: `${goldFrame && !isMiniReceipt ? 'translateY(-4px) ' : ''}${tiltDeg ? `rotate(${tiltDeg}deg)` : ''}`.trim() || undefined,
        transition: 'opacity 260ms ease, transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
        flexShrink: 0,
        ...style,
      }}
      aria-label={showBack ? '牌背' : `${rankStr}${card ? suitToSymbol(card.suit) : ''}`}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          position: 'relative',
          transformStyle: 'preserve-3d',
          transform: showBack ? 'rotateY(180deg)' : 'rotateY(0deg)',
          transition: 'transform 380ms cubic-bezier(0.18, 0.9, 0.24, 1)',
        }}
      >
        {/* Front Face */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: r,
            background: faceBg,
            border: `${borderWidth}px solid ${borderColor}`,
            boxShadow: goldFrame
              ? '0 0 0 2px rgba(232, 180, 56, 0.55), 0 10px 22px rgba(196, 138, 22, 0.30)'
              : 'inset 0 1px 0 rgba(255, 255, 255, 0.95), 0 8px 18px rgba(24, 18, 10, 0.21), 0 2px 4px rgba(24, 18, 10, 0.13)',
            animation: goldFrame && !isMiniReceipt ? 'card-win-pulse 2.2s ease-in-out infinite' : undefined,
            backfaceVisibility: 'hidden',
            overflow: 'hidden',
          }}
        >
          {/* Specular paper sheen sweep when card flips face-up! */}
          {justFlipped && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                pointerEvents: 'none',
                zIndex: 8,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: '-10%',
                  bottom: '-10%',
                  width: '48%',
                  background: 'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.82) 50%, rgba(255,255,255,0) 100%)',
                  animation: 'card-sheen-sweep 480ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
                }}
              />
            </div>
          )}

          {card && isMiniReceipt ? (
            /* Ultra-crisp Mini / Thermal Receipt Card */
            <div
              style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: w >= 40 ? 3 : 2,
                color: inkColor,
              }}
            >
              <span
                style={{
                  fontFamily: rankFontFamily,
                  fontWeight: 800,
                  fontSize: Math.round(w * (isTen ? 0.44 : 0.43)),
                  lineHeight: 0.95,
                  letterSpacing: isTen ? '-0.02em' : '-0.02em',
                }}
              >
                {rankStr}
              </span>
              <SuitSvg suit={card.suit} color={inkColor} size={Math.round(w * 0.36)} />
            </div>
          ) : card ? (
            <>
              {/* Subtle Corner Accent Tint for Instant Suit Scanning */}
              {!isAce && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: `radial-gradient(circle at 82% 84%, ${softTint} 0%, transparent 62%)`,
                    pointerEvents: 'none',
                  }}
                />
              )}

              {/* TOP-LEFT RAZOR-SHARP OPTICAL INDEX (ZERO OVERLAP!) */}
              <div
                style={{
                  position: 'absolute',
                  top: Math.max(4, Math.round(h * 0.042)),
                  left: Math.max(5, Math.round(w * 0.068)),
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: indexGap,
                  color: inkColor,
                  zIndex: 4,
                  textShadow: isAce ? '0 1px 0 rgba(255, 250, 224, 0.85)' : undefined,
                }}
              >
                <span
                  style={{
                    fontFamily: rankFontFamily,
                    fontWeight: 800,
                    fontSize: indexFont,
                    lineHeight: 0.88,
                    letterSpacing: isTen ? '-0.02em' : '-0.03em',
                    fontVariantNumeric: 'lining-nums',
                  }}
                >
                  {rankStr}
                </span>
                <SuitSvg suit={card.suit} color={inkColor} size={indexSuit} />
              </div>

              {/* Bottom-Right Subtle Echo Index (only in Classic Pips mode on full desktop cards) */}
              {!useJumboLayout && !isCourt && !isAce && (
                <div
                  style={{
                    position: 'absolute',
                    bottom: Math.max(4, Math.round(h * 0.042)),
                    right: Math.max(5, Math.round(w * 0.068)),
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: indexGap,
                    color: inkColor,
                    transform: 'rotate(180deg)',
                    zIndex: 4,
                  }}
                >
                  <span
                    style={{
                      fontFamily: rankFontFamily,
                      fontWeight: 800,
                      fontSize: indexFont,
                      lineHeight: 0.88,
                      letterSpacing: isTen ? '-0.02em' : '-0.03em',
                    }}
                  >
                    {rankStr}
                  </span>
                  <SuitSvg suit={card.suit} color={inkColor} size={indexSuit} />
                </div>
              )}

              {/* CENTER FACE CONTENT */}
              {isAce ? (
                <GildedAceCenter suit={card.suit} color={inkColor} compactCard={isCompactCard} />
              ) : isCourt ? (
                <CourtArtSvg
                  rank={card.rank as 11 | 12 | 13}
                  suit={card.suit}
                  suitColor={inkColor}
                  compactCard={isCompactCard}
                />
              ) : useJumboLayout ? (
                /* JUMBO HIGH-READABILITY CLEAN NUMBER CARD (Instant 50ms scan, ZERO visual clutter!) */
                <>
                  {/* Delicate engraved inner hairline frame */}
                  <div
                    style={{
                      position: 'absolute',
                      inset: isCompactCard ? 3.5 : 5.5,
                      borderRadius: Math.max(2.5, r - 3.5),
                      border: '1px solid rgba(190, 179, 160, 0.42)',
                      pointerEvents: 'none',
                    }}
                  />
                  {/* Sculpted Oversized Center-Lower Suit Emblem */}
                  <div
                    style={{
                      position: 'absolute',
                      right: isCompactCard ? '10%' : '12%',
                      bottom: isCompactCard ? '8%' : '9%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      pointerEvents: 'none',
                      filter: 'drop-shadow(0 2px 3px rgba(24, 18, 10, 0.08))',
                    }}
                  >
                    <SuitSvg suit={card.suit} color={inkColor} size={jumboCenterSuit} sculpted />
                  </div>
                </>
              ) : (
                /* Optional Classic Pip Layout (cleanly spaced away from enlarged corner indices) */
                <div style={{ position: 'absolute', inset: '16% 26%' }}>
                  {(PIP_LAYOUTS[card.rank as Rank] ?? []).map(([px, py, inv], idx) => (
                    <div
                      key={idx}
                      style={{
                        position: 'absolute',
                        left: `${px}%`,
                        top: `${py}%`,
                        transform: `translate(-50%, -50%) ${inv ? 'rotate(180deg)' : ''}`,
                      }}
                    >
                      <SuitSvg suit={card.suit} color={inkColor} size={pipSize} />
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Back Face */}
        <CardBackFace r={r} />
      </div>
    </div>
  );
};
