import React, { useEffect, useState } from 'react';
import { Coins, X } from '@phosphor-icons/react';
import { mechAudio } from '../audio/mechSynth';

interface BuyInModalProps {
  seatIndex: number;
  tableName: string;
  buyInRange: [number, number];
  userCoins: number;
  isRebuy?: boolean;
  onClaimRelief?: () => void;
  onConfirm: (seatIndex: number, buyIn: number) => void;
  onClose: () => void;
}

export const BuyInModal: React.FC<BuyInModalProps> = ({
  seatIndex,
  tableName,
  buyInRange,
  userCoins,
  isRebuy = false,
  onClaimRelief,
  onConfirm,
  onClose,
}) => {
  const [minBuy, maxBuy] = buyInRange;
  const maxAllowed = Math.min(maxBuy, userCoins);
  const canAfford = userCoins >= minBuy;
  const computeDefault = () =>
    userCoins >= minBuy
      ? Math.min(Math.min(maxBuy, userCoins), Math.max(minBuy, Math.round((minBuy + maxBuy) * 0.4)))
      : minBuy;

  const [amount, setAmount] = useState(computeDefault);

  // When user claims 2,000 relief right inside this modal, automatically sync amount to valid buy-in!
  useEffect(() => {
    if (userCoins >= minBuy) {
      setAmount((prev) => {
        const cap = Math.min(maxBuy, userCoins);
        if (prev < minBuy || prev > cap) {
          return Math.min(cap, Math.max(minBuy, Math.round((minBuy + maxBuy) * 0.4)));
        }
        return prev;
      });
    }
  }, [userCoins, minBuy, maxBuy]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="买入筹码入座"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(26, 21, 15, 0.34)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 110,
      }}
    >
      <div
        className="hw-chassis hw-chassis-rivets"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(360px, 100%)',
          padding: '16px 18px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0, fontSize: 15.5, fontWeight: 800, color: '#1A150F' }}>
            {isRebuy ? `筹码已用完 · ${seatIndex + 1} 号位原位补码` : `${tableName} · ${seatIndex + 1} 号位入座`}
          </h2>
          <button type="button" className="hw-btn" onClick={onClose} style={{ width: 30, height: 30, padding: 0 }} aria-label="取消">
            <X size={15} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <div
          className="tabular-nums"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: '8px 12px',
            borderRadius: 9,
            background: '#F4F0E8',
            border: '1px solid #DDD6C9',
            fontSize: 12.5,
          }}
        >
          <span style={{ color: '#7D7568', fontWeight: 600 }}>可用金币</span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: 'var(--font-mono)', fontWeight: 800, color: '#9D6D12' }}>
              <Coins size={15} weight="fill" color="#E5A32E" aria-hidden="true" />
              {userCoins.toLocaleString('en-US')}
            </span>
            {userCoins < 1000 && onClaimRelief && (
              <button
                type="button"
                className="hw-btn"
                onClick={() => { mechAudio.playKeyClick(1.15); onClaimRelief(); }}
                style={{
                  height: 24,
                  padding: '0 8px',
                  fontSize: 11,
                  background: '#FDF4DC',
                  borderColor: '#DFC278',
                  color: '#8A5B0A',
                }}
              >
                +2,000 救济金
              </button>
            )}
          </div>
        </div>

        {!canAfford ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ padding: '11px 12px', borderRadius: 9, background: '#FDECEC', border: '1px solid #F3BCBC', color: '#9E2A2B', fontSize: 12.5, fontWeight: 600 }}>
              可用金币不足（本桌最低买入 {minBuy.toLocaleString('en-US')}）。点下方按钮可免费无冷却领取 2,000 救济金，领完立刻继续打！
            </div>
            {onClaimRelief && (
              <button
                type="button"
                className="hw-btn"
                onClick={() => { mechAudio.playKeyClick(1.12); onClaimRelief(); }}
                style={{
                  width: '100%',
                  height: 44,
                  fontSize: 14,
                  fontWeight: 800,
                  background: 'linear-gradient(180deg, #FCE09B 0%, #F4C361 100%)',
                  borderColor: '#C59635',
                  color: '#1A150F',
                }}
              >
                <Coins size={16} weight="fill" color="#9D6D12" aria-hidden="true" />
                <span>免费领取 2,000 救济金（无冷却）</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#5D564C' }}>带入筹码</span>
                <span
                  className="tabular-nums"
                  style={{ fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 800, color: '#1A150F' }}
                >
                  {amount.toLocaleString('en-US')}
                </span>
              </div>

              <input
                type="range"
                aria-label="带入筹码滑块"
                min={minBuy}
                max={maxAllowed}
                step={Math.max(1, Math.floor((maxAllowed - minBuy) / 40))}
                value={amount}
                onChange={(e) => {
                  setAmount(Number(e.target.value));
                  mechAudio.playSliderDetent();
                }}
                style={{ width: '100%', accentColor: '#CAA046' }}
              />

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {[
                  ['最小', minBuy],
                  ['半额', Math.round((minBuy + maxAllowed) * 0.5)],
                  ['最大', maxAllowed],
                ].map(([lbl, val]) => (
                  <button
                    key={String(lbl)}
                    type="button"
                    className="hw-btn"
                    onClick={() => { mechAudio.playKeyClick(1.1); setAmount(Number(val)); }}
                    style={{ height: 32, fontSize: 12 }}
                  >
                    {lbl} ({val})
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="hw-btn"
              onClick={() => { mechAudio.playKeyClick(1.06); onConfirm(seatIndex, amount); }}
              style={{
                width: '100%',
                height: 44,
                fontSize: 14,
                fontWeight: 800,
                background: 'linear-gradient(180deg, #FCE09B 0%, #F4C361 100%)',
                borderColor: '#C59635',
                color: '#1A150F',
              }}
            >
              {isRebuy
                ? `一键补码 ${amount.toLocaleString('en-US')} 并回到原位`
                : `确认买入 ${amount.toLocaleString('en-US')} 并坐下`}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
