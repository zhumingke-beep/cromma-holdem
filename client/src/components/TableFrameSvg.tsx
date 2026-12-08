import React, { useMemo } from 'react';

interface TableFrameSvgProps {
  width: number;
  height: number;
  isPortrait: boolean;
  /** Rail centerline bounds returned/synced with seat placement */
  railInset: { left: number; right: number; top: number; bottom: number };
  notch: { width: number; depth: number };
}

/**
 * Generates an exact pixel-accurate closed SVG path for CrommaCode's sculpted stadium rail,
 * including the signature top-center U-shaped downward S-curve cradle hugging the Dealer Console!
 */
function buildNotchedStadiumPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r: number,
  notchW: number,
  notchD: number,
): string {
  const cx = (x1 + x2) * 0.5;
  const halfN = Math.min(notchW * 0.5, (x2 - x1) * 0.34);
  const f = Math.min(26, notchD * 0.42); // smooth S-curve fillet radius
  const nL = cx - halfN;
  const nR = cx + halfN;
  const nBot = y1 + notchD;

  // Start at top-left after corner arc -> move right -> smooth S-dip into dealer bay -> smooth S-rise -> clockwise around
  return [
    `M ${x1 + r} ${y1}`,
    `L ${nL - f} ${y1}`,
    `Q ${nL} ${y1} ${nL + f * 0.25} ${y1 + f * 0.85}`,
    `L ${nL + f * 0.65} ${nBot - f * 0.85}`,
    `Q ${nL + f * 0.9} ${nBot} ${nL + f * 1.9} ${nBot}`,
    `L ${nR - f * 1.9} ${nBot}`,
    `Q ${nR - f * 0.9} ${nBot} ${nR - f * 0.65} ${nBot - f * 0.85}`,
    `L ${nR - f * 0.25} ${y1 + f * 0.85}`,
    `Q ${nR} ${y1} ${nR + f} ${y1}`,
    `L ${x2 - r} ${y1}`,
    `A ${r} ${r} 0 0 1 ${x2} ${y1 + r}`,
    `L ${x2} ${y2 - r}`,
    `A ${r} ${r} 0 0 1 ${x2 - r} ${y2}`,
    `L ${x1 + r} ${y2}`,
    `A ${r} ${r} 0 0 1 ${x1} ${y2 - r}`,
    `L ${x1} ${y1 + r}`,
    `A ${r} ${r} 0 0 1 ${x1 + r} ${y1}`,
    'Z',
  ].join(' ');
}

export const TableFrameSvg: React.FC<TableFrameSvgProps> = ({
  width,
  height,
  isPortrait,
  railInset,
  notch,
}) => {
  const x1 = railInset.left;
  const x2 = Math.max(x1 + 160, width - railInset.right);
  const y1 = railInset.top;
  const y2 = Math.max(y1 + 160, height - railInset.bottom);
  const r = isPortrait ? 44 : 68;

  const railPath = useMemo(
    () => buildNotchedStadiumPath(x1, y1, x2, y2, r, notch.width, notch.depth),
    [x1, y1, x2, y2, r, notch.width, notch.depth],
  );

  // Brass collar mounting studs placed mathematically ON the rail perimeter!
  const brassPins = useMemo(() => {
    const cx = (x1 + x2) * 0.5;
    const halfN = notch.width * 0.5;
    const pins: Array<[number, number]> = [
      // Top segments left & right of U-notch
      [x1 + (cx - halfN - x1) * 0.48, y1],
      [cx + halfN + (x2 - (cx + halfN)) * 0.52, y1],
      // Notch lower corners
      [cx - halfN + 22, y1 + notch.depth],
      [cx + halfN - 22, y1 + notch.depth],
      // Right vertical rail
      [x2, y1 + (y2 - y1) * 0.27],
      [x2, y1 + (y2 - y1) * 0.50],
      [x2, y1 + (y2 - y1) * 0.73],
      // Left vertical rail
      [x1, y1 + (y2 - y1) * 0.27],
      [x1, y1 + (y2 - y1) * 0.50],
      [x1, y1 + (y2 - y1) * 0.73],
      // Bottom horizontal rail
      [x1 + (x2 - x1) * 0.20, y2],
      [x1 + (x2 - x1) * 0.39, y2],
      [x1 + (x2 - x1) * 0.61, y2],
      [x1 + (x2 - x1) * 0.80, y2],
    ];
    return pins;
  }, [x1, x2, y1, y2, notch.width, notch.depth]);

  const shellStroke = isPortrait ? 20 : 30;
  const grooveStroke = isPortrait ? 12 : 18;
  const brassBaseStroke = isPortrait ? 4.8 : 6.4;
  const brassMidStroke = isPortrait ? 3.5 : 4.8;
  const brassGlintStroke = isPortrait ? 1.3 : 1.8;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 2,
      }}
      aria-hidden="true"
    >
      <defs>
        <clipPath id="cromma-felt-clip">
          <path d={railPath} />
        </clipPath>

        {/* Grounded Architectural Studio Shadow */}
        <filter id="table-drop-shadow" x="-10%" y="-10%" width="120%" height="125%">
          <feDropShadow dx="0" dy="14" stdDeviation="15" floodColor="#231B10" floodOpacity="0.16" />
          <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#231B10" floodOpacity="0.10" />
        </filter>

        {/* Molded Ivory Ceramic Bevel Gradient */}
        <linearGradient id="ceramic-shell-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="48%" stopColor="#F5F2EB" />
          <stop offset="100%" stopColor="#DFD9CC" />
        </linearGradient>

        {/* Deep Pewter Track Channel */}
        <linearGradient id="pewter-groove-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#857D70" />
          <stop offset="50%" stopColor="#A9A193" />
          <stop offset="100%" stopColor="#948C7E" />
        </linearGradient>

        {/* Warm Porcelain Radial Table Shading */}
        <radialGradient id="porcelain-felt-grad" cx="50%" cy="46%" r="62%">
          <stop offset="0%" stopColor="#F6F3EC" />
          <stop offset="68%" stopColor="#EDE8DE" />
          <stop offset="100%" stopColor="#DDD6C8" />
        </radialGradient>

        {/* Rich Multi-Scale Voronoi Ceramic Glaze Crazing Pattern */}
        <pattern id="voronoi-crackle" width="320" height="320" patternUnits="userSpaceOnUse">
          {/* Primary Organic Porcelain Crazing Veins */}
          <g fill="none" stroke="#C9C0B0" strokeWidth="0.85" opacity="0.58" strokeLinejoin="round">
            <path d="M0 54 L44 38 L92 64 L148 28 L208 58 L272 22 L320 54" />
            <path d="M44 38 L36 112 L84 156 L138 118 L92 64" />
            <path d="M148 28 L178 96 L234 128 L208 58" />
            <path d="M272 22 L294 94 L234 128" />
            <path d="M0 144 L36 112 M294 94 L320 144" />
            <path d="M84 156 L58 224 L118 268 L174 226 L138 118" />
            <path d="M178 96 L138 118 M174 226 L246 212 L234 128" />
            <path d="M246 212 L298 258 L320 232 M0 232 L58 224" />
            <path d="M58 224 L32 302 L86 320 M118 268 L142 320 M174 226 L214 294 L264 320 M298 258 L264 320" />
            <path d="M32 0 L44 38 M142 0 L148 28 M264 0 L272 22" />
          </g>
          {/* Secondary Hairline Micro-Fractures */}
          <g fill="none" stroke="#D5CCB9" strokeWidth="0.45" opacity="0.52">
            <path d="M92 64 L114 94 L138 118" />
            <path d="M178 96 L206 94 L234 128" />
            <path d="M58 224 L98 202 L138 118" />
            <path d="M174 226 L202 184 L234 128" />
            <path d="M118 268 L168 278 L214 294" />
            <path d="M246 212 L280 176 L294 94" />
          </g>
        </pattern>

        {/* Subtle Inner Felt Ambient Occlusion */}
        <filter id="felt-ao">
          <feGaussianBlur stdDeviation="12" />
        </filter>
      </defs>

      {/* Layer 1: Outer Molded Ivory Ceramic Shell + Grounded Studio Shadow */}
      <g filter="url(#table-drop-shadow)">
        <path
          d={railPath}
          fill="#EDE8DE"
          stroke="#C8C1B3"
          strokeWidth={shellStroke + 3}
          strokeLinejoin="round"
        />
        <path
          d={railPath}
          fill="#EDE8DE"
          stroke="url(#ceramic-shell-grad)"
          strokeWidth={shellStroke}
          strokeLinejoin="round"
        />
      </g>

      {/* Layer 2: Clipped Crackled Porcelain Tabletop Felt + Soft Inner Vignette */}
      <g clipPath="url(#cromma-felt-clip)">
        <rect x={0} y={0} width={width} height={height} fill="url(#porcelain-felt-grad)" />
        <rect x={0} y={0} width={width} height={height} fill="url(#voronoi-crackle)" />
        {/* Deep Soft Perimeter Ambient Occlusion Inside Felt */}
        <path
          d={railPath}
          fill="none"
          stroke="rgba(48, 38, 22, 0.24)"
          strokeWidth={isPortrait ? 20 : 28}
          filter="url(#felt-ao)"
        />
      </g>

      {/* Layer 3: Inner Ceramic Step Lip */}
      <path
        d={railPath}
        fill="none"
        stroke="#FAF8F2"
        strokeWidth={grooveStroke + 5}
        strokeLinejoin="round"
        opacity="0.85"
      />

      {/* Layer 4: Deep Recessed Pewter Track Channel */}
      <path
        d={railPath}
        fill="none"
        stroke="#736B5E"
        strokeWidth={grooveStroke + 1.5}
        strokeLinejoin="round"
      />
      <path
        d={railPath}
        fill="none"
        stroke="url(#pewter-groove-grad)"
        strokeWidth={grooveStroke - 1}
        strokeLinejoin="round"
      />

      {/* Layer 5: Cylindrical Triple-Stroke Specular Brushed-Brass Tubular Rail */}
      <path
        d={railPath}
        fill="none"
        stroke="#6E5321"
        strokeWidth={brassBaseStroke}
        strokeLinejoin="round"
      />
      <path
        d={railPath}
        fill="none"
        stroke="#C59D45"
        strokeWidth={brassMidStroke}
        strokeLinejoin="round"
      />
      <path
        d={railPath}
        fill="none"
        stroke="#F6E3A1"
        strokeWidth={brassGlintStroke}
        strokeLinejoin="round"
        transform="translate(0, -0.9)"
        opacity="0.88"
      />

      {/* Layer 6: Machined Brass Rail Collar Pins / Mounting Studs */}
      {brassPins.map(([px, py], i) => (
        <g key={i} transform={`translate(${px}, ${py})`}>
          <circle r={isPortrait ? 4.2 : 5.2} fill="#82652B" />
          <circle r={isPortrait ? 3.2 : 4.0} fill="#D4AE57" />
          <circle cx={-0.9} cy={-0.9} r={isPortrait ? 1.2 : 1.5} fill="#FCF0C2" />
        </g>
      ))}
    </svg>
  );
};
