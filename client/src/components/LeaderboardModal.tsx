import React from 'react';
import { ArrowClockwise, Trophy, X } from '@phosphor-icons/react';
import type { LeaderboardEntry, LeaderboardPayload } from '@cromma-holdem/shared';
import { mechAudio } from '../audio/mechSynth';

interface LeaderboardModalProps {
  data: LeaderboardPayload | null;
  onRefresh: () => void;
  onClose: () => void;
}

const RANK_BADGE_STYLES: Record<number, React.CSSProperties> = {
  1: {
    background: 'linear-gradient(180deg, #FCE08B 0%, #DCA32C 100%)',
    border: '1px solid #B58118',
    color: '#4B3103',
  },
  2: {
    background: 'linear-gradient(180deg, #F3F4F6 0%, #C7CBD1 100%)',
    border: '1px solid #9CA3AF',
    color: '#2B3038',
  },
  3: {
    background: 'linear-gradient(180deg, #F1C9A5 0%, #C68652 100%)',
    border: '1px solid #9E6334',
    color: '#472508',
  },
};

const CONFETTI_PIECES = Array.from({ length: 14 }, (_, i) => ({
  left: `${8 + ((i * 7.1) % 86)}%`,
  delay: `${(i * 0.27) % 2.4}s`,
  duration: `${2.1 + (i % 4) * 0.4}s`,
  color: i % 3 === 0 ? '#E8AF38' : i % 3 === 1 ? '#F7D774' : '#C98A1A',
  size: i % 2 === 0 ? 5 : 4,
}));

const RankColumn: React.FC<{
  title: string;
  entries: LeaderboardEntry[];
  featured?: boolean;
}> = ({ title, entries, featured = false }) => (
  <section
    style={{
      position: 'relative',
      background: '#F8F7F4',
      borderRadius: 14,
      border: featured ? '1.8px solid #E2B34B' : '1px solid #E5E0D6',
      boxShadow: featured ? '0 8px 24px rgba(214, 161, 46, 0.16)' : undefined,
      padding: '12px 10px 10px',
      display: 'flex',
      flexDirection: 'column',
      gap: 8,
      overflow: 'hidden',
      minWidth: 0,
    }}
  >
    {/* Cascading Golden Pixel Sparkle Confetti on Featured `净赢` Column (exact CrommaCode detail!) */}
    {featured && (
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          height: 110,
          pointerEvents: 'none',
          overflow: 'hidden',
        }}
      >
        {CONFETTI_PIECES.map((c, idx) => (
          <span
            key={idx}
            style={{
              position: 'absolute',
              left: c.left,
              top: -6,
              width: c.size,
              height: c.size,
              borderRadius: 1,
              background: c.color,
              animation: `confetti-fall ${c.duration} linear ${c.delay} infinite`,
            }}
          />
        ))}
      </div>
    )}

    <h3
      style={{
        margin: 0,
        padding: '0 4px 4px',
        fontSize: 13.5,
        fontWeight: 800,
        color: featured ? '#9A680E' : '#1A150F',
        position: 'relative',
        zIndex: 1,
      }}
    >
      {title}
    </h3>

    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, position: 'relative', zIndex: 1 }}>
      {entries.map((entry) => {
        const isTop3 = entry.rank <= 3;
        return (
          <div
            key={entry.playerId}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 8px',
              borderRadius: 9,
              background: isTop3 ? 'linear-gradient(180deg, #FFFDF7 0%, #FAF3E2 100%)' : 'transparent',
              border: isTop3 ? '1px solid #EAE0C8' : '1px solid transparent',
            }}
          >
            {/* Beveled Square Metallic Rank Badge for 1-3, plain number for 4+ */}
            {isTop3 ? (
              <span
                className="tabular-nums"
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 5,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  fontWeight: 800,
                  flexShrink: 0,
                  ...RANK_BADGE_STYLES[entry.rank],
                }}
              >
                {entry.rank}
              </span>
            ) : (
              <span
                className="tabular-nums"
                style={{
                  width: 20,
                  textAlign: 'center',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: '#9A9286',
                  flexShrink: 0,
                }}
              >
                {entry.rank}
              </span>
            )}

            {/* Rounded-square Avatar */}
            <span
              style={{
                width: 24,
                height: 24,
                borderRadius: 6,
                background: entry.avatarColor,
                color: '#FFFFFF',
                fontSize: 11,
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {entry.avatarInitial}
            </span>

            {/* Player Name + Optional Hands Played */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#1A150F',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {entry.name}
              </div>
              {entry.handsPlayed !== undefined && (
                <div className="tabular-nums" style={{ fontSize: 10, color: '#948C80' }}>
                  {entry.handsPlayed} 手
                </div>
              )}
            </div>

            {/* Score */}
            <span
              className="tabular-nums"
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                fontWeight: 800,
                color: isTop3 ? '#B47D18' : '#2A2620',
                flexShrink: 0,
              }}
            >
              {entry.displayValue}
            </span>
          </div>
        );
      })}
    </div>
  </section>
);

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  data,
  onRefresh,
  onClose,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="德州扑克榜"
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
          width: 'min(1120px, 100%)',
          maxHeight: '90vh',
          borderRadius: 16,
          background: '#FFFFFF',
          border: '1px solid #DCD6C9',
          boxShadow: '0 24px 60px rgba(20, 16, 10, 0.25)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '12px 18px',
            borderBottom: '1px solid #EAE5DC',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Trophy size={18} weight="duotone" color="#B88424" aria-hidden="true" />
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#1A150F' }}>
                德州扑克榜
              </h2>
            </div>
            <span
              style={{
                padding: '3px 10px',
                borderRadius: 99,
                background: '#F7F4EE',
                border: '1px solid #E5DFD3',
                fontSize: 12,
                color: '#6A6358',
              }}
            >
              {data?.myNetRank
                ? `你当前位于 净赢 榜第 ${data.myNetRank} 名`
                : '你还没进 净赢 榜前 100 名'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <button
              type="button"
              className="hw-btn"
              onClick={() => { mechAudio.playKeyClick(); onRefresh(); }}
              aria-label="刷新排行榜"
              style={{ width: 32, height: 32, padding: 0 }}
            >
              <ArrowClockwise size={15} weight="bold" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="hw-btn"
              onClick={onClose}
              aria-label="关闭排行榜"
              style={{ width: 32, height: 32, padding: 0 }}
            >
              <X size={15} weight="bold" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 4 Side-by-Side Vertical Columns */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 14 }}>
          {!data ? (
            <div style={{ textAlign: 'center', padding: 48, color: '#8C8478', fontSize: 13.5 }}>
              正在加载德州扑克排行榜...
            </div>
          ) : (
            <div className="lb-grid">
              <RankColumn title="金币余额" entries={data.coinBalance} />
              <RankColumn title="净赢" entries={data.netProfit} featured />
              <RankColumn title="胜率" entries={data.winRate} />
              <RankColumn title="最大获胜" entries={data.biggestPot} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
