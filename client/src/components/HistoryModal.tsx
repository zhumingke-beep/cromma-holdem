import React, { useEffect, useState } from 'react';
import { Camera, X } from '@phosphor-icons/react';
import { rankToDisplay, suitToSymbol, type HandReceipt } from '@cromma-holdem/shared';
import { mechAudio } from '../audio/mechSynth';
import { PlayingCard } from './PlayingCard';
import { ThermalReceipt } from './ThermalReceipt';

interface HistoryModalProps {
  receipts: HandReceipt[];
  heroPlayerId: string;
  onClose: () => void;
}

/** Renders a clean high-DPI PNG image of the selected Thermal Receipt for instant save/share! */
function exportReceiptPng(receipt: HandReceipt): void {
  const scale = 2;
  const w = 400;
  const h = 360 + receipt.ledger.length * 26 + receipt.winners.length * 46;
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(scale, scale);
  ctx.fillStyle = '#F7F4EE';
  ctx.fillRect(0, 0, w, h);

  // Paper card
  ctx.fillStyle = '#FFFDFB';
  ctx.strokeStyle = '#DDD6C9';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(18, 18, w - 36, h - 36, 12);
  ctx.fill();
  ctx.stroke();

  // Header
  ctx.fillStyle = '#1A150F';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`#${String(receipt.handNumber).padStart(3, '0')}   ${receipt.blinds[0]}/${receipt.blinds[1]}`, 36, 48);
  ctx.fillStyle = '#B88424';
  ctx.textAlign = 'right';
  ctx.fillText(`POT ${receipt.pot.toLocaleString('en-US')}`, w - 36, 48);
  ctx.textAlign = 'left';

  // Dashed divider
  ctx.strokeStyle = '#DCD5C8';
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(34, 60);
  ctx.lineTo(w - 34, 60);
  ctx.stroke();
  ctx.setLineDash([]);

  // Board cards
  let y = 76;
  if (receipt.board.length > 0) {
    const startX = (w - receipt.board.length * 42) / 2;
    receipt.board.forEach((c, i) => {
      const cx = startX + i * 42;
      const isCore = receipt.isFoldWin || receipt.coreBoardCardIds.includes(c.id);
      ctx.globalAlpha = isCore ? 1 : 0.4;
      ctx.fillStyle = c.rank === 14 ? '#EAC685' : '#F3EDE2';
      ctx.strokeStyle = isCore ? '#D7A33A' : '#BEB7A8';
      ctx.lineWidth = isCore ? 1.8 : 1;
      ctx.beginPath();
      ctx.roundRect(cx, y, 36, 50, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c.suit === 'h' || c.suit === 'd' ? '#CD2A31' : '#373A3F';
      ctx.font = 'bold 14px serif';
      ctx.textAlign = 'center';
      ctx.fillText(rankToDisplay(c.rank), cx + 18, y + 22);
      ctx.font = '15px serif';
      ctx.fillText(suitToSymbol(c.suit), cx + 18, y + 40);
      ctx.globalAlpha = 1;
    });
    ctx.textAlign = 'left';
    y += 66;
  }

  // Winner boxes
  for (const win of receipt.winners) {
    ctx.fillStyle = '#FDF7E7';
    ctx.strokeStyle = '#E5CE95';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(34, y, w - 68, 42, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1A150F';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`${win.name}  [${win.badgeLabel}]`, 46, y + 18);
    ctx.fillStyle = '#B88424';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`${win.positionLabel}   +${win.amountWon.toLocaleString('en-US')}`, 46, y + 34);
    if (win.holeCards && win.holeCards.length === 2) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#1A150F';
      ctx.font = 'bold 13px serif';
      const txt = win.holeCards.map((c) => `${rankToDisplay(c.rank)}${suitToSymbol(c.suit)}`).join(' ');
      ctx.fillText(txt, w - 46, y + 26);
      ctx.textAlign = 'left';
    }
    y += 50;
  }

  // Ledger
  y += 10;
  for (const row of receipt.ledger) {
    ctx.fillStyle = row.isFolded ? '#8E867A' : '#1A150F';
    ctx.font = row.isWinner ? 'bold 12px sans-serif' : '12px sans-serif';
    ctx.fillText(`${row.name} (${row.positionLabel})`, 38, y + 14);
    ctx.textAlign = 'right';
    ctx.fillStyle = row.isWinner ? '#B88424' : '#7D7568';
    const holeTxt =
      row.holeCards && row.holeCards.length === 2
        ? '  ' + row.holeCards.map((c) => `${rankToDisplay(c.rank)}${suitToSymbol(c.suit)}`).join('')
        : '';
    ctx.fillText(`${row.statusLabel}${holeTxt}`, w - 38, y + 14);
    ctx.textAlign = 'left';
    y += 25;
  }

  // Barcode
  y += 16;
  ctx.fillStyle = '#1A150F';
  for (let bx = 36; bx < w - 38; bx += 5) {
    const bw = ((bx * 17 + receipt.handNumber * 31) % 3) + 1;
    ctx.fillRect(bx, y, bw, 28);
  }

  const link = document.createElement('a');
  link.download = `cromma-holdem-hand-${String(receipt.handNumber).padStart(3, '0')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  receipts,
  heroPlayerId,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(receipts[0]?.id ?? null);
  const [exported, setExported] = useState(false);

  useEffect(() => {
    if (receipts.length > 0 && (!selectedId || !receipts.some((r) => r.id === selectedId))) {
      setSelectedId(receipts[0]!.id);
    }
  }, [receipts, selectedId]);

  const selected = receipts.find((r) => r.id === selectedId) ?? receipts[0] ?? null;

  const handleScreenshot = () => {
    if (!selected) return;
    mechAudio.playKeyClick(1.15);
    exportReceiptPng(selected);
    setExported(true);
    window.setTimeout(() => setExported(false), 1800);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="牌局历史"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(26, 21, 15, 0.34)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
        zIndex: 100,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(920px, 100%)',
          height: 'min(760px, 90vh)',
          borderRadius: 16,
          background: '#FFFDFB',
          border: '1px solid #DCD6C9',
          boxShadow: '0 24px 60px rgba(20, 16, 10, 0.25)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            height: 50,
            padding: '0 16px',
            borderBottom: '1px solid #E7E2D8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: 15.5, fontWeight: 800, color: '#1A150F' }}>
              牌局历史
            </h2>
            <span
              className="tabular-nums"
              style={{
                padding: '2px 8px',
                borderRadius: 99,
                background: '#F1EDE5',
                color: '#7D7568',
                fontSize: 11.5,
                fontWeight: 700,
              }}
            >
              {receipts.length} 手
            </span>
          </div>
          <button
            type="button"
            className="hw-btn"
            onClick={onClose}
            aria-label="关闭牌局历史"
            style={{ width: 32, height: 32, padding: 0, borderRadius: 8 }}
          >
            <X size={16} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {/* 2-Pane Responsive Body */}
        {receipts.length === 0 ? (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              color: '#8C8478',
              padding: 24,
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 700, color: '#5D564C' }}>暂无已结算手牌</div>
            <div style={{ fontSize: 12.5 }}>完成一手对局后，热敏结算小票会自动归档到这里</div>
          </div>
        ) : (
          <div
            style={{
              flex: 1,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              minHeight: 0,
            }}
          >
            {/* Left List Pane (#F9F6F1 + Pinned 快速截图 button) */}
            <div
              style={{
                background: '#F9F6F1',
                borderRight: '1px solid #EAE5DC',
                display: 'flex',
                flexDirection: 'column',
                minHeight: 0,
              }}
            >
              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: 10,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                {receipts.map((r) => {
                  const isSel = r.id === selected?.id;
                  const heroRow = r.ledger.find((e) => e.playerId === heroPlayerId);
                  const delta = heroRow?.netDelta ?? 0;
                  const mainWinner = r.winners[0];
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => { mechAudio.playKeyClick(1.1); setSelectedId(r.id); }}
                      style={{
                        textAlign: 'left',
                        width: '100%',
                        padding: '10px 11px',
                        borderRadius: 11,
                        background: '#FFFFFF',
                        border: isSel ? '1.5px solid #CAA046' : '1px solid #E3DDD2',
                        boxShadow: isSel
                          ? '0 4px 12px rgba(202, 160, 70, 0.16)'
                          : '0 1px 3px rgba(0,0,0,0.04)',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 7,
                      }}
                    >
                      <div
                        className="tabular-nums"
                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                      >
                        <span style={{ fontSize: 13, fontWeight: 800, color: '#1A150F' }}>
                          第 {r.handNumber} 手
                        </span>
                        {heroRow && (
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: 12.5,
                              fontWeight: 800,
                              color: delta >= 0 ? '#2A9B4F' : '#C74440',
                            }}
                          >
                            {delta >= 0 ? `+${delta}` : delta}
                          </span>
                        )}
                      </div>

                      {r.board.length > 0 && (
                        <div style={{ display: 'flex', gap: 3 }}>
                          {r.board.map((c) => (
                            <PlayingCard key={c.id} card={c} size="mini" />
                          ))}
                        </div>
                      )}

                      <div
                        className="tabular-nums"
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: 11,
                          color: '#7D7568',
                          fontWeight: 600,
                        }}
                      >
                        <span>{mainWinner?.name ?? '-'}</span>
                        <span>底池 {r.pot.toLocaleString('en-US')}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Bottom Pinned `快速截图` Button */}
              <div style={{ padding: 10, borderTop: '1px solid #EAE5DC' }}>
                <button
                  type="button"
                  className="hw-btn"
                  onClick={handleScreenshot}
                  disabled={!selected}
                  style={{ width: '100%', height: 38, fontSize: 13 }}
                >
                  <Camera size={16} weight="bold" aria-hidden="true" />
                  <span>{exported ? '已导出小票图片!' : '快速截图'}</span>
                </button>
              </div>
            </div>

            {/* Right Detail Pane: Full Thermal Receipt Slip */}
            <div
              style={{
                background: '#FFFDFB',
                overflowY: 'auto',
                padding: '18px 16px',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'center',
              }}
            >
              {selected && <ThermalReceipt receipt={selected} liveMode={false} />}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
