import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  HandReceipt,
  LeaderboardPayload,
  PlayerActionInput,
  TableSnapshot,
  TableSummary,
  UserProfile,
} from '@cromma-holdem/shared';
import { mechAudio, type SoundSettings } from './audio/mechSynth';
import { BuyInModal } from './components/BuyInModal';
import { CreateRoomModal } from './components/CreateRoomModal';
import { HistoryModal } from './components/HistoryModal';
import { InviteModal } from './components/InviteModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { LobbyView } from './components/LobbyView';
import { SettingsModal } from './components/SettingsModal';
import { TableView } from './components/TableView';
import { CrommaPokerClient, type ConnectionStatus } from './net/client';
import { syncWeChatShareCard } from './net/wechatShare';

const INITIAL_PROFILE: UserProfile = {
  playerId: 'local_hero',
  name: localStorage.getItem('cromma_player_name') || 'Player',
  avatarColor: '#6B7B8C',
  avatarInitial: (localStorage.getItem('cromma_player_name') || 'P').slice(0, 1).toUpperCase(),
  agentBadge: 'Cromma Mobile',
  coins: 2000,
  handsPlayed: 0,
  handsWon: 0,
  netProfit: 0,
  biggestPot: 0,
  inviteCode: 'DC156F',
  invitedCount: 0,
  lastReliefAt: 0,
};

export const App: React.FC = () => {
  const clientRef = useRef<CrommaPokerClient | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [profile, setProfile] = useState<UserProfile>(INITIAL_PROFILE);
  const [tables, setTables] = useState<TableSummary[]>([]);
  const [snapshot, setSnapshot] = useState<TableSnapshot | null>(null);
  const [history, setHistory] = useState<HandReceipt[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardPayload | null>(null);
  const [sound, setSound] = useState<SoundSettings>(() => mechAudio.getSettings());

  // Modals
  const [showHistory, setShowHistory] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [buyInSeat, setBuyInSeat] = useState<number | null>(null);
  const [buyInIsRebuy, setBuyInIsRebuy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const lastHeroSeatRef = useRef<{ tableId: string; seatIndex: number; chips: number } | null>(null);
  const manualStandUpRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  useEffect(() => {
    const client = new CrommaPokerClient({
      onStatus: setStatus,
      onProfile: setProfile,
      onLobby: setTables,
      onSnapshot: setSnapshot,
      onHistory: setHistory,
      onLeaderboard: setLeaderboard,
      onRoomCreated: (tableId, roomCode) => {
        setShowCreateRoom(false);
        client.joinTable(tableId);
        setShowInvite(true);
        showToast(`私人好友房已创建 · 房号 ${roomCode}`);
      },
      onError: showToast,
    });
    clientRef.current = client;

    // Queue QR/WeChat invite room code BEFORE connect so it joins the instant `welcome` arrives!
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      client.queueRoomCode(roomParam);
      showToast(`正在直达好友房 ${roomParam.toUpperCase()}...`);
    }

    client.connect();

    return () => {
      client.disconnect();
    };
  }, [showToast]);

  // Sync browser URL (?room=XXXXXX) & WeChat share card metadata so native WeChat "··· 转发给朋友" lands directly in the friend room!
  useEffect(() => {
    const url = new URL(window.location.href);
    if (snapshot?.roomCode) {
      if (url.searchParams.get('room') !== snapshot.roomCode) {
        url.searchParams.set('room', snapshot.roomCode);
        if (profile.inviteCode) url.searchParams.set('invite', profile.inviteCode);
        window.history.replaceState({}, '', url.toString());
      }
    } else if (url.searchParams.has('room') && !snapshot) {
      // Only clear once user explicitly leaves back to lobby (keep while pending auto-join)
    }

    void syncWeChatShareCard({
      roomCode: snapshot?.roomCode,
      tableName: snapshot?.name,
      inviteCode: profile.inviteCode,
    });
  }, [snapshot?.roomCode, snapshot?.name, snapshot, profile.inviteCode]);

  // Auto-open 1-tap Rebuy modal right on Hero's previous seat whenever Hero busts out in an online / friend room!
  useEffect(() => {
    if (!snapshot || snapshot.mode === 'single') {
      lastHeroSeatRef.current = null;
      return;
    }

    if (snapshot.heroSeatIndex !== null) {
      const seat = snapshot.seats[snapshot.heroSeatIndex];
      lastHeroSeatRef.current = {
        tableId: snapshot.tableId,
        seatIndex: snapshot.heroSeatIndex,
        chips: seat?.chips ?? 0,
      };
      manualStandUpRef.current = false;
      return;
    }

    const prev = lastHeroSeatRef.current;
    if (prev && prev.tableId === snapshot.tableId && prev.chips <= 0 && !manualStandUpRef.current) {
      const preferredOpen = snapshot.seats[prev.seatIndex]?.playerId === null;
      const targetSeat = preferredOpen
        ? prev.seatIndex
        : snapshot.seats.findIndex((s) => s.playerId === null);
      lastHeroSeatRef.current = null;
      if (targetSeat >= 0) {
        setBuyInSeat(targetSeat);
        setBuyInIsRebuy(true);
      }
    } else if (prev && prev.tableId !== snapshot.tableId) {
      lastHeroSeatRef.current = null;
    }
  }, [snapshot]);

  const handleJoinTable = useCallback((tableId: string) => {
    clientRef.current?.joinTable(tableId);
  }, []);

  const handleLeaveTable = useCallback(() => {
    clientRef.current?.leaveTable();
    setSnapshot(null);
    setBuyInSeat(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has('room')) {
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const handleAction = useCallback((action: PlayerActionInput) => {
    clientRef.current?.act(action);
  }, []);

  const handleShowCards = useCallback(() => {
    mechAudio.playKeyClick(1.1);
    clientRef.current?.showWinnerCards();
  }, []);

  const handleOpenHistory = useCallback(() => {
    clientRef.current?.requestHistory(snapshot?.tableId);
    setShowHistory(true);
  }, [snapshot?.tableId]);

  const handleOpenLeaderboard = useCallback(() => {
    clientRef.current?.requestLeaderboard();
    setShowLeaderboard(true);
  }, []);

  const handleSoundChange = useCallback((patch: Partial<SoundSettings>) => {
    setSound(mechAudio.updateSettings(patch));
  }, []);

  const handleToggleMute = useCallback(() => {
    setSound((prev) => {
      const next = mechAudio.updateSettings({ muted: !prev.muted });
      if (!next.muted) {
        mechAudio.unlockFromGesture();
        mechAudio.playChime(false);
      }
      return next;
    });
  }, []);

  const handleServerUrlChange = useCallback(
    (url: string) => {
      if (url) localStorage.setItem('cromma_server_url', url);
      else localStorage.removeItem('cromma_server_url');
      clientRef.current?.connect();
      showToast(url ? `正在连接自定义节点 ${url}` : '已恢复默认联机节点');
    },
    [showToast],
  );

  return (
    <>
      {snapshot ? (
        <TableView
          snapshot={snapshot}
          connectionStatus={status}
          onAction={handleAction}
          onShowCards={handleShowCards}
          onLeave={handleLeaveTable}
          onStandUp={() => {
            manualStandUpRef.current = true;
            clientRef.current?.standUp();
          }}
          onOpenHistory={handleOpenHistory}
          onOpenInvite={() => setShowInvite(true)}
          onOpenSettings={() => setShowSettings(true)}
          onSitSeatClick={(seatIdx) => {
            setBuyInIsRebuy(false);
            setBuyInSeat(seatIdx);
          }}
          muted={sound.muted}
          onToggleMute={handleToggleMute}
        />
      ) : (
        <LobbyView
          tables={tables}
          profile={profile}
          connectionStatus={status}
          onJoinTable={handleJoinTable}
          onOpenLeaderboard={handleOpenLeaderboard}
          onOpenCreateRoom={() => setShowCreateRoom(true)}
          onJoinByCode={(code) => clientRef.current?.joinByRoomCode(code)}
          onOpenSettings={() => setShowSettings(true)}
          muted={sound.muted}
          onToggleMute={handleToggleMute}
        />
      )}

      {showHistory && (
        <HistoryModal
          receipts={history}
          heroPlayerId={profile.playerId}
          onClose={() => setShowHistory(false)}
        />
      )}

      {showInvite && (
        <InviteModal
          profile={profile}
          roomCode={snapshot?.roomCode}
          tableName={snapshot?.name}
          onClose={() => setShowInvite(false)}
        />
      )}

      {showLeaderboard && (
        <LeaderboardModal
          data={leaderboard}
          onRefresh={() => clientRef.current?.requestLeaderboard()}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      {showCreateRoom && (
        <CreateRoomModal
          onCreate={(p) => clientRef.current?.createPrivateRoom(p)}
          onClose={() => setShowCreateRoom(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          profile={profile}
          sound={sound}
          onSoundChange={handleSoundChange}
          onUpdateProfile={(p) => clientRef.current?.updateProfile(p)}
          onClaimRelief={() => clientRef.current?.claimRelief()}
          onServerUrlChange={handleServerUrlChange}
          onClose={() => setShowSettings(false)}
        />
      )}

      {buyInSeat !== null && snapshot && (
        <BuyInModal
          seatIndex={buyInSeat}
          tableName={snapshot.name}
          buyInRange={snapshot.buyInRange}
          userCoins={profile.coins}
          isRebuy={buyInIsRebuy}
          onClaimRelief={() => {
            clientRef.current?.claimRelief();
            showToast('已免费领取 2,000 救济金！');
          }}
          onConfirm={(seatIdx, buyIn) => {
            clientRef.current?.sitDown(seatIdx, buyIn);
            setBuyInSeat(null);
            setBuyInIsRebuy(false);
          }}
          onClose={() => {
            setBuyInSeat(null);
            setBuyInIsRebuy(false);
          }}
        />
      )}

      {/* Tactile Toast Banner */}
      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            top: 'calc(var(--safe-top) + 14px)',
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '8px 16px',
            borderRadius: 99,
            background: '#1A150F',
            color: '#FFFDFB',
            border: '1px solid #4A4236',
            boxShadow: '0 10px 26px rgba(0,0,0,0.28)',
            fontSize: 12.5,
            fontWeight: 700,
            zIndex: 200,
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          {toast}
        </div>
      )}
    </>
  );
};
