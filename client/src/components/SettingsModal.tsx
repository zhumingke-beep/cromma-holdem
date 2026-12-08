import React, { useState } from 'react';
import { Cards, Coins, GearSix, Globe, SpeakerHigh, UserCircle, Vibrate, X } from '@phosphor-icons/react';
import type { Card, UserProfile } from '@cromma-holdem/shared';
import { mechAudio, type SoundSettings } from '../audio/mechSynth';
import { useCardPrefs } from '../context/CardPrefsContext';
import { PlayingCard } from './PlayingCard';

const PREVIEW_CARDS: Card[] = [
  { rank: 14, suit: 's', id: 'As' },
  { rank: 10, suit: 'h', id: 'Th' },
  { rank: 13, suit: 'd', id: 'Kd' },
  { rank: 7, suit: 'c', id: '7c' },
];

interface SettingsModalProps {
  profile: UserProfile;
  sound: SoundSettings;
  onSoundChange: (patch: Partial<SoundSettings>) => void;
  onUpdateProfile: (patch: { name?: string; avatarColor?: string; agentBadge?: string }) => void;
  onClaimRelief: () => void;
  onServerUrlChange: (url: string) => void;
  onClose: () => void;
}

const AVATAR_COLORS = [
  '#6B7B8C',
  '#4D6BFE',
  '#D97757',
  '#2A9B4F',
  '#5B45FA',
  '#E13D64',
  '#B68B3A',
  '#1F1F1F',
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  profile,
  sound,
  onSoundChange,
  onUpdateProfile,
  onClaimRelief,
  onServerUrlChange,
  onClose,
}) => {
  const { prefs, updatePrefs } = useCardPrefs();
  const [name, setName] = useState(profile.name);
  const [color, setColor] = useState(profile.avatarColor);
  const [badge, setBadge] = useState(profile.agentBadge);
  const [serverUrl, setServerUrl] = useState(localStorage.getItem('cromma_server_url') || '');
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    mechAudio.playKeyClick(1.1);
    onUpdateProfile({ name: name.trim() || profile.name, avatarColor: color, agentBadge: badge.trim() });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1600);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="设置"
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
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(520px, 100%)',
          maxHeight: '90vh',
          overflowY: 'auto',
          borderRadius: 16,
          background: '#FFFFFF',
          border: '1px solid #DCD6C9',
          boxShadow: '0 24px 60px rgba(20, 16, 10, 0.25)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            padding: '13px 16px',
            borderBottom: '1px solid #EAE5DC',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <GearSix size={18} weight="duotone" color="#5D564C" aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: 15.5, fontWeight: 800, color: '#1A150F' }}>设置</h2>
          </div>
          <button type="button" className="hw-btn" onClick={onClose} style={{ width: 30, height: 30, padding: 0 }} aria-label="关闭设置">
            <X size={15} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* 0. 牌面清晰度与四色护眼设置 + 实时预览 */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 800, color: '#1A150F' }}>
              <Cards size={16} weight="duotone" color="#B88424" aria-hidden="true" />
              <span>牌面视觉与清晰度</span>
            </div>

            {/* Live 4-Card Preview Strip */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                padding: '12px 10px',
                borderRadius: 11,
                background: '#F4F1EA',
                border: '1px solid #DDD6C8',
              }}
            >
              {PREVIEW_CARDS.map((card) => (
                <PlayingCard key={card.id} card={card} width={76} height={108} />
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6E665A' }}>牌面排版风格（经典黑桃/梅花 · 鲜红红桃/方块）</span>
              <div style={{ display: 'flex', gap: 8 }}>
                {(
                  [
                    ['jumbo', '高清大字（推荐·护眼）'],
                    ['classic', '经典点数排布'],
                  ] as const
                ).map(([val, label]) => {
                  const active = prefs.cardStyle === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      className="hw-btn"
                      onClick={() => {
                        mechAudio.playKeyClick(1.1);
                        updatePrefs({ cardStyle: val });
                      }}
                      style={{
                        flex: 1,
                        height: 34,
                        fontSize: 12.5,
                        background: active ? '#FDF4DC' : undefined,
                        borderColor: active ? '#C99B3B' : undefined,
                        color: active ? '#6E4A0B' : undefined,
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <hr style={{ border: 'none', borderTop: '1px solid #EAE5DC', margin: 0 }} />

          {/* 1. 声音与震动 (1:1 CrommaCode 声音 sliders + Haptics) */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 800, color: '#1A150F' }}>
                <SpeakerHigh size={16} weight="duotone" color="#B88424" aria-hidden="true" />
                <span>声音与触觉反馈</span>
              </div>
              <button
                type="button"
                className="hw-btn"
                onClick={() => {
                  onSoundChange({ muted: false });
                  mechAudio.playTestSequence();
                }}
                style={{
                  height: 28,
                  padding: '0 10px',
                  fontSize: 11.5,
                  background: '#FDF4DC',
                  borderColor: '#D6B25E',
                  color: '#734E09',
                }}
              >
                试听音效
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                <span style={{ fontWeight: 600, color: '#4F483E' }}>总音量</span>
                <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                  {Math.round(sound.master * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="总音量"
                min={0}
                max={100}
                value={Math.round(sound.master * 100)}
                onChange={(e) => onSoundChange({ master: Number(e.target.value) / 100, muted: false })}
                style={{ width: '100%', accentColor: '#CAA046' }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                <span style={{ fontWeight: 600, color: '#4F483E' }}>机械音效（滚轮 / 筹码 / 彩虹激光 / 热敏打印）</span>
                <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                  {Math.round(sound.sfx * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="机械音效音量"
                min={0}
                max={100}
                value={Math.round(sound.sfx * 100)}
                onChange={(e) => {
                  onSoundChange({ sfx: Number(e.target.value) / 100, muted: false });
                  mechAudio.playSliderDetent();
                }}
                style={{ width: '100%', accentColor: '#CAA046' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, color: '#4F483E' }}>
                <Vibrate size={15} weight="duotone" aria-hidden="true" />
                手机触觉震动反馈（Haptics）
              </span>
              <button
                type="button"
                className="hw-btn"
                onClick={() => {
                  mechAudio.playKeyClick();
                  onSoundChange({ haptics: !sound.haptics });
                }}
                style={{
                  height: 30,
                  padding: '0 12px',
                  fontSize: 12,
                  background: sound.haptics ? '#E7F4EA' : undefined,
                  borderColor: sound.haptics ? '#95CDA0' : undefined,
                  color: sound.haptics ? '#1E5B31' : undefined,
                }}
              >
                {sound.haptics ? '已开启' : '已关闭'}
              </button>
            </div>
          </section>

          <hr style={{ border: 'none', borderTop: '1px solid #EAE5DC', margin: 0 }} />

          {/* 2. 玩家档案与救济金 */}
          <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 800, color: '#1A150F' }}>
              <UserCircle size={16} weight="duotone" color="#B88424" aria-hidden="true" />
              <span>玩家档案与金币</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6E665A' }}>玩家昵称</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, 18))}
                  style={{
                    height: 36,
                    padding: '0 10px',
                    borderRadius: 8,
                    background: '#EFEBE2',
                    border: '1px solid #CFC8BA',
                    fontSize: 13,
                    fontWeight: 600,
                    color: '#1A150F',
                  }}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6E665A' }}>牌桌状态标牌</span>
                <input
                  type="text"
                  value={badge}
                  onChange={(e) => setBadge(e.target.value.slice(0, 20))}
                  placeholder="Claude Code / Mobile"
                  style={{
                    height: 36,
                    padding: '0 10px',
                    borderRadius: 8,
                    background: '#EFEBE2',
                    border: '1px solid #CFC8BA',
                    fontSize: 13,
                    fontWeight: 600,
                    color: '#1A150F',
                  }}
                />
              </label>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6E665A' }}>头像底色</span>
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`选择颜色 ${c}`}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 6,
                    background: c,
                    border: color === c ? '2.5px solid #1A150F' : '1px solid rgba(0,0,0,0.15)',
                    cursor: 'pointer',
                  }}
                />
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="submit" className="hw-btn" style={{ height: 36, padding: '0 16px', fontSize: 12.5 }}>
                {savedNotice ? '已保存资料!' : '保存资料'}
              </button>
              <button
                type="button"
                className="hw-btn"
                onClick={() => { mechAudio.playKeyClick(); onClaimRelief(); }}
                style={{
                  height: 36,
                  padding: '0 14px',
                  fontSize: 12.5,
                  background: '#FDF4DC',
                  borderColor: '#DFC278',
                  color: '#8A5B0A',
                }}
              >
                <Coins size={15} weight="fill" color="#E5A32E" aria-hidden="true" />
                <span>免费领取 2,000 救济金（无冷却 · 余额 &lt; 1,000 可领）</span>
              </button>
            </div>
          </form>

          <hr style={{ border: 'none', borderTop: '1px solid #EAE5DC', margin: 0 }} />

          {/* 3. 手机 App 联网服务器地址（支持直连公网/局域网 VPS） */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 800, color: '#1A150F' }}>
              <Globe size={16} weight="duotone" color="#B88424" aria-hidden="true" />
              <span>联机服务器地址（手机原生 App / 自定义节点）</span>
            </div>
            <div style={{ display: 'flex', gap: 7 }}>
              <input
                type="text"
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder="默认自动同源（支持 https:// 或 wss:// 域名）"
                style={{
                  flex: 1,
                  height: 36,
                  padding: '0 10px',
                  borderRadius: 8,
                  background: '#EFEBE2',
                  border: '1px solid #CFC8BA',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  color: '#1A150F',
                }}
              />
              <button
                type="button"
                className="hw-btn"
                onClick={() => {
                  mechAudio.playKeyClick();
                  onServerUrlChange(serverUrl.trim());
                }}
                style={{ height: 36, padding: '0 12px', fontSize: 12 }}
              >
                重连
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
