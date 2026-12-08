import React, { useState } from 'react';
import {
  Coins,
  GearSix,
  Key,
  Plus,
  SpeakerHigh,
  SpeakerSlash,
  Trophy,
} from '@phosphor-icons/react';
import type { TableSummary, UserProfile } from '@cromma-holdem/shared';
import { mechAudio } from '../audio/mechSynth';
import type { ConnectionStatus } from '../net/client';
import { MiniTablePreview } from './MiniTablePreview';
import { Odometer } from './Odometer';

interface LobbyViewProps {
  tables: TableSummary[];
  profile: UserProfile;
  connectionStatus: ConnectionStatus;
  onJoinTable: (tableId: string) => void;
  onOpenLeaderboard: () => void;
  onOpenCreateRoom: () => void;
  onJoinByCode: (code: string) => void;
  onOpenSettings: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  tables,
  profile,
  connectionStatus,
  onJoinTable,
  onOpenLeaderboard,
  onOpenCreateRoom,
  onJoinByCode,
  onOpenSettings,
  muted,
  onToggleMute,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [quickCode, setQuickCode] = useState('');

  const handleJoinCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCode.trim()) return;
    mechAudio.playKeyClick(1.1);
    onJoinByCode(quickCode.trim().toUpperCase());
    setQuickCode('');
  };

  return (
    <div
      className="drafting-mat"
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        paddingTop: 'var(--safe-top)',
        paddingBottom: 'var(--safe-bottom)',
        paddingLeft: 'var(--safe-left)',
        paddingRight: 'var(--safe-right)',
      }}
    >
      {/* Top Tactile Navigation Header */}
      <header
        style={{
          padding: '10px 16px',
          background: 'rgba(255, 253, 251, 0.92)',
          borderBottom: '1px solid #E4DFD4',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {/* Brand Logo */}
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: 9,
              background: profile.avatarColor,
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: 15,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.16)',
            }}
          >
            {profile.avatarInitial}
          </div>
          <div>
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontWeight: 800,
                fontSize: 14,
                letterSpacing: '0.08em',
                color: '#1A150F',
                lineHeight: 1.1,
              }}
            >
              CROMMA HOLD&apos;EM
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
              <span
                style={{
                  width: 6.5,
                  height: 6.5,
                  borderRadius: '50%',
                  background:
                    connectionStatus === 'connected'
                      ? '#2A9B4F'
                      : connectionStatus === 'connecting'
                        ? '#F5A623'
                        : '#9A9286',
                }}
              />
              <span style={{ fontSize: 11, color: '#7D7568', fontWeight: 600 }}>
                {profile.name} · {connectionStatus === 'connected' ? '在线联机' : connectionStatus === 'connecting' ? '正在连线' : '离线模式'}
              </span>
            </div>
          </div>
        </div>

        {/* Right Controls: Leaderboard, Coins, Sound, Settings */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <button
            type="button"
            className="hw-btn"
            onClick={() => { mechAudio.playKeyClick(); onOpenLeaderboard(); }}
            style={{ height: 34, padding: '0 11px', fontSize: 12.5 }}
          >
            <Trophy size={15} weight="duotone" color="#B88424" aria-hidden="true" />
            <span>德州榜</span>
          </button>

          {/* Gold Coin Balance Pill (exact top-right CrommaCode coin pill) */}
          <button
            type="button"
            className="hw-btn tabular-nums"
            onClick={() => { mechAudio.playKeyClick(); onOpenSettings(); }}
            title="账号与金币余额"
            style={{
              height: 34,
              padding: '0 11px',
              background: 'linear-gradient(180deg, #FFFDF7 0%, #FBF2DC 100%)',
              borderColor: '#DFC487',
              fontFamily: 'var(--font-mono)',
              fontSize: 13,
              fontWeight: 800,
              color: '#8D5F10',
            }}
          >
            <Coins size={15} weight="fill" color="#E5A32E" aria-hidden="true" />
            <span>{profile.coins.toLocaleString('en-US')}</span>
          </button>

          <button
            type="button"
            className="hw-btn"
            onClick={onToggleMute}
            style={{ height: 34, width: 34, padding: 0 }}
            aria-label={muted ? '开启声音' : '静音'}
          >
            {muted ? <SpeakerSlash size={16} weight="bold" aria-hidden="true" /> : <SpeakerHigh size={16} weight="bold" aria-hidden="true" />}
          </button>

          <button
            type="button"
            className="hw-btn"
            onClick={() => { mechAudio.playKeyClick(); onOpenSettings(); }}
            style={{ height: 34, width: 34, padding: 0 }}
            aria-label="设置"
          >
            <GearSix size={16} weight="bold" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Scrollable Lobby Area */}
      <main
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '16px 16px 28px',
        }}
      >
        <div style={{ maxWidth: 1260, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Private Friend Room Quick Strip (Create + 6-digit Room Code Join) */}
          <div
            className="hw-chassis"
            style={{
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="hw-btn"
                onClick={() => { mechAudio.playKeyClick(1.08); onOpenCreateRoom(); }}
                style={{
                  height: 36,
                  padding: '0 14px',
                  fontSize: 13,
                  fontWeight: 700,
                  background: 'linear-gradient(180deg, #FCE09B 0%, #F4C361 100%)',
                  borderColor: '#C59635',
                  color: '#1A150F',
                }}
              >
                <Plus size={15} weight="bold" aria-hidden="true" />
                <span>创建好友私人房</span>
              </button>
              <span style={{ fontSize: 12, color: '#7D7568' }}>
                支持自定义盲注、热敏二维码邀请卡与可选 AI 补位
              </span>
            </div>

            <form
              onSubmit={handleJoinCodeSubmit}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  height: 36,
                  padding: '0 10px',
                  borderRadius: 8,
                  background: '#EFEBE2',
                  border: '1px solid #CFC8BA',
                  boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.09)',
                }}
              >
                <Key size={14} weight="bold" color="#8C8478" aria-hidden="true" />
                <input
                  type="text"
                  value={quickCode}
                  onChange={(e) => setQuickCode(e.target.value.toUpperCase().slice(0, 6))}
                  placeholder="输入 6 位房号"
                  aria-label="输入 6 位房间号"
                  style={{
                    width: 112,
                    border: 'none',
                    background: 'transparent',
                    outline: 'none',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: '#1A150F',
                    letterSpacing: '0.08em',
                  }}
                />
              </div>
              <button
                type="submit"
                className="hw-btn"
                disabled={quickCode.trim().length < 4}
                style={{ height: 36, padding: '0 12px', fontSize: 12.5 }}
              >
                进房
              </button>
            </form>
          </div>

          {/* 1:1 CrommaCode Table Cards Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(268px, 1fr))',
              gap: 16,
            }}
          >
            {tables.map((t) => {
              const isHovered = hoveredId === t.tableId;
              const isActive = t.mode === 'single' || t.isPlaying || t.occupiedCount >= 2;
              const subtitle =
                t.mode === 'single'
                  ? '与 AI 对战 · 不消耗金币'
                  : `盲注 ${t.blinds[0]} / ${t.blinds[1]} · 买入 ${t.buyInRange[0]}-${t.buyInRange[1]}`;
              const statusText =
                t.mode === 'single'
                  ? `盲注 ${t.blinds[0]} / ${t.blinds[1]} · 起手筹码 ${t.startingChips ?? 2000}`
                  : t.isPlaying && t.handNumber > 0
                    ? `第 ${t.handNumber} 手进行中`
                    : t.occupiedCount > 0
                      ? `${t.occupiedCount} 人已入座 · 等待开局`
                      : '等待玩家';

              return (
                <article
                  key={t.tableId}
                  className="hw-chassis hw-chassis-rivets"
                  onMouseEnter={() => setHoveredId(t.tableId)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => { mechAudio.playKeyClick(1.06); onJoinTable(t.tableId); }}
                  style={{
                    padding: '12px 12px 11px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 9,
                    cursor: 'pointer',
                    borderColor: isHovered ? '#D8A840' : '#DCD6CA',
                    boxShadow: isHovered
                      ? '0 0 0 1.5px rgba(216, 168, 64, 0.45), 0 12px 26px rgba(184, 132, 36, 0.16)'
                      : undefined,
                    transition: 'border-color 180ms ease, box-shadow 180ms ease, transform 180ms ease',
                    transform: isHovered ? 'translateY(-2px)' : 'none',
                  }}
                >
                  {/* Beveled Nameplate Header + Recessed Subtitle Strip */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div
                      style={{
                        padding: '6px 10px',
                        borderRadius: 8,
                        background: 'linear-gradient(180deg, #FFFFFF 0%, #F4F0E8 100%)',
                        border: '1px solid #DFD9CD',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      }}
                    >
                      <h2
                        style={{
                          margin: 0,
                          fontSize: 16,
                          fontWeight: 800,
                          color: '#1A150F',
                          letterSpacing: '0.04em',
                        }}
                      >
                        {t.name}
                      </h2>
                      {t.roomCode && (
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 10.5,
                            fontWeight: 800,
                            padding: '1px 6px',
                            borderRadius: 5,
                            background: '#FDF3D3',
                            border: '1px solid #DFC278',
                            color: '#8D5F10',
                          }}
                        >
                          {t.roomCode}
                        </span>
                      )}
                    </div>
                    <div
                      className="tabular-nums"
                      style={{
                        padding: '4px 8px',
                        borderRadius: 6,
                        background: '#EFEBE2',
                        border: '1px solid #DDD6C9',
                        textAlign: 'center',
                        fontSize: 11.5,
                        fontWeight: 600,
                        color: '#6A6358',
                      }}
                    >
                      {subtitle}
                    </div>
                  </div>

                  {/* Live Miniature Tabletop Preview */}
                  <MiniTablePreview seats={t.seats} hovered={isHovered} />

                  {/* LED Status Strip (Mint Green when active vs Warm Taupe when waiting) */}
                  <div
                    className="tabular-nums"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '6px 10px',
                      borderRadius: 7,
                      background: isActive ? '#E7F4EA' : '#EFEBE3',
                      border: `1px solid ${isActive ? '#B8DEC0' : '#DDD6C9'}`,
                      fontSize: 11.5,
                      fontWeight: 700,
                      color: isActive ? '#205D33' : '#7D7568',
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        flexShrink: 0,
                        background: isActive
                          ? 'radial-gradient(circle at 35% 35%, #7CF0A0 0%, #2A9B4F 70%)'
                          : '#C9C2B5',
                        boxShadow: isActive ? '0 0 6px rgba(42, 155, 79, 0.7)' : 'none',
                      }}
                    />
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {statusText}
                    </span>
                  </div>

                  {/* Bottom Action Row: Beveled `入座` Button + Mechanical `[08] / 9` Counter */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingTop: 2,
                    }}
                  >
                    <button
                      type="button"
                      className="hw-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        mechAudio.playKeyClick(1.06);
                        onJoinTable(t.tableId);
                      }}
                      style={{
                        height: 30,
                        padding: '0 14px',
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    >
                      入座
                    </button>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Odometer value={t.occupiedCount} digits={2} size="xs" />
                      <span
                        className="tabular-nums"
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: 12,
                          fontWeight: 700,
                          color: '#6E665A',
                        }}
                      >
                        / {t.maxSeats}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
};
