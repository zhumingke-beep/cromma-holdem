import React from 'react';
import type { PresenceUser } from '@cromma-holdem/shared';
import type { ConnectionStatus } from '../net/client';

interface PresenceWidgetProps {
  presence: PresenceUser[];
  status: ConnectionStatus;
  compact?: boolean;
}

export const PresenceWidget: React.FC<PresenceWidgetProps> = ({
  presence,
  status,
  compact = false,
}) => {
  const seated = presence.filter((p) => p.seated);
  const spectators = presence.filter((p) => !p.seated);
  const visibleSpectators = spectators.slice(0, 3);
  const overflow = Math.max(0, spectators.length - visibleSpectators.length);

  const statusColor =
    status === 'connected' ? '#2A9B4F' : status === 'connecting' ? '#F5A623' : '#8C8478';
  const statusLabel =
    status === 'connected' ? '已连接' : status === 'connecting' ? '连接中...' : '离线练习';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        gap: 5,
      }}
    >
      {/* Top row: 在场 N + Golden-bordered seated group + spectator strip */}
      {presence.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span
            className="tabular-nums"
            style={{ fontSize: compact ? 10 : 11, fontWeight: 700, color: '#7D7568' }}
          >
            在场 {presence.length}
          </span>
          {seated.length > 0 && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
                padding: '2px 4px',
                borderRadius: 8,
                background: '#FFFDF7',
                border: '1.5px solid #D9B056',
                boxShadow: '0 1px 4px rgba(202, 160, 70, 0.18)',
              }}
            >
              {seated.slice(0, 4).map((u) => (
                <span
                  key={u.playerId}
                  title={`${u.name} (已入座)`}
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: 5,
                    background: u.avatarColor,
                    color: '#FFFFFF',
                    fontSize: 10,
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {u.avatarInitial}
                </span>
              ))}
            </div>
          )}
          {visibleSpectators.map((u) => (
            <span
              key={u.playerId}
              title={`${u.name} (观战)`}
              style={{
                width: 18,
                height: 18,
                borderRadius: 5,
                background: u.avatarColor,
                opacity: 0.78,
                color: '#FFFFFF',
                fontSize: 10,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {u.avatarInitial}
            </span>
          ))}
          {overflow > 0 && (
            <span
              style={{
                padding: '1px 5px',
                borderRadius: 6,
                background: '#EFEBE2',
                border: '1px solid #D5CEC0',
                fontSize: 10,
                fontWeight: 700,
                color: '#6E665A',
              }}
            >
              +{overflow}
            </span>
          )}
        </div>
      )}

      {/* Bottom white rounded status pill */}
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: compact ? '4px 10px' : '5px 12px',
          borderRadius: 99,
          background: '#FFFFFF',
          border: '1px solid #DDD6C9',
          boxShadow: '0 2px 8px rgba(32, 24, 14, 0.08)',
          fontSize: compact ? 10.5 : 11.5,
          fontWeight: 700,
          color: '#3D372E',
        }}
      >
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: '50%',
            background: statusColor,
            boxShadow: status === 'connected' ? '0 0 6px rgba(42, 155, 79, 0.65)' : undefined,
          }}
        />
        <span>{statusLabel}</span>
      </div>
    </div>
  );
};
