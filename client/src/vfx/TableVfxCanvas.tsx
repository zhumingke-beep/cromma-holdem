import React, { useEffect, useRef } from 'react';
import type { TableVfxEvent } from '@cromma-holdem/shared';
import { mechAudio } from '../audio/mechSynth';

export interface TableGeometry {
  width: number;
  height: number;
  isPortrait: boolean;
  dealerBayTop: number;                   // Hard upper Y ceiling — arm NEVER crosses above this!
  dealerOrigin: { x: number; y: number }; // Robotic arm shoulder planetary turntable pivot
  dealerPark: { x: number; y: number };   // Idle folded horizontal rest position inside bay
  shoeExit: { x: number; y: number };     // Card shoe exit slit
  centerPot: { x: number; y: number };    // Center collected pot position
  boardSlots: Array<{ x: number; y: number }>;
  boardCardW: number;
  seatCenters: Array<{ x: number; y: number }>;
  seatCardSpots: Array<{ x: number; y: number }>;
  seatBetSpots: Array<{ x: number; y: number }>;
  receiptBox: { x: number; y: number; w: number; h: number };
}

interface TableVfxCanvasProps {
  geometry: TableGeometry;
  events: TableVfxEvent[];
  onReceiptBurnProgress?: (progress: number) => void;
}

interface FlyingChip {
  color: 'red' | 'blue';
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  t: number;
  duration: number;
  delay: number;
  ribbon: boolean;
  sparkleOnLand: boolean;
  landed: boolean;
  phase2?: { x1: number; y1: number; duration: number };
}

interface FlyingCard {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  duration: number;
  delay: number;
  isBoard: boolean;
  carriedByArm: boolean;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'ember' | 'star' | 'bolt' | 'ash';
}

interface ActiveLaserMuck {
  seatIndex: number;
  targetX: number;
  targetY: number;
  t: number;
  duration: number;
}

interface ActiveReceiptBurn {
  t: number;
  duration: number;
}

interface CheckRipple {
  x: number;
  y: number;
  t: number;
  delay: number;
  duration: number;
  color: string;
  maxRadius: number;
}

// Tightly Collimated 5-Filament Prismatic Optical Beam (1:1 CrommaCode spectrum)
const PRISM_LASER_FILAMENTS = [
  { color: '#286CBC', width: 5.2, alpha: 0.55, offset: -3.6 },
  { color: '#42D6F5', width: 3.4, alpha: 0.72, offset: -1.8 },
  { color: '#E17FA4', width: 5.0, alpha: 0.60, offset: 3.4 },
  { color: '#F0BC44', width: 3.6, alpha: 0.85, offset: 1.5 },
  { color: '#FFFDE6', width: 2.3, alpha: 1.00, offset: 0 },
];

const RIBBON_COLORS = [
  'rgba(240, 138, 176, 0.58)',
  'rgba(208, 228, 102, 0.54)',
  'rgba(66, 206, 242, 0.58)',
];

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function quadBezier(p0: number, c: number, p1: number, t: number): number {
  const u = 1 - t;
  return u * u * p0 + 2 * u * t * c + t * t * p1;
}

/**
 * Exact Law-of-Cosines 2-Link Analytical IK that ALWAYS picks the lower (+Y, table-facing) elbow,
 * clamped strictly below `minElbowY` so the mechanical arm NEVER pokes upward into `总筹码`!
 */
function solveDownwardArmIK(
  ox: number,
  oy: number,
  tx: number,
  ty: number,
  l1: number,
  l2: number,
  minElbowY: number,
): { ex: number; ey: number; hx: number; hy: number } {
  const dx = tx - ox;
  const dy = ty - oy;
  const rawDist = Math.hypot(dx, dy);
  const maxReach = l1 + l2 - 2;
  const minReach = Math.abs(l1 - l2) + 4;
  const dist = Math.max(minReach, Math.min(maxReach, rawDist));

  const scale = rawDist > 0.001 ? dist / rawDist : 1;
  const hx = ox + dx * scale;
  const hy = oy + dy * scale;

  const baseAngle = Math.atan2(hy - oy, hx - ox);
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
  const alpha = Math.acos(cosA);

  // Two exact circle-intersection elbow candidates
  const a1 = baseAngle + alpha;
  const a2 = baseAngle - alpha;
  const e1 = { ex: ox + Math.cos(a1) * l1, ey: oy + Math.sin(a1) * l1 };
  const e2 = { ex: ox + Math.cos(a2) * l1, ey: oy + Math.sin(a2) * l1 };

  // ALWAYS select the candidate with larger Y (bends downward over the felt, never up over odometer!)
  const chosen = e1.ey >= e2.ey ? e1 : e2;
  return {
    ex: chosen.ex,
    ey: Math.max(minElbowY, chosen.ey),
    hx,
    hy: Math.max(minElbowY, hy),
  };
}

/** Organic multi-harmonic molten wave offset matching ThermalReceipt's SVG burn contour */
export function receiptWaveOffset(xNorm: number, prog: number): number {
  return (
    Math.sin(xNorm * Math.PI * 3.2 + prog * 5.0) * 14 +
    Math.cos(xNorm * Math.PI * 6.5 - prog * 3.8) * 7 +
    Math.sin(xNorm * Math.PI * 11.0 + prog * 9.0) * 3.5
  );
}

export const TableVfxCanvas: React.FC<TableVfxCanvasProps> = ({
  geometry,
  events,
  onReceiptBurnProgress,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const geoRef = useRef<TableGeometry>(geometry);
  geoRef.current = geometry;

  const processedSeqRef = useRef<number>(0);
  const chipsRef = useRef<FlyingChip[]>([]);
  const cardsRef = useRef<FlyingCard[]>([]);
  const sparksRef = useRef<SparkParticle[]>([]);
  const ripplesRef = useRef<CheckRipple[]>([]);
  const laserQueueRef = useRef<ActiveLaserMuck[]>([]);
  const receiptBurnRef = useRef<ActiveReceiptBurn | null>(null);
  const armPosRef = useRef<{ x: number; y: number }>({
    x: geometry.dealerPark.x,
    y: geometry.dealerPark.y,
  });
  const gearPhaseRef = useRef<number>(0);
  const burnCbRef = useRef(onReceiptBurnProgress);
  burnCbRef.current = onReceiptBurnProgress;

  // Keep parked arm synced if viewport resizes while idle
  useEffect(() => {
    if (!receiptBurnRef.current && laserQueueRef.current.length === 0 && cardsRef.current.length === 0) {
      armPosRef.current = { x: geometry.dealerPark.x, y: geometry.dealerPark.y };
    }
  }, [geometry.dealerPark.x, geometry.dealerPark.y]);

  // Ingest timed VFX events from PresentationDirector
  useEffect(() => {
    const g = geoRef.current;
    const newEvents = events.filter((e) => e.seq > processedSeqRef.current);
    if (newEvents.length === 0) return;

    for (const ev of newEvents) {
      processedSeqRef.current = ev.seq;

      switch (ev.type) {
        case 'blind_posted':
        case 'player_action': {
          const seatIdx = ev.seatIndex ?? 0;
          const amount = ev.amount ?? 0;
          if (amount <= 0) {
            if (ev.kind === 'check') {
              const spot = g.seatBetSpots[seatIdx] ?? g.seatCenters[seatIdx] ?? g.centerPot;
              // Double tactile tabletop porcelain ripple matching "tok-tok" knuckle knock!
              ripplesRef.current.push(
                { x: spot.x, y: spot.y, t: 0, delay: 0, duration: 0.44, color: '#CAA046', maxRadius: 34 },
                { x: spot.x, y: spot.y, t: 0, delay: 0.115, duration: 0.44, color: '#9D8E75', maxRadius: 28 },
              );
            }
            break;
          }
          const from = g.seatCenters[seatIdx] ?? g.centerPot;
          const to = g.seatBetSpots[seatIdx] ?? g.centerPot;
          const isAllIn = Boolean(ev.isAllIn);

          if (isAllIn) {
            // Volcanic 3D Casino Chip Eruption + Hydraulic Bass Impact + Crimson Shockwave!
            mechAudio.playAllInImpact();
            ripplesRef.current.push({
              x: from.x,
              y: from.y,
              t: 0,
              delay: 0,
              duration: 0.58,
              color: '#EE2627',
              maxRadius: 72,
            });
            const totalChips = Math.min(86, Math.max(58, Math.floor(amount / 16)));
            const redRatio = Math.min(0.86, Math.max(0.58, amount / (amount + 100)));
            for (let i = 0; i < totalChips; i++) {
              const ang = Math.random() * Math.PI * 2;
              const radius = 36 + Math.random() * Math.min(g.width * 0.30, 250);
              const scatterX = Math.max(46, Math.min(g.width - 46, to.x + Math.cos(ang) * radius));
              const scatterY = Math.max(
                g.dealerBayTop + 60,
                Math.min(g.height - 70, to.y + Math.sin(ang) * radius * 0.65),
              );
              const colIdx = i % 8;
              const rowIdx = Math.floor(i / 8);
              const stackX = to.x + (colIdx - 3.5) * (g.isPortrait ? 14 : 22) + (Math.random() - 0.5) * 6;
              const stackY = to.y - rowIdx * 4.2 + (Math.random() - 0.5) * 5;
              chipsRef.current.push({
                color: Math.random() < redRatio ? 'red' : 'blue',
                x0: from.x,
                y0: from.y,
                cx: (from.x + scatterX) * 0.5 + (Math.random() - 0.5) * 70,
                cy: Math.min(from.y, scatterY) - 48 - Math.random() * 54,
                x1: scatterX,
                y1: scatterY,
                t: 0,
                duration: 0.40 + Math.random() * 0.22,
                delay: Math.random() * 0.16,
                ribbon: i < 14,
                sparkleOnLand: i < 12,
                landed: false,
                phase2: {
                  x1: stackX,
                  y1: stackY,
                  duration: 0.46 + Math.random() * 0.18,
                },
              });
            }
          } else {
            // Crisp Standard Bet / Call / Raise + Prismatic Silk Ribbons + Starburst Sparkle
            const chipCount = Math.min(10, Math.max(1, Math.ceil(amount / 20)));
            mechAudio.playChipClink(Math.min(4, chipCount));
            const redCount = Math.floor(amount / 25);
            for (let i = 0; i < chipCount; i++) {
              const color: 'red' | 'blue' = i < redCount ? 'red' : 'blue';
              chipsRef.current.push({
                color,
                x0: from.x,
                y0: from.y,
                cx: (from.x + to.x) * 0.5 + (Math.random() - 0.5) * 26,
                cy: Math.min(from.y, to.y) - 32,
                x1: to.x + (Math.random() - 0.5) * 14,
                y1: to.y + (Math.random() - 0.5) * 8,
                t: 0,
                duration: 0.32 + i * 0.02,
                delay: i * 0.022,
                ribbon: i < 3,
                sparkleOnLand: i === 0,
                landed: false,
              });
            }
          }
          break;
        }

        case 'hole_cards_dealt': {
          const seats = ev.seatIndices ?? [];
          seats.forEach((seatIdx, i) => {
            const target = g.seatCardSpots[seatIdx] ?? g.seatCenters[seatIdx] ?? g.centerPot;
            for (let c = 0; c < 2; c++) {
              const delay = (c * seats.length + i) * 0.042;
              mechAudio.playCardDeal(delay);
              cardsRef.current.push({
                x0: g.shoeExit.x,
                y0: g.shoeExit.y,
                x1: target.x + (c === 0 ? -9 : 9),
                y1: target.y,
                t: 0,
                duration: 0.30,
                delay,
                isBoard: false,
                carriedByArm: i === 0 && c === 0,
              });
            }
          });
          break;
        }

        case 'board_dealt': {
          const cards = ev.cards ?? [];
          const start = ev.startIndex ?? 0;
          cards.forEach((_, idx) => {
            const slot = g.boardSlots[start + idx] ?? g.centerPot;
            const delay = idx * 0.28;
            mechAudio.playCardDeal(delay);
            cardsRef.current.push({
              x0: g.shoeExit.x,
              y0: g.shoeExit.y,
              x1: slot.x,
              y1: slot.y,
              t: 0,
              duration: 0.30,
              delay,
              isBoard: true,
              carriedByArm: true,
            });
          });
          break;
        }

        case 'player_fold_laser': {
          const seatIdx = ev.seatIndex ?? 0;
          const target = g.seatCardSpots[seatIdx] ?? g.seatCenters[seatIdx] ?? g.centerPot;
          mechAudio.playLaserBurn(0.68);
          laserQueueRef.current.push({
            seatIndex: seatIdx,
            targetX: target.x,
            targetY: target.y,
            t: 0,
            duration: 0.72,
          });
          break;
        }

        case 'chips_to_pot': {
          const sources = ev.fromSeats ?? [];
          const totalSwept = sources.reduce((s, x) => s + x.amount, 0);
          const isHugeWave = totalSwept >= 300;
          mechAudio.playPotSweep(isHugeWave);
          for (const src of sources) {
            const from = g.seatBetSpots[src.seatIndex] ?? g.seatCenters[src.seatIndex] ?? g.centerPot;
            const cnt = isHugeWave
              ? Math.min(54, Math.max(8, Math.floor(src.amount / 30)))
              : Math.min(8, Math.max(2, Math.ceil(src.amount / 18)));
            for (let i = 0; i < cnt; i++) {
              // Huge All-In sweeps billow high across the upper felt just like ref_allin_laser.png!
              const billowY = isHugeWave
                ? Math.min(from.y, g.centerPot.y) - 95 - Math.random() * 145
                : Math.min(from.y, g.centerPot.y) - 42;
              const billowX =
                (from.x + g.centerPot.x) * 0.5 +
                (isHugeWave ? (Math.random() - 0.5) * g.width * 0.58 : (Math.random() - 0.5) * 40);
              chipsRef.current.push({
                color: src.amount >= 25 && i % 4 !== 0 ? 'red' : 'blue',
                x0: from.x + (Math.random() - 0.5) * 24,
                y0: from.y + (Math.random() - 0.5) * 14,
                cx: billowX,
                cy: billowY,
                x1: g.centerPot.x + (Math.random() - 0.5) * 28,
                y1: g.centerPot.y + (Math.random() - 0.5) * 10,
                t: 0,
                duration: isHugeWave ? 0.62 + Math.random() * 0.24 : 0.42 + Math.random() * 0.12,
                delay: Math.random() * (isHugeWave ? 0.18 : 0.06),
                ribbon: i < 2,
                sparkleOnLand: i === 0,
                landed: false,
              });
            }
          }
          break;
        }

        case 'showdown_reveal': {
          const winners = ev.winnerSeats ?? [];
          if (winners.length > 0) {
            mechAudio.playPotSweep(true);
            for (const wIdx of winners) {
              const target = g.seatCenters[wIdx] ?? g.centerPot;
              const chipCount = Math.max(10, Math.floor(22 / winners.length));
              for (let i = 0; i < chipCount; i++) {
                chipsRef.current.push({
                  color: i % 3 === 0 ? 'blue' : 'red',
                  x0: g.centerPot.x + (Math.random() - 0.5) * 32,
                  y0: g.centerPot.y + (Math.random() - 0.5) * 14,
                  cx: (g.centerPot.x + target.x) * 0.5 + (Math.random() - 0.5) * 60,
                  cy: Math.min(g.centerPot.y, target.y) - 44 - Math.random() * 48,
                  x1: target.x + (Math.random() - 0.5) * 18,
                  y1: target.y + (Math.random() - 0.5) * 12,
                  t: 0,
                  duration: 0.54 + Math.random() * 0.16,
                  delay: 0.16 + i * 0.018,
                  ribbon: i < 4,
                  sparkleOnLand: i < 5,
                  landed: false,
                });
              }
              ripplesRef.current.push({
                x: target.x,
                y: target.y,
                t: 0,
                delay: 0.65,
                duration: 0.62,
                color: '#E5AE32',
                maxRadius: 68,
              });
            }
          }
          break;
        }

        case 'receipt_ready': {
          mechAudio.playReceiptPrint();
          cardsRef.current = [];
          burnCbRef.current?.(0);
          // Fold-win celebratory chip sweep to winner!
          const foldWinners = ev.winnerSeats ?? [];
          if (foldWinners.length > 0) {
            mechAudio.playPotSweep(false);
            for (const wIdx of foldWinners) {
              const target = g.seatCenters[wIdx] ?? g.centerPot;
              for (let i = 0; i < 10; i++) {
                chipsRef.current.push({
                  color: i % 3 === 0 ? 'blue' : 'red',
                  x0: g.centerPot.x + (Math.random() - 0.5) * 20,
                  y0: g.centerPot.y + (Math.random() - 0.5) * 10,
                  cx: (g.centerPot.x + target.x) * 0.5 + (Math.random() - 0.5) * 40,
                  cy: Math.min(g.centerPot.y, target.y) - 34,
                  x1: target.x,
                  y1: target.y,
                  t: 0,
                  duration: 0.44 + i * 0.015,
                  delay: i * 0.016,
                  ribbon: i < 2,
                  sparkleOnLand: i < 3,
                  landed: false,
                });
              }
            }
          }
          break;
        }

        case 'receipt_burn': {
          mechAudio.playLaserBurn(1.60);
          receiptBurnRef.current = { t: 0, duration: 1.60 };
          break;
        }
      }
    }
  }, [events]);

  // 60fps Master Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const spawnBurst = (x: number, y: number, count: number, kind: SparkParticle['kind']) => {
      const palette =
        kind === 'star'
          ? ['#FFF6C4', '#F8BA32', '#F08DB2', '#46CBEF', '#7BE397']
          : kind === 'bolt'
            ? ['#B98CFF', '#E8D0FF', '#FFFFFF']
            : kind === 'ash'
              ? ['#3B2D1E', '#6E5035', '#A8743B']
              : ['#FFAA2B', '#FF5C1A', '#FFE8A6', '#EAB847'];

      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd =
          kind === 'ember' ? 35 + Math.random() * 105 : kind === 'ash' ? 16 + Math.random() * 44 : 50 + Math.random() * 120;
        sparksRef.current.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (kind === 'ember' || kind === 'ash' ? 50 : 12),
          size: kind === 'star' ? 3.5 + Math.random() * 3.8 : 1.8 + Math.random() * 2.8,
          color: palette[Math.floor(Math.random() * palette.length)]!,
          life: 0,
          maxLife: kind === 'ember' || kind === 'ash' ? 0.50 + Math.random() * 0.48 : 0.28 + Math.random() * 0.22,
          kind,
        });
      }
    };

    /** Chunky 3D-Extruded Casino Clay Chip (30×19px, bold radial stripes, recessed center ring!) */
    const drawChunky3DChip = (ctx: CanvasRenderingContext2D, x: number, y: number, color: 'red' | 'blue', scale = 1) => {
      const accent = color === 'red' ? '#D6322F' : '#2669BC';
      const darkRim = color === 'red' ? '#8E1A18' : '#18447C';
      const rx = 14.5 * scale;
      const ry = 8.4 * scale;
      const thick = 4.4 * scale;

      ctx.save();
      ctx.translate(x, y);
      // Soft grounded drop shadow
      ctx.fillStyle = 'rgba(26, 20, 10, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, thick + 3.2 * scale, rx * 1.04, ry * 0.96, 0, 0, Math.PI * 2);
      ctx.fill();

      // Chunky 3D extruded cylindrical side wall
      ctx.fillStyle = darkRim;
      ctx.beginPath();
      ctx.ellipse(0, thick, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-rx, 0, rx * 2, thick);

      // Alternating ivory side-edge inlays on cylinder rim
      ctx.fillStyle = '#EDE6D8';
      ctx.fillRect(-rx * 0.65, thick * 0.15, rx * 0.26, thick * 0.82);
      ctx.fillRect(rx * 0.39, thick * 0.15, rx * 0.26, thick * 0.82);

      // Top ivory clay face
      ctx.fillStyle = '#FCF7EC';
      ctx.strokeStyle = '#C5BDB0';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 6 Bold Casino Radial Stripe Blocks
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.4 * scale;
      ctx.lineCap = 'butt';
      for (let s = 0; s < 6; s++) {
        const a = (s * Math.PI) / 3 + 0.25;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rx * 0.68, Math.sin(a) * ry * 0.68);
        ctx.lineTo(Math.cos(a) * rx * 0.98, Math.sin(a) * ry * 0.98);
        ctx.stroke();
      }

      // Inner recessed medallion ring
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.0;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.58, ry * 0.58, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#F3ECE0';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.42, ry * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    /** Full-size Honey-Gold Guilloché Card Back (for suction dealing AND top-down laser burn!) */
    const drawGoldenCardBack = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      w: number,
      h: number,
      tilt = 0,
      scaleX = 1,
      burnTopRatio = 0,
    ) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tilt);
      ctx.scale(scaleX, 1);

      if (burnTopRatio > 0) {
        const cutY = -h / 2 + h * burnTopRatio;
        // Clip remaining lower portion with organic molten wave
        ctx.beginPath();
        ctx.moveTo(-w / 2 - 4, h / 2 + 4);
        ctx.lineTo(-w / 2 - 4, cutY);
        for (let i = 0; i <= 10; i++) {
          const px = -w / 2 + (w * i) / 10;
          const wy = cutY + Math.sin(i * 1.4 + burnTopRatio * 12) * 3.5;
          ctx.lineTo(px, wy);
        }
        ctx.lineTo(w / 2 + 4, h / 2 + 4);
        ctx.closePath();
        ctx.clip();
      }

      // Grounded elevated shadow
      ctx.fillStyle = 'rgba(26, 20, 10, 0.24)';
      ctx.beginPath();
      ctx.roundRect(-w / 2 + 5, -h / 2 + 9, w, h, 7);
      ctx.fill();

      // Ivory outer border
      ctx.fillStyle = '#FFFDF8';
      ctx.strokeStyle = '#C5AE79';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 7);
      ctx.fill();
      ctx.stroke();

      // Honey-gold inner field
      const grad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
      grad.addColorStop(0, '#F3C86A');
      grad.addColorStop(0.55, '#EBB751');
      grad.addColorStop(1, '#DC9D33');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-w / 2 + 3.5, -h / 2 + 3.5, w - 7, h - 7, 4.5);
      ctx.fill();

      // Fine double gold filigree frame + central medallion
      ctx.strokeStyle = '#FCE8B9';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(-w / 2 + 6.5, -h / 2 + 6.5, w - 13, h - 13);
      ctx.strokeStyle = 'rgba(185, 125, 26, 0.72)';
      ctx.lineWidth = 0.85;
      ctx.strokeRect(-w / 2 + 9.5, -h / 2 + 9.5, w - 19, h - 19);
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.22, h * 0.22, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#FCE8B9';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Molten incandescent top edge if burning!
      if (burnTopRatio > 0 && burnTopRatio < 0.98) {
        const cutY = -h / 2 + h * burnTopRatio;
        const glowGrad = ctx.createLinearGradient(0, cutY - 3, 0, cutY + 14);
        glowGrad.addColorStop(0, 'rgba(255, 248, 200, 0.98)');
        glowGrad.addColorStop(0.32, 'rgba(255, 118, 22, 0.92)');
        glowGrad.addColorStop(1, 'rgba(255, 140, 20, 0)');
        ctx.fillStyle = glowGrad;
        ctx.fillRect(-w / 2 - 2, cutY - 3, w + 4, 17);
      }

      ctx.restore();
    };

    /** Tightly Collimated 5-Filament Prismatic Optical Laser Beam + Starburst Plasma Impact */
    const drawPrismaticLaser = (
      ctx: CanvasRenderingContext2D,
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      intensity: number,
    ) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const tNow = performance.now() * 0.045;

      ctx.save();
      ctx.lineCap = 'round';
      for (const f of PRISM_LASER_FILAMENTS) {
        const wobble = Math.sin(tNow + f.offset) * 0.7;
        ctx.strokeStyle = f.color;
        ctx.globalAlpha = f.alpha * intensity;
        ctx.lineWidth = f.width;
        ctx.beginPath();
        ctx.moveTo(x1 + nx * f.offset * 0.25, y1 + ny * f.offset * 0.25);
        ctx.lineTo(x2 + nx * (f.offset + wobble), y2 + ny * (f.offset + wobble));
        ctx.stroke();
      }
      // Intense White-Gold Plasma Flare + Cross Starburst at Contact Point
      const grad = ctx.createRadialGradient(x2, y2, 1, x2, y2, 30 * intensity);
      grad.addColorStop(0, 'rgba(255, 254, 242, 1)');
      grad.addColorStop(0.3, 'rgba(255, 198, 72, 0.85)');
      grad.addColorStop(0.65, 'rgba(230, 120, 165, 0.34)');
      grad.addColorStop(1, 'rgba(230, 120, 165, 0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x2, y2, 30 * intensity, 0, Math.PI * 2);
      ctx.fill();

      // Razor optical lens flare spikes
      ctx.strokeStyle = 'rgba(255, 250, 215, 0.9)';
      ctx.lineWidth = 1.6;
      const spike = 18 + Math.sin(tNow * 2) * 5;
      ctx.beginPath();
      ctx.moveTo(x2 - spike, y2); ctx.lineTo(x2 + spike, y2);
      ctx.moveTo(x2, y2 - spike * 0.75); ctx.lineTo(x2, y2 + spike * 0.75);
      ctx.stroke();
      ctx.restore();
    };

    /**
     * CAD-Engineered 3-Link Ceramic Truss Robotic Dealer Arm (1:1 CrommaCode Machine Scale!)
     * - 36px Planetary Rotary Turntable with radial screws
     * - Chunky 30px Sculpted Upper Truss Boom + parallel hydraulic linkage rod
     * - 26px Involute Spur-Gear Elbow Drum
     * - Tapered Twin-Spar Ribbed Forearm with dark-pewter triangular weight-relief cutouts
     * - Multi-ring Optical Suction & Prismatic Laser Turret
     */
    const drawCadRoboticArm = (
      ctx: CanvasRenderingContext2D,
      ox: number,
      oy: number,
      hx: number,
      hy: number,
      gearAngle: number,
      isFiringLaser: boolean,
      armActive: boolean,
      minElbowY: number,
      compactScale: number,
    ) => {
      const l1 = armActive
        ? Math.min(148, Math.max(82, geoRef.current.height * 0.175)) * compactScale
        : 58 * compactScale;
      const l2 = armActive
        ? Math.min(138, Math.max(76, geoRef.current.height * 0.165)) * compactScale
        : 56 * compactScale;

      const { ex, ey, hx: tipX, hy: tipY } = solveDownwardArmIK(ox, oy, hx, hy, l1, l2, minElbowY);

      const drawTrussLink = (
        ax: number,
        ay: number,
        bx: number,
        by: number,
        wStart: number,
        wEnd: number,
        withHydraulic: boolean,
      ) => {
        const ang = Math.atan2(by - ay, bx - ax);
        const len = Math.max(12, Math.hypot(bx - ax, by - ay));
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);

        // Grounded soft directional drop shadow on felt/cards beneath
        ctx.save();
        ctx.shadowColor = 'rgba(26, 20, 10, 0.22)';
        ctx.shadowBlur = 11;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 8;

        // Tapered Industrial Molded Ceramic Body
        const bodyGrad = ctx.createLinearGradient(0, -wStart * 0.5, 0, wStart * 0.5);
        bodyGrad.addColorStop(0, '#FFFFFF');
        bodyGrad.addColorStop(0.45, '#F5F2EB');
        bodyGrad.addColorStop(0.85, '#E4DED2');
        bodyGrad.addColorStop(1, '#CFC8BA');
        ctx.fillStyle = bodyGrad;
        ctx.strokeStyle = '#8F877A';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.moveTo(0, -wStart * 0.5);
        ctx.lineTo(len, -wEnd * 0.5);
        ctx.arc(len, 0, wEnd * 0.5, -Math.PI / 2, Math.PI / 2);
        ctx.lineTo(0, wStart * 0.5);
        ctx.arc(0, 0, wStart * 0.5, Math.PI / 2, -Math.PI / 2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Crisp technical CAD outline
        ctx.strokeStyle = '#978F82';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(0, -wStart * 0.5);
        ctx.lineTo(len, -wEnd * 0.5);
        ctx.arc(len, 0, wEnd * 0.5, -Math.PI / 2, Math.PI / 2);
        ctx.lineTo(0, wStart * 0.5);
        ctx.arc(0, 0, wStart * 0.5, Math.PI / 2, -Math.PI / 2);
        ctx.closePath();
        ctx.stroke();

        // Chamfered twin-spar side rails + recessed dark-pewter triangular weight-relief cutouts!
        const bays = Math.max(2, Math.floor(len / (24 * compactScale)));
        const padL = wStart * 0.48;
        const padR = wEnd * 0.52;
        const usable = Math.max(8, len - padL - padR);
        for (let i = 0; i < bays; i++) {
          const x0 = padL + (usable * i) / bays + 2;
          const x1 = padL + (usable * (i + 1)) / bays - 2;
          if (x1 - x0 < 5) continue;
          const midT = (x0 + x1) * 0.5 / len;
          const halfH = ((wStart + (wEnd - wStart) * midT) * 0.28);
          ctx.fillStyle = '#C9C2B4';
          ctx.strokeStyle = '#A69E90';
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          if (i % 2 === 0) {
            ctx.moveTo(x0, -halfH);
            ctx.lineTo(x1, -halfH);
            ctx.lineTo((x0 + x1) * 0.5, halfH);
          } else {
            ctx.moveTo(x0, halfH);
            ctx.lineTo(x1, halfH);
            ctx.lineTo((x0 + x1) * 0.5, -halfH);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Parallel flanking brushed-steel hydraulic linkage rod (CAD machine realism!)
        if (withHydraulic && len > 28) {
          const rodY = -wStart * 0.5 - 3.2 * compactScale;
          ctx.strokeStyle = '#7E776B';
          ctx.lineWidth = 2.4 * compactScale;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(padL * 0.5, rodY);
          ctx.lineTo(len - padR * 0.4, rodY + 1.5);
          ctx.stroke();
          ctx.strokeStyle = '#F7F4EE';
          ctx.lineWidth = 0.9 * compactScale;
          ctx.beginPath();
          ctx.moveTo(padL * 0.5, rodY - 0.5);
          ctx.lineTo(len - padR * 0.4, rodY + 1.0);
          ctx.stroke();
        }

        ctx.restore();
      };

      const drawSpurGearDrum = (jx: number, jy: number, radius: number, phase: number, isTurntable: boolean) => {
        ctx.save();
        ctx.translate(jx, jy);
        ctx.save();
        ctx.shadowColor = 'rgba(26, 20, 10, 0.2)';
        ctx.shadowBlur = 7;
        ctx.shadowOffsetY = 4;

        // Involute spur gear teeth ring
        ctx.rotate(phase);
        const teeth = isTurntable ? 16 : 12;
        ctx.fillStyle = '#DED8CC';
        ctx.strokeStyle = '#978F82';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        for (let t = 0; t < teeth * 2; t++) {
          const a = (t * Math.PI) / teeth;
          const rOut = t % 2 === 0 ? radius : radius * 0.87;
          const px = Math.cos(a) * rOut;
          const py = Math.sin(a) * rOut;
          if (t === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Inner planetary ceramic drum face
        const drumGrad = ctx.createRadialGradient(-radius * 0.2, -radius * 0.2, 1, 0, 0, radius * 0.78);
        drumGrad.addColorStop(0, '#FFFFFF');
        drumGrad.addColorStop(0.7, '#F2EEE5');
        drumGrad.addColorStop(1, '#D5CEC0');
        ctx.fillStyle = drumGrad;
        ctx.strokeStyle = '#9A9285';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.76, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Concentric bearing ring + radial micro-screw dots
        ctx.strokeStyle = '#BFB8AA';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.52, 0, Math.PI * 2);
        ctx.stroke();

        const bolts = isTurntable ? 8 : 6;
        ctx.fillStyle = '#8F877A';
        for (let b = 0; b < bolts; b++) {
          const a = phase * 0.5 + (b * Math.PI * 2) / bolts;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * radius * 0.62, Math.sin(a) * radius * 0.62, 1.35 * compactScale, 0, Math.PI * 2);
          ctx.fill();
        }

        // Center brushed-brass axle bolt
        ctx.fillStyle = '#CAA046';
        ctx.strokeStyle = '#826323';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      };

      drawTrussLink(ox, oy, ex, ey, 30 * compactScale, 24 * compactScale, true);
      drawTrussLink(ex, ey, tipX, tipY, 23 * compactScale, 15 * compactScale, false);
      drawSpurGearDrum(ox, oy, 19 * compactScale, gearAngle, true);
      drawSpurGearDrum(ex, ey, 14 * compactScale, -gearAngle * 1.5, false);

      // Multi-ring Optical Suction & Prismatic Laser Emitter Turret
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#8F877A';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 11.5 * compactScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#C9C1B2';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 7.6 * compactScale, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = isFiringLaser ? '#FFF3AE' : '#D5CEC0';
      ctx.beginPath();
      ctx.arc(0, 0, 4.6 * compactScale, 0, Math.PI * 2);
      ctx.fill();
      if (isFiringLaser) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 0, 2.2 * compactScale, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      return { tipX, tipY };
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const canvas = canvasRef.current;
      const g = geoRef.current;
      if (canvas && g.width > 0 && g.height > 0) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const bw = Math.round(g.width * dpr);
        const bh = Math.round(g.height * dpr);
        if (canvas.width !== bw || canvas.height !== bh) {
          canvas.width = bw;
          canvas.height = bh;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, g.width, g.height);

          const chipScale = g.isPortrait ? 0.76 : 1.0;
          const armScale = g.isPortrait ? 0.72 : 1.0;

          // 0. Render Tactile Porcelain Tabletop Ripples (Check Knocks / All-In / Winner Pulse)
          const nextRipples: CheckRipple[] = [];
          for (const rp of ripplesRef.current) {
            if (rp.delay > 0) {
              rp.delay -= dt;
              nextRipples.push(rp);
              continue;
            }
            rp.t += dt / rp.duration;
            if (rp.t >= 1) continue;
            const ep = easeOutCubic(rp.t);
            const alpha = (1 - rp.t) * 0.72;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = rp.color;
            ctx.lineWidth = Math.max(1, 2.8 * (1 - rp.t));
            ctx.beginPath();
            ctx.ellipse(rp.x, rp.y, 8 + rp.maxRadius * ep, (8 + rp.maxRadius * ep) * 0.62, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
            nextRipples.push(rp);
          }
          ripplesRef.current = nextRipples;

          // 1. Update & Draw Chunky 3D Flying Chips + Prismatic Silk Ribbons
          const nextChips: FlyingChip[] = [];
          for (const ch of chipsRef.current) {
            if (ch.delay > 0) {
              ch.delay -= dt;
              nextChips.push(ch);
              continue;
            }
            ch.t += dt / ch.duration;
            const p = Math.min(1, ch.t);
            const ep = easeOutCubic(p);
            const x = quadBezier(ch.x0, ch.cx, ch.x1, ep);
            const y = quadBezier(ch.y0, ch.cy, ch.y1, ep);

            if (ch.ribbon && p < 0.92) {
              ctx.save();
              ctx.lineWidth = 2.8;
              ctx.lineCap = 'round';
              RIBBON_COLORS.forEach((col, rIdx) => {
                const offset = (rIdx - 1) * 5.0;
                const tailT = Math.max(0, ep - 0.38);
                const tx = quadBezier(ch.x0, ch.cx + offset, ch.x1, tailT);
                const ty = quadBezier(ch.y0, ch.cy + offset, ch.y1, tailT);
                const midT = (tailT + ep) * 0.5;
                const mx = quadBezier(ch.x0, ch.cx + offset, ch.x1, midT);
                const my = quadBezier(ch.y0, ch.cy + offset, ch.y1, midT);
                ctx.strokeStyle = col;
                ctx.beginPath();
                ctx.moveTo(tx, ty);
                ctx.quadraticCurveTo(mx, my, x + offset * 0.25, y + offset * 0.25);
                ctx.stroke();
              });
              ctx.restore();
            }

            drawChunky3DChip(ctx, x, y, ch.color, chipScale);

            if (p >= 1) {
              if (!ch.landed && ch.sparkleOnLand) {
                ch.landed = true;
                spawnBurst(ch.x1, ch.y1, 10, 'star');
              }
              if (ch.phase2) {
                nextChips.push({
                  color: ch.color,
                  x0: ch.x1,
                  y0: ch.y1,
                  cx: (ch.x1 + ch.phase2.x1) * 0.5 + (Math.random() - 0.5) * 38,
                  cy: (ch.y1 + ch.phase2.y1) * 0.5 - 24,
                  x1: ch.phase2.x1,
                  y1: ch.phase2.y1,
                  t: 0,
                  duration: ch.phase2.duration,
                  delay: 0.06,
                  ribbon: false,
                  sparkleOnLand: false,
                  landed: true,
                });
              }
            } else {
              nextChips.push(ch);
            }
          }
          chipsRef.current = nextChips;

          // 2. Determine Robotic Arm Target (Priority: Receipt Burn > Fold Laser Muck > Board/Hole Suction Deal > Parked Inside Lower Bay)
          let targetX = g.dealerPark.x;
          let targetY = g.dealerPark.y;
          let firingLaser = false;
          let laserEnd: { x: number; y: number } | null = null;
          let armActive = false;

          // Thermal Receipt Organic Molten Laser Incineration!
          if (receiptBurnRef.current) {
            const rb = receiptBurnRef.current;
            rb.t += dt;
            const prog = Math.min(1, rb.t / rb.duration);
            burnCbRef.current?.(prog);
            armActive = true;
            firingLaser = true;
            const sweepNorm = 0.5 + Math.sin(prog * Math.PI * 6.5) * 0.44;
            const sweepX = g.receiptBox.x + g.receiptBox.w * sweepNorm;
            const baseBurnY = g.receiptBox.y + g.receiptBox.h * prog;
            const waveY = baseBurnY + receiptWaveOffset(sweepNorm, prog);
            targetX = g.receiptBox.x + g.receiptBox.w * 0.5 + Math.sin(prog * Math.PI * 4.5) * 38;
            targetY = Math.max(g.dealerOrigin.y + 44, Math.min(g.dealerOrigin.y + 175, waveY - 56));
            laserEnd = { x: sweepX, y: waveY };

            if (Math.random() < 0.85) spawnBurst(sweepX, waveY, 3, 'ember');
            if (Math.random() < 0.32) spawnBurst(sweepX + (Math.random() - 0.5) * 36, waveY, 2, 'ash');
            if (Math.random() < 0.28) spawnBurst(sweepX + (Math.random() - 0.5) * 24, waveY, 1, 'bolt');

            if (prog >= 1) {
              receiptBurnRef.current = null;
            }
          }

          // Active Fold Prismatic Laser Mucks (with full-size dissolving golden cards!)
          const nextLasers: ActiveLaserMuck[] = [];
          for (const lm of laserQueueRef.current) {
            lm.t += dt;
            const prog = Math.min(1, lm.t / lm.duration);
            if (prog < 1) {
              nextLasers.push(lm);
              const cardW = g.isPortrait ? 42 : 66;
              const cardH = Math.round(cardW * 1.42);
              // Draw full-size overlapped golden card pair melting top-down
              drawGoldenCardBack(ctx, lm.targetX - cardW * 0.2, lm.targetY, cardW, cardH, -0.04, 1, prog);
              drawGoldenCardBack(ctx, lm.targetX + cardW * 0.2, lm.targetY, cardW, cardH, 0.04, 1, prog);

              if (!firingLaser) {
                armActive = true;
                firingLaser = true;
                const ang = Math.atan2(lm.targetY - g.dealerOrigin.y, lm.targetX - g.dealerOrigin.x);
                const reach = Math.min(
                  170 * armScale,
                  Math.hypot(lm.targetX - g.dealerOrigin.x, lm.targetY - g.dealerOrigin.y) * 0.48,
                );
                targetX = g.dealerOrigin.x + Math.cos(ang) * reach;
                targetY = Math.max(g.dealerBayTop + 16, g.dealerOrigin.y + Math.sin(ang) * reach);
                const sweepOffset = Math.sin(prog * Math.PI * 4.5) * (cardW * 0.45);
                const burnY = lm.targetY - cardH * 0.5 + cardH * prog;
                laserEnd = { x: lm.targetX + sweepOffset, y: burnY };

                if (Math.random() < 0.78) spawnBurst(lm.targetX + sweepOffset, burnY, 2, 'ember');
                if (Math.random() < 0.25) spawnBurst(lm.targetX, burnY, 1, 'bolt');
              }
            }
          }
          laserQueueRef.current = nextLasers;

          // 3. Flying Cards Physically Carried by Suction Turret (Full Board Card Scale!)
          const nextCards: FlyingCard[] = [];
          for (const fc of cardsRef.current) {
            if (fc.delay > 0) {
              fc.delay -= dt;
              nextCards.push(fc);
              continue;
            }
            fc.t += dt / fc.duration;
            const p = Math.min(1, fc.t);
            const ep = easeInOutQuad(p);
            const x = fc.x0 + (fc.x1 - fc.x0) * ep;
            const y = fc.y0 + (fc.y1 - fc.y0) * ep - Math.sin(ep * Math.PI) * (fc.isBoard ? 24 : 16);

            if (fc.carriedByArm && !firingLaser) {
              armActive = true;
              targetX = x;
              targetY = Math.max(g.dealerBayTop + 18, y);
            }

            const cardW = fc.isBoard ? g.boardCardW : g.isPortrait ? 40 : 62;
            const cardH = Math.round(cardW * 1.42);
            const tilt = (1 - ep) * (fc.isBoard ? -0.22 : 0.16);
            drawGoldenCardBack(ctx, x, y, cardW, cardH, tilt, 1, 0);

            if (p < 1) nextCards.push(fc);
          }
          cardsRef.current = nextCards;

          // Smooth Mechanical Servo Interpolation
          const lerpSpeed = armActive ? 15 : 7.5;
          armPosRef.current.x += (targetX - armPosRef.current.x) * Math.min(1, dt * lerpSpeed);
          armPosRef.current.y += (targetY - armPosRef.current.y) * Math.min(1, dt * lerpSpeed);
          const armVel = Math.hypot(targetX - armPosRef.current.x, targetY - armPosRef.current.y);
          gearPhaseRef.current += dt * (armActive ? 3.5 : armVel * 0.05);

          // 4. Render CAD Robotic Arm + Collimated Prismatic Laser Beam
          const { tipX, tipY } = drawCadRoboticArm(
            ctx,
            g.dealerOrigin.x,
            g.dealerOrigin.y,
            armPosRef.current.x,
            armPosRef.current.y,
            gearPhaseRef.current,
            firingLaser,
            armActive,
            g.dealerBayTop + 12,
            armScale,
          );

          if (firingLaser && laserEnd) {
            drawPrismaticLaser(ctx, tipX, tipY, laserEnd.x, laserEnd.y, 1);
          }

          // 5. Render Sparks, Fiery Embers, Scorched Ash & Violet Micro-Lightning
          const nextSparks: SparkParticle[] = [];
          for (const sp of sparksRef.current) {
            sp.life += dt;
            if (sp.life >= sp.maxLife) continue;
            const alpha = 1 - sp.life / sp.maxLife;
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            if (sp.kind === 'ember' || sp.kind === 'ash') sp.vy -= 48 * dt;
            else sp.vy += 125 * dt;

            ctx.save();
            ctx.globalAlpha = alpha;
            if (sp.kind === 'bolt') {
              ctx.strokeStyle = sp.color;
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.moveTo(sp.x - 7, sp.y - 3);
              ctx.lineTo(sp.x, sp.y + 3);
              ctx.lineTo(sp.x + 8, sp.y - 4);
              ctx.stroke();
            } else if (sp.kind === 'star') {
              ctx.fillStyle = sp.color;
              ctx.translate(sp.x, sp.y);
              ctx.beginPath();
              const s = sp.size;
              ctx.moveTo(0, -s);
              ctx.lineTo(s * 0.3, -s * 0.3);
              ctx.lineTo(s, 0);
              ctx.lineTo(s * 0.3, s * 0.3);
              ctx.lineTo(0, s);
              ctx.lineTo(-s * 0.3, s * 0.3);
              ctx.lineTo(-s, 0);
              ctx.lineTo(-s * 0.3, -s * 0.3);
              ctx.closePath();
              ctx.fill();
            } else {
              ctx.fillStyle = sp.color;
              if (sp.kind === 'ember') {
                ctx.shadowColor = '#FF6600';
                ctx.shadowBlur = 7;
              }
              ctx.beginPath();
              ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
            nextSparks.push(sp);
          }
          sparksRef.current = nextSparks;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 35,
      }}
    />
  );
};
