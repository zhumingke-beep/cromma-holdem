import React, { useEffect, useMemo, useState } from 'react';
import { ChatCircleDots, Check, Copy, Ticket, X } from '@phosphor-icons/react';
import QRCode from 'qrcode';
import type { UserProfile } from '@cromma-holdem/shared';
import { mechAudio } from '../audio/mechSynth';
import { isWeChatBrowser } from '../net/wechatShare';

interface InviteModalProps {
  profile: UserProfile;
  roomCode?: string;
  tableName?: string;
  onClose: () => void;
}

export const InviteModal: React.FC<InviteModalProps> = ({
  profile,
  roomCode,
  tableName,
  onClose,
}) => {
  const [qrPngUrl, setQrPngUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedWeChat, setCopiedWeChat] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const inWeChat = useMemo(() => isWeChatBrowser(), []);

  const isLocalHostOrigin =
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === 'localhost' ||
    window.location.protocol === 'capacitor:';

  const shareUrl = useMemo(() => {
    const customWs = localStorage.getItem('cromma_server_url')?.trim();
    let base = `${window.location.origin}${window.location.pathname}`;
    if (window.location.protocol === 'capacitor:' && customWs) {
      base = customWs
        .replace(/^wss:\/\//, 'https://')
        .replace(/^ws:\/\//, 'http://')
        .replace(/\/ws$/, '/');
    }
    if (roomCode) {
      return `${base}?room=${encodeURIComponent(roomCode)}&invite=${encodeURIComponent(profile.inviteCode)}`;
    }
    return `${base}?invite=${encodeURIComponent(profile.inviteCode)}`;
  }, [roomCode, profile.inviteCode]);

  // High-DPI PNG dataURL (critical for WeChat: long-pressing a real <img> triggers native "识别图中二维码 / 转发给朋友"!)
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(shareUrl, {
      margin: 1,
      width: 320,
      errorCorrectionLevel: 'M',
      color: { dark: '#1A150F', light: '#FFFFFF' },
    })
      .then((dataUrl) => {
        if (active) setQrPngUrl(dataUrl);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [shareUrl]);

  const copyText = async (text: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
  };

  const wechatInviteText = useMemo(() => {
    if (roomCode) {
      return `【Cromma 机械德州好友房】我开了「${tableName || '好友私密房'}」\n6 位房号：${roomCode}\n微信内点链接直接进桌开打：\n${shareUrl}`;
    }
    return `【Cromma 机械德州扑克】工业拟物发牌臂 + 彩虹激光弃牌，来和我实时联网打两把！\n微信点链接直接开玩：\n${shareUrl}`;
  }, [roomCode, tableName, shareUrl]);

  const handleCopyWeChatText = async () => {
    mechAudio.playKeyClick(1.16);
    await copyText(wechatInviteText);
    setCopiedWeChat(true);
    window.setTimeout(() => setCopiedWeChat(false), 2000);
  };

  const handleCopyLink = async () => {
    mechAudio.playKeyClick(1.12);
    await copyText(shareUrl);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="邀请朋友"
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
        zIndex: 100,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(390px, 100%)',
          maxHeight: '92vh',
          overflowY: 'auto',
          borderRadius: 16,
          background: '#FFFFFF',
          border: '1px solid #DCD6C9',
          boxShadow: '0 24px 60px rgba(20, 16, 10, 0.25)',
          padding: '14px 16px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {/* Top Bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 14, fontWeight: 800, color: '#1A150F' }}>
            <Ticket size={18} weight="duotone" color="#B88424" aria-hidden="true" />
            <span>{roomCode ? `邀请朋友加入「${tableName || '好友房'}」` : '邀请朋友一起玩 Cromma Hold\'em'}</span>
          </div>
          <button
            type="button"
            className="hw-btn"
            onClick={onClose}
            aria-label="关闭邀请卡"
            style={{ width: 30, height: 30, padding: 0, borderRadius: 8 }}
          >
            <X size={15} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {/* Thermal Ticket Card (#F9F6F1 + Dotted Dividers + QR Code + Barcode!) */}
        <div
          style={{
            background: '#F9F6F1',
            border: '1px solid #DDD6C9',
            borderRadius: 12,
            padding: '14px 14px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 15, fontWeight: 800, color: '#1A150F' }}>
            <Ticket size={18} weight="bold" aria-hidden="true" />
            <span>邀请卡</span>
          </div>

          <div
            className="tabular-nums"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              color: '#8C8478',
              paddingBottom: 8,
              borderBottom: '1px dashed #D5CEC0',
            }}
          >
            <span>单号 {profile.inviteCode}</span>
            <span>{profile.name}</span>
          </div>

          {roomCode && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 9,
                background: '#FDF4DC',
                border: '1px solid #DFC278',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 700, color: '#7D5410' }}>6 位房间号</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span
                  className="tabular-nums"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 20,
                    fontWeight: 800,
                    letterSpacing: '0.16em',
                    color: '#1A150F',
                  }}
                >
                  {roomCode}
                </span>
                <button
                  type="button"
                  className="hw-btn"
                  onClick={() => {
                    mechAudio.playKeyClick(1.1);
                    navigator.clipboard?.writeText(roomCode).catch(() => {});
                    setCopiedCode(true);
                    window.setTimeout(() => setCopiedCode(false), 1500);
                  }}
                  style={{ height: 26, padding: '0 8px', fontSize: 11 }}
                >
                  {copiedCode ? '已复制' : '复制'}
                </button>
              </div>
            </div>
          )}

          {/* WeChat Long-Press Recognizable PNG QR Code Embedded Into the Thermal Ticket */}
          {qrPngUrl && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <div
                style={{
                  width: 156,
                  height: 156,
                  padding: 8,
                  borderRadius: 10,
                  background: '#FFFFFF',
                  border: '1px solid #DCD6C9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 2px 6px rgba(26, 21, 15, 0.06)',
                }}
              >
                <img
                  src={qrPngUrl}
                  alt={roomCode ? `好友房 ${roomCode} 邀请二维码` : '联机邀请二维码'}
                  style={{
                    width: '100%',
                    height: '100%',
                    display: 'block',
                    borderRadius: 4,
                    userSelect: 'auto',
                    WebkitTouchCallout: 'default',
                  }}
                />
              </div>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: '#5D564C', textAlign: 'center' }}>
                {inWeChat
                  ? '长按二维码可转发好友/保存，或点右上角「···」直接分享本桌'
                  : roomCode
                    ? '微信扫一扫或长按识别，免下载直达本桌'
                    : '微信扫一扫即可在手机上打开联网对战'}
              </span>
              {isLocalHostOrigin && (
                <span style={{ fontSize: 10.5, color: '#9E6E16', textAlign: 'center', lineHeight: 1.4 }}>
                  当前为本机回环地址，手机微信扫码请使用局域网 IP 或公网 HTTPS 域名访问
                </span>
              )}
            </div>
          )}

          <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.55, color: '#6E665A' }}>
            分享你的邀请链接。经它加入的每位朋友都会记在你的战绩档案上，并为你带来 200 金币奖励。
          </p>

          {/* Dotted Referral Counter Row */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <span style={{ color: '#6E665A', fontWeight: 600 }}>已邀请</span>
            <span style={{ flex: 1, borderBottom: '1px dotted #C6BEB0' }} />
            <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, color: '#1A150F' }}>
              {profile.invitedCount}
            </span>
          </div>

          {/* WeChat Invite Message + Raw Link Copy Buttons */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#6E665A' }}>发到微信群 / 好友聊天</span>
            <div
              style={{
                padding: '7px 10px',
                borderRadius: 7,
                background: '#EFEBE3',
                border: '1px solid #DCD6C9',
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
                color: '#4F483E',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {shareUrl}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 7 }}>
              <button
                type="button"
                className="hw-btn"
                onClick={handleCopyWeChatText}
                style={{
                  width: '100%',
                  height: 38,
                  fontSize: 12,
                  fontWeight: 800,
                  background: 'linear-gradient(180deg, #E8F8EC 0%, #D5F0DC 100%)',
                  borderColor: '#76BA86',
                  color: '#175429',
                }}
              >
                {copiedWeChat ? (
                  <Check size={15} weight="bold" color="#1E7B3A" aria-hidden="true" />
                ) : (
                  <ChatCircleDots size={15} weight="fill" color="#1E7B3A" aria-hidden="true" />
                )}
                <span>{copiedWeChat ? '已复制微信口令' : '复制微信邀请文案'}</span>
              </button>
              <button
                type="button"
                className="hw-btn"
                onClick={handleCopyLink}
                style={{ width: '100%', height: 38, fontSize: 12 }}
              >
                {copiedLink ? <Check size={14} weight="bold" color="#2A9B4F" aria-hidden="true" /> : <Copy size={14} weight="bold" aria-hidden="true" />}
                <span>{copiedLink ? '已复制' : '仅复制链接'}</span>
              </button>
            </div>
          </div>

          {/* Decorative Bottom Thermal Barcode */}
          <div style={{ paddingTop: 6, borderTop: '1px dashed #D5CEC0' }}>
            <svg viewBox="0 0 280 22" style={{ width: '100%', height: 20 }} aria-hidden="true">
              {Array.from({ length: 58 }).map((_, i) => (
                <rect
                  key={i}
                  x={i * 4.8}
                  y={0}
                  width={((i * 13 + 7) % 3) + 1}
                  height={22}
                  fill="#1A150F"
                  opacity="0.86"
                />
              ))}
            </svg>
          </div>
        </div>

        {/* Footer Jet-Black `完成` Button */}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="hw-btn"
            onClick={() => { mechAudio.playKeyClick(); onClose(); }}
            style={{
              height: 36,
              padding: '0 20px',
              background: '#1A150F',
              borderColor: '#0D0B08',
              color: '#FFFFFF',
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
};
