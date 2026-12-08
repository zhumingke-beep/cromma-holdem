/**
 * Optional WeChat Official Account JSSDK Share Card Enhancer
 * - Only activates inside WeChat built-in browser (`MicroMessenger`)
 * - Queries `/api/wechat/jssdk?url=...`; when `WECHAT_APP_ID` is not set on server,
 *   silently no-ops with zero external script loads and zero console warnings.
 * - When configured with a Verified Service Account, automatically customizes
 *   WeChat "转发给朋友" & "分享到朋友圈" cards with dynamic room code & title!
 */

interface WxJssdkApi {
  config: (cfg: {
    debug?: boolean;
    appId: string;
    timestamp: number;
    nonceStr: string;
    signature: string;
    jsApiList: string[];
  }) => void;
  ready: (cb: () => void) => void;
  updateAppMessageShareData?: (data: WxSharePayload) => void;
  updateTimelineShareData?: (data: WxSharePayload) => void;
}

interface WxSharePayload {
  title: string;
  desc: string;
  link: string;
  imgUrl: string;
}

declare global {
  interface Window {
    wx?: WxJssdkApi;
  }
}

export function isWeChatBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /MicroMessenger/i.test(navigator.userAgent);
}

let sdkLoadPromise: Promise<WxJssdkApi | null> | null = null;
let configuredUrl: string | null = null;

function loadWxScript(): Promise<WxJssdkApi | null> {
  if (window.wx) return Promise.resolve(window.wx);
  if (sdkLoadPromise) return sdkLoadPromise;
  sdkLoadPromise = new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://res.wx.qq.com/open/js/jweixin-1.6.0.js';
    s.async = true;
    s.onload = () => resolve(window.wx ?? null);
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
  return sdkLoadPromise;
}

export async function syncWeChatShareCard(params: {
  roomCode?: string;
  tableName?: string;
  inviteCode?: string;
}): Promise<void> {
  if (typeof window === 'undefined') return;

  const title = params.roomCode
    ? `【房号 ${params.roomCode}】来「${params.tableName || '德州好友房'}」打两把！`
    : "Cromma Hold'em · 机械德州扑克";
  const desc = params.roomCode
    ? '微信内点开秒进好友桌，工业拟物发牌臂 + 彩虹激光弃牌 + 热敏小票结算！'
    : '1:1 机械拟物德州扑克：支持 8 大旗舰 AI 单人局与微信好友扫码联机开房。';

  // Keep page <title> synced so even native browser / WeChat bare-link shares show exact room info!
  document.title = title;

  if (!isWeChatBrowser()) return;

  const cleanUrl = window.location.href.split('#')[0]!;
  try {
    const res = await fetch(`/api/wechat/jssdk?url=${encodeURIComponent(cleanUrl)}`);
    if (!res.ok) return;
    const cfg = (await res.json()) as {
      enabled?: boolean;
      appId?: string;
      timestamp?: number;
      nonceStr?: string;
      signature?: string;
    };
    if (!cfg.enabled || !cfg.appId || !cfg.timestamp || !cfg.nonceStr || !cfg.signature) {
      return;
    }

    const wx = await loadWxScript();
    if (!wx) return;

    const base = `${window.location.origin}${window.location.pathname}`;
    const q = new URLSearchParams();
    if (params.roomCode) q.set('room', params.roomCode);
    if (params.inviteCode) q.set('invite', params.inviteCode);
    const link = q.toString() ? `${base}?${q.toString()}` : base;
    const imgUrl = `${window.location.origin}/share-icon.png`;

    if (configuredUrl !== cleanUrl) {
      configuredUrl = cleanUrl;
      wx.config({
        debug: false,
        appId: cfg.appId,
        timestamp: cfg.timestamp,
        nonceStr: cfg.nonceStr,
        signature: cfg.signature,
        jsApiList: ['updateAppMessageShareData', 'updateTimelineShareData'],
      });
    }

    wx.ready(() => {
      wx.updateAppMessageShareData?.({ title, desc, link, imgUrl });
      wx.updateTimelineShareData?.({ title, desc, link, imgUrl });
    });
  } catch {
    // Gracefully ignore when offline or JSSDK unconfigured
  }
}
