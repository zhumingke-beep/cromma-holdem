import crypto from 'node:crypto';

export interface WeChatJssdkConfigResponse {
  enabled: boolean;
  appId?: string;
  timestamp?: number;
  nonceStr?: string;
  signature?: string;
}

interface CachedToken {
  value: string;
  expiresAt: number;
}

/**
 * Optional Zero-Dependency WeChat Official Account JSSDK Signer
 * - Configure `WECHAT_APP_ID` + `WECHAT_APP_SECRET` in production env to unlock
 *   custom rich thumbnail share cards in WeChat ("转发给朋友" / "朋友圈").
 * - When unset, returns `{ enabled: false }` cleanly with zero outbound traffic.
 */
export class WeChatJssdkService {
  private readonly appId: string;
  private readonly appSecret: string;
  private accessToken: CachedToken | null = null;
  private jsapiTicket: CachedToken | null = null;

  constructor(appId = process.env.WECHAT_APP_ID ?? '', appSecret = process.env.WECHAT_APP_SECRET ?? '') {
    this.appId = appId.trim();
    this.appSecret = appSecret.trim();
  }

  get isEnabled(): boolean {
    return Boolean(this.appId && this.appSecret);
  }

  private async getAccessToken(): Promise<string> {
    const now = Date.now();
    if (this.accessToken && this.accessToken.expiresAt > now) {
      return this.accessToken.value;
    }
    const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${encodeURIComponent(this.appId)}&secret=${encodeURIComponent(this.appSecret)}`;
    const res = await fetch(url);
    const data = (await res.json()) as { access_token?: string; expires_in?: number; errmsg?: string };
    if (!data.access_token) {
      throw new Error(`WeChat access_token error: ${data.errmsg ?? 'unknown'}`);
    }
    const ttlMs = Math.max(60, (data.expires_in ?? 7200) - 300) * 1000;
    this.accessToken = { value: data.access_token, expiresAt: now + ttlMs };
    return data.access_token;
  }

  private async getJsapiTicket(): Promise<string> {
    const now = Date.now();
    if (this.jsapiTicket && this.jsapiTicket.expiresAt > now) {
      return this.jsapiTicket.value;
    }
    const token = await this.getAccessToken();
    const url = `https://api.weixin.qq.com/cgi-bin/ticket/getticket?access_token=${encodeURIComponent(token)}&type=jsapi`;
    const res = await fetch(url);
    const data = (await res.json()) as { ticket?: string; expires_in?: number; errmsg?: string };
    if (!data.ticket) {
      throw new Error(`WeChat jsapi_ticket error: ${data.errmsg ?? 'unknown'}`);
    }
    const ttlMs = Math.max(60, (data.expires_in ?? 7200) - 300) * 1000;
    this.jsapiTicket = { value: data.ticket, expiresAt: now + ttlMs };
    return data.ticket;
  }

  async signUrl(rawUrl: string): Promise<WeChatJssdkConfigResponse> {
    if (!this.isEnabled) return { enabled: false };
    const cleanUrl = rawUrl.split('#')[0] ?? rawUrl;
    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      return { enabled: false };
    }
    const ticket = await this.getJsapiTicket();
    const nonceStr = crypto.randomBytes(8).toString('hex');
    const timestamp = Math.floor(Date.now() / 1000);
    const plain = `jsapi_ticket=${ticket}&noncestr=${nonceStr}&timestamp=${timestamp}&url=${cleanUrl}`;
    const signature = crypto.createHash('sha1').update(plain).digest('hex');

    return {
      enabled: true,
      appId: this.appId,
      timestamp,
      nonceStr,
      signature,
    };
  }
}
