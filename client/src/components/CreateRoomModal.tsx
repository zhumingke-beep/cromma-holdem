import React, { useState } from 'react';
import { Robot, UsersThree, X } from '@phosphor-icons/react';
import { mechAudio } from '../audio/mechSynth';

interface CreateRoomModalProps {
  onCreate: (params: {
    name: string;
    sb: number;
    bb: number;
    minBuyIn: number;
    maxBuyIn: number;
    fillAiCount: number;
  }) => void;
  onClose: () => void;
}

const BLIND_PRESETS: Array<{ label: string; sb: number; bb: number; minBuy: number; maxBuy: number }> = [
  { label: '1 / 2', sb: 1, bb: 2, minBuy: 20, maxBuy: 300 },
  { label: '5 / 10', sb: 5, bb: 10, minBuy: 100, maxBuy: 1250 },
  { label: '10 / 20', sb: 10, bb: 20, minBuy: 200, maxBuy: 2500 },
  { label: '25 / 50', sb: 25, bb: 50, minBuy: 500, maxBuy: 5000 },
];

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({ onCreate, onClose }) => {
  const [name, setName] = useState('好友德州局');
  const [presetIdx, setPresetIdx] = useState(1);
  const [fillAiCount, setFillAiCount] = useState(2);

  const preset = BLIND_PRESETS[presetIdx]!;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mechAudio.playKeyClick(1.08);
    onCreate({
      name: name.trim() || '好友德州局',
      sb: preset.sb,
      bb: preset.bb,
      minBuyIn: preset.minBuy,
      maxBuyIn: preset.maxBuy,
      fillAiCount,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="创建好友私人房"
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
      <form
        className="hw-chassis hw-chassis-rivets"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        style={{
          width: 'min(400px, 100%)',
          padding: '16px 18px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <UsersThree size={18} weight="duotone" color="#B88424" aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: 15.5, fontWeight: 800, color: '#1A150F' }}>
              创建好友私人房
            </h2>
          </div>
          <button type="button" className="hw-btn" onClick={onClose} style={{ width: 30, height: 30, padding: 0 }} aria-label="取消">
            <X size={15} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#5D564C' }}>房间名称</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 18))}
            placeholder="例如：周五德州局"
            style={{
              height: 38,
              padding: '0 12px',
              borderRadius: 8,
              background: '#EFEBE2',
              border: '1px solid #CFC8BA',
              fontSize: 13.5,
              fontWeight: 600,
              color: '#1A150F',
              outline: 'none',
            }}
          />
        </label>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#5D564C' }}>盲注级别与买入范围</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 7 }}>
            {BLIND_PRESETS.map((p, idx) => {
              const active = idx === presetIdx;
              return (
                <button
                  key={p.label}
                  type="button"
                  className="hw-btn"
                  onClick={() => { mechAudio.playKeyClick(1.1); setPresetIdx(idx); }}
                  style={{
                    height: 46,
                    flexDirection: 'column',
                    gap: 1,
                    background: active ? 'linear-gradient(180deg, #FDF4DC 0%, #F7E5B4 100%)' : undefined,
                    borderColor: active ? '#CAA046' : undefined,
                  }}
                >
                  <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 800 }}>
                    {p.label}
                  </span>
                  <span className="tabular-nums" style={{ fontSize: 10.5, color: '#7D7568' }}>
                    买入 {p.minBuy}-{p.maxBuy}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: '#5D564C' }}>
              <Robot size={15} weight="duotone" color="#7D7568" aria-hidden="true" />
              AI 模型陪打补位数量
            </span>
            <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 800, color: '#1A150F' }}>
              {fillAiCount} 位
            </span>
          </div>
          <input
            type="range"
            aria-label="AI 补位数量"
            min={0}
            max={7}
            step={1}
            value={fillAiCount}
            onChange={(e) => {
              setFillAiCount(Number(e.target.value));
              mechAudio.playSliderDetent();
            }}
            style={{ width: '100%', accentColor: '#CAA046' }}
          />
          <span style={{ fontSize: 11, color: '#8C8478' }}>
            0 位为纯真人好友局；加入 AI 陪打后 1 位真人也可随时开局，房间将自动生成 6 位房号与扫码热敏邀请卡。
          </span>
        </div>

        <button
          type="submit"
          className="hw-btn"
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
          立即建房并生成邀请卡
        </button>
      </form>
    </div>
  );
};
