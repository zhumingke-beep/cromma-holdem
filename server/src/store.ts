import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  HandReceipt,
  LeaderboardEntry,
  LeaderboardPayload,
  UserProfile,
} from '@cromma-holdem/shared';

interface StoredUser extends UserProfile {
  token: string;
  isSeed?: boolean;
}

interface DbSchema {
  users: Record<string, StoredUser>;
  receipts: HandReceipt[];
}

const AVATAR_PALETTE = [
  '#6B7B8C',
  '#4D6BFE',
  '#D97757',
  '#2A9B4F',
  '#5B45FA',
  '#E13D64',
  '#B68B3A',
  '#2B6E99',
];

function makeInviteCode(): string {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function createSeedUsers(): Record<string, StoredUser> {
  const seeds: Array<{
    id: string;
    name: string;
    color: string;
    coins: number;
    net: number;
    hands: number;
    won: number;
    biggest: number;
  }> = [
    { id: 'seed_1', name: 'kuku', color: '#4B5563', coins: 18206, net: 17498, hands: 1098, won: 492, biggest: 4155 },
    { id: 'seed_2', name: 'kiroo', color: '#D97757', coins: 17935, net: 11364, hands: 642, won: 318, biggest: 3466 },
    { id: 'seed_3', name: 'Re', color: '#6B7280', coins: 14120, net: 8940, hands: 411, won: 215, biggest: 2890 },
    { id: 'seed_4', name: 'Momo', color: '#4D6BFE', coins: 11850, net: 6420, hands: 305, won: 162, biggest: 2310 },
    { id: 'seed_5', name: 'Vega', color: '#2A9B4F', coins: 9640, net: 4815, hands: 218, won: 114, biggest: 1980 },
    { id: 'seed_6', name: 'Nori', color: '#5B45FA', coins: 7420, net: 3120, hands: 140, won: 84, biggest: 1640 },
    { id: 'seed_7', name: 'Sora', color: '#E13D64', coins: 5890, net: 1950, hands: 96, won: 51, biggest: 1290 },
    { id: 'seed_8', name: 'Aki', color: '#B68B3A', coins: 4320, net: 1120, hands: 64, won: 35, biggest: 960 },
  ];

  const out: Record<string, StoredUser> = {};
  for (const s of seeds) {
    out[s.id] = {
      playerId: s.id,
      token: `seed_${s.id}`,
      name: s.name,
      avatarColor: s.color,
      avatarInitial: s.name.slice(0, 1).toUpperCase(),
      agentBadge: 'Claude Code',
      coins: s.coins,
      handsPlayed: s.hands,
      handsWon: s.won,
      netProfit: s.net,
      biggestPot: s.biggest,
      inviteCode: makeInviteCode(),
      invitedCount: 0,
      lastReliefAt: 0,
      isSeed: true,
    };
  }
  return out;
}

export class PersistentStore {
  private readonly filePath: string;
  private db: DbSchema;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.filePath = path.join(dataDir, 'db.json');
    this.db = this.load();
  }

  private load(): DbSchema {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as DbSchema;
        if (parsed && parsed.users && Array.isArray(parsed.receipts)) {
          return parsed;
        }
      }
    } catch {
      // Fall back to fresh DB
    }
    const fresh: DbSchema = {
      users: createSeedUsers(),
      receipts: [],
    };
    this.flushSync(fresh);
    return fresh;
  }

  private flushSync(data: DbSchema = this.db): void {
    try {
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // Ignore transient fs errors on Windows
    }
  }

  private scheduleSave(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flushSync();
    }, 500);
  }

  flushNow(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.flushSync();
  }

  private toPublic(u: StoredUser): UserProfile {
    const { token: _t, isSeed: _s, ...profile } = u;
    return { ...profile };
  }

  authUser(params: {
    token?: string;
    name?: string;
    avatarColor?: string;
    agentBadge?: string;
    inviteRef?: string;
  }): { token: string; profile: UserProfile } {
    if (params.token) {
      const existing = Object.values(this.db.users).find((u) => u.token === params.token);
      if (existing) {
        if (params.name && params.name.trim()) {
          existing.name = params.name.trim().slice(0, 18);
          existing.avatarInitial = existing.name.slice(0, 1).toUpperCase();
        }
        if (params.avatarColor) existing.avatarColor = params.avatarColor;
        if (params.agentBadge !== undefined) existing.agentBadge = params.agentBadge.slice(0, 20);
        this.scheduleSave();
        return { token: existing.token, profile: this.toPublic(existing) };
      }
    }

    const playerId = `u_${crypto.randomBytes(6).toString('hex')}`;
    const token = crypto.randomBytes(18).toString('hex');
    const cleanName = (params.name?.trim() || `Player ${playerId.slice(-4).toUpperCase()}`).slice(0, 18);
    const color =
      params.avatarColor || AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)]!;

    const user: StoredUser = {
      playerId,
      token,
      name: cleanName,
      avatarColor: color,
      avatarInitial: cleanName.slice(0, 1).toUpperCase(),
      agentBadge: (params.agentBadge ?? 'Cromma Mobile').slice(0, 20),
      coins: 2000,
      handsPlayed: 0,
      handsWon: 0,
      netProfit: 0,
      biggestPot: 0,
      inviteCode: makeInviteCode(),
      invitedCount: 0,
      lastReliefAt: 0,
    };

    if (params.inviteRef) {
      const inviter = Object.values(this.db.users).find(
        (u) => u.inviteCode.toUpperCase() === params.inviteRef!.trim().toUpperCase(),
      );
      if (inviter) {
        inviter.invitedCount += 1;
        inviter.coins += 200;
      }
    }

    this.db.users[playerId] = user;
    this.scheduleSave();
    return { token, profile: this.toPublic(user) };
  }

  getUser(playerId: string): UserProfile | null {
    const u = this.db.users[playerId];
    return u ? this.toPublic(u) : null;
  }

  updateProfile(
    playerId: string,
    patch: { name?: string; avatarColor?: string; agentBadge?: string },
  ): UserProfile | null {
    const u = this.db.users[playerId];
    if (!u) return null;
    if (patch.name && patch.name.trim()) {
      u.name = patch.name.trim().slice(0, 18);
      u.avatarInitial = u.name.slice(0, 1).toUpperCase();
    }
    if (patch.avatarColor) u.avatarColor = patch.avatarColor;
    if (patch.agentBadge !== undefined) u.agentBadge = patch.agentBadge.slice(0, 20);
    this.scheduleSave();
    return this.toPublic(u);
  }

  adjustCoins(playerId: string, delta: number): { ok: boolean; balance: number } {
    const u = this.db.users[playerId];
    if (!u) return { ok: false, balance: 0 };
    if (u.coins + delta < 0) return { ok: false, balance: u.coins };
    u.coins += delta;
    this.scheduleSave();
    return { ok: true, balance: u.coins };
  }

  claimRelief(playerId: string): { ok: boolean; message?: string; profile?: UserProfile } {
    const u = this.db.users[playerId];
    if (!u) return { ok: false, message: '未找到账号' };
    if (u.coins >= 300) {
      return { ok: false, message: '当前金币不少于 300，暂无需领取救济金' };
    }
    const now = Date.now();
    const cooldownMs = 60 * 60 * 1000; // 1 hour
    if (now - u.lastReliefAt < cooldownMs) {
      const mins = Math.ceil((cooldownMs - (now - u.lastReliefAt)) / 60000);
      return { ok: false, message: `请在 ${mins} 分钟后再领取救济金` };
    }
    u.coins += 1000;
    u.lastReliefAt = now;
    this.scheduleSave();
    return { ok: true, profile: this.toPublic(u) };
  }

  recordHandSettlement(receipt: HandReceipt, chipChanges: Map<string, number>, countForStats: boolean): void {
    this.db.receipts.unshift(receipt);
    if (this.db.receipts.length > 200) {
      this.db.receipts = this.db.receipts.slice(0, 200);
    }

    if (countForStats) {
      for (const [playerId, delta] of chipChanges.entries()) {
        const u = this.db.users[playerId];
        if (!u) continue;
        u.handsPlayed += 1;
        u.netProfit += delta;
        const won = receipt.winners.find((w) => w.playerId === playerId);
        if (won) {
          u.handsWon += 1;
          if (won.amountWon > u.biggestPot) {
            u.biggestPot = won.amountWon;
          }
        }
      }
    }

    this.scheduleSave();
  }

  getHistory(tableId?: string): HandReceipt[] {
    if (!tableId) return this.db.receipts.slice(0, 40);
    return this.db.receipts.filter((r) => r.tableId === tableId).slice(0, 40);
  }

  getLeaderboard(viewerPlayerId: string | null): LeaderboardPayload {
    const all = Object.values(this.db.users);

    const makeList = (
      sorted: StoredUser[],
      valueFn: (u: StoredUser) => number,
      displayFn: (u: StoredUser) => string,
      includeHands: boolean,
    ): LeaderboardEntry[] =>
      sorted.slice(0, 20).map((u, idx) => ({
        rank: idx + 1,
        playerId: u.playerId,
        name: u.name,
        avatarColor: u.avatarColor,
        avatarInitial: u.avatarInitial,
        value: valueFn(u),
        displayValue: displayFn(u),
        handsPlayed: includeHands ? u.handsPlayed : undefined,
      }));

    const byCoins = [...all].sort((a, b) => b.coins - a.coins);
    const byNet = [...all]
      .filter((u) => u.handsPlayed > 0)
      .sort((a, b) => b.netProfit - a.netProfit);
    const byWinRate = [...all]
      .filter((u) => u.handsPlayed >= 5)
      .sort((a, b) => b.handsWon / b.handsPlayed - a.handsWon / a.handsPlayed);
    const byBiggest = [...all]
      .filter((u) => u.biggestPot > 0)
      .sort((a, b) => b.biggestPot - a.biggestPot);

    let myNetRank: number | null = null;
    if (viewerPlayerId) {
      const idx = byNet.findIndex((u) => u.playerId === viewerPlayerId);
      if (idx >= 0 && idx < 100 && (byNet[idx]?.handsPlayed ?? 0) > 0) {
        myNetRank = idx + 1;
      }
    }

    return {
      coinBalance: makeList(byCoins, (u) => u.coins, (u) => u.coins.toLocaleString('en-US'), false),
      netProfit: makeList(
        byNet,
        (u) => u.netProfit,
        (u) => `${u.netProfit >= 0 ? '+' : ''}${u.netProfit.toLocaleString('en-US')}`,
        true,
      ),
      winRate: makeList(
        byWinRate,
        (u) => Math.round((u.handsWon / Math.max(1, u.handsPlayed)) * 1000) / 10,
        (u) => `${((u.handsWon / Math.max(1, u.handsPlayed)) * 100).toFixed(1)}%`,
        true,
      ),
      biggestPot: makeList(
        byBiggest,
        (u) => u.biggestPot,
        (u) => u.biggestPot.toLocaleString('en-US'),
        true,
      ),
      myNetRank,
    };
  }
}
