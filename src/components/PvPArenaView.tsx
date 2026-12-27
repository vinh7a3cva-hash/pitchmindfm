import { useEffect, useMemo, useState } from 'react';
import {
  Cloud,
  Copy,
  Crown,
  KeyRound,
  Play,
  RefreshCw,
  Shield,
  Swords,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import {
  createLivePvpRoom,
  getLivePvpRoom,
  joinLivePvpRoom,
  listPvpSquads,
  publishPvpSquad,
  type LivePvpRoom,
  type PvpSquadEntry,
} from '../services/backendClient';
import { playSuccessChime, playUiClick } from '../engine/soundEngine';
import { ClubBadge } from './MediaBadges';
import type { TacticalStyleId, Tactics } from '../types/game';

export function PvPArenaView() {
  const {
    userClubId,
    clubsById,
    tacticsByClub,
    currentAccount,
    managerName,
    startPvpMatch,
  } = useGameStore();

  const [cloudSquads, setCloudSquads] = useState<PvpSquadEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [liveRoom, setLiveRoom] = useState<LivePvpRoom | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [roomBusy, setRoomBusy] = useState(false);

  const userClub = userClubId ? clubsById[userClubId] : null;
  const userTactics = userClubId ? tacticsByClub[userClubId] : null;
  const isCloud = currentAccount?.mode === 'cloud';

  // Poll Live PvP Room while waiting for friend to join
  useEffect(() => {
    if (!liveRoom || liveRoom.status === 'ready') return;
    const id = window.setInterval(() => {
      void getLivePvpRoom(liveRoom.code).then((res) => {
        if (res.ok && res.room) {
          setLiveRoom(res.room);
          if (res.room.status === 'ready') playSuccessChime();
        }
      });
    }, 2500);
    return () => window.clearInterval(id);
  }, [liveRoom]);

  const handleCreateRoom = async () => {
    if (!userClub || !userTactics || !isCloud) {
      setFeedback({ ok: false, text: 'Cần đăng nhập tài khoản Cloud để tạo phòng mời bạn bè.' });
      return;
    }
    setRoomBusy(true);
    const res = await createLivePvpRoom({
      managerName,
      clubId: userClub.id,
      clubName: userClub.name,
      formationId: userTactics.formationId,
      styleId: userTactics.styleId,
      avgOvr: userClub.avgOvrTop11,
      tactics: userTactics,
    });
    setRoomBusy(false);
    if (res.ok && res.room) {
      playSuccessChime();
      setLiveRoom(res.room);
      setFeedback({ ok: true, text: `Đã tạo phòng ${res.room.code}! Gửi mã này cho bạn bè để vào đấu trực tiếp.` });
    } else {
      setFeedback({ ok: false, text: res.error ?? 'Không thể tạo phòng PvP.' });
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userClub || !userTactics || !isCloud || !joinCode.trim()) return;
    setRoomBusy(true);
    const res = await joinLivePvpRoom(joinCode, {
      managerName,
      clubId: userClub.id,
      clubName: userClub.name,
      formationId: userTactics.formationId,
      styleId: userTactics.styleId,
      avgOvr: userClub.avgOvrTop11,
      tactics: userTactics,
    });
    setRoomBusy(false);
    if (res.ok && res.room) {
      playSuccessChime();
      setLiveRoom(res.room);
      setJoinCode('');
      setFeedback({ ok: true, text: `Đã vào phòng ${res.room.code}! Sẵn sàng bấm Vào Trận 2D.` });
    } else {
      setFeedback({ ok: false, text: res.error ?? 'Mã phòng không đúng hoặc đã hết hạn.' });
    }
  };

  const loadArena = async () => {
    setLoading(true);
    const list = await listPvpSquads().catch(() => []);
    setCloudSquads(list);
    setLoading(false);
  };

  useEffect(() => {
    void loadArena();
  }, []);

  // Curated AI Tactical Bosses so players always have elite tactical benchmarks alongside human managers
  const aiBosses = useMemo<PvpSquadEntry[]>(() => {
    const allClubs = Object.values(clubsById);
    const findClub = (keyword: string) =>
      allClubs.find((c) => c.name.toLowerCase().includes(keyword.toLowerCase()));
    const specs: { kw: string; mgr: string; form: string; style: TacticalStyleId; elo: number }[] = [
      { kw: 'real madrid', mgr: 'HLV Huyền thoại (Ancelotti Style)', form: '4-3-3 DM Wide', style: 'vertical_tiki_taka', elo: 1280 },
      { kw: 'manchester city', mgr: 'HLV Kiểm soát (Pep Style)', form: '4-3-3 DM Wide', style: 'tiki_taka', elo: 1260 },
      { kw: 'barcelona', mgr: 'HLV High-Line (Flick Style)', form: '4-2-3-1 Wide', style: 'gegenpress', elo: 1230 },
      { kw: 'inter milan', mgr: 'HLV 3-5-2 (Inzaghi Style)', form: '3-5-2', style: 'fluid_counter', elo: 1200 },
    ];
    return specs
      .map((sp, i) => {
        const c = findClub(sp.kw);
        if (!c) return null;
        return {
          userId: `ai_boss_${i}`,
          username: 'ai_master',
          managerName: sp.mgr,
          clubId: c.id,
          clubName: c.name,
          formationId: sp.form,
          styleId: sp.style,
          avgOvr: c.avgOvrTop11,
          elo: sp.elo,
          wins: 18 - i * 2,
          draws: 3,
          losses: 2 + i,
          tactics: null,
          updatedAt: Date.now(),
          isAiBoss: true,
        } satisfies PvpSquadEntry;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [clubsById]);

  const combinedOpponents = useMemo(() => {
    return [...cloudSquads, ...aiBosses];
  }, [cloudSquads, aiBosses]);

  const myCloudEntry = useMemo(
    () => cloudSquads.find((s) => s.userId === currentAccount?.userId) ?? null,
    [cloudSquads, currentAccount]
  );

  const handlePublishSquad = async () => {
    if (!userClub || !userTactics) return;
    if (!isCloud) {
      setFeedback({
        ok: false,
        text: 'Hãy kết nối tài khoản Cloud (Render + Supabase) để đăng ký đội hình lên Đấu trường PvP toàn cầu.',
      });
      return;
    }
    setPublishing(true);
    setFeedback(null);
    const res = await publishPvpSquad({
      managerName,
      clubId: userClub.id,
      clubName: userClub.name,
      formationId: userTactics.formationId,
      styleId: userTactics.styleId,
      avgOvr: userClub.avgOvrTop11,
      tactics: userTactics,
    });
    setPublishing(false);
    if (res.ok && res.squads) {
      playSuccessChime();
      setCloudSquads(res.squads);
      setFeedback({
        ok: true,
        text: `Đã đăng ký ${userClub.name} (${userTactics.formationId}) lên Đấu trường PvP Toàn cầu! Mọi HLV khác giờ có thể thách đấu đội hình của bạn.`,
      });
    } else {
      setFeedback({ ok: false, text: res.error ?? 'Không thể đăng ký đội hình PvP.' });
    }
  };

  if (!userClub) return null;

  return (
    <div className="space-y-5 fm-fade-in">
      {/* Hero PvP Command Header */}
      <div className="fm-surface rounded-2xl p-5 border-indigo-500/40 bg-gradient-to-br from-indigo-950/60 via-slate-900/90 to-emerald-950/45 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-[11px] font-bold">
            <Swords className="w-3.5 h-3.5" />
            <span>ĐẤU TRƯỜNG PVP CHIẾN THUẬT TRỰC TUYẾN (ELO)</span>
          </div>
          <h2 className="text-xl font-black text-white">
            Thách Đấu Chiến Thuật 4 Lớp Với Các HLV Khác
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
            Đăng ký đội hình &amp; chiến thuật hiện tại của bạn lên Đấu trường để so tài trực tiếp 2D và leo bảng xếp hạng ELO toàn cầu. Các trận PvP hoàn toàn độc lập, không làm hao thể lực hay chấn thương cầu thủ ở mùa giải chính!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={() => {
              playUiClick();
              void loadArena();
            }}
            disabled={loading}
            className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
          <button
            onClick={handlePublishSquad}
            disabled={publishing}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-950/60 disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            {publishing
              ? 'Đang đăng ký...'
              : myCloudEntry
              ? 'Cập nhật Đội hình PvP'
              : 'Đăng ký Đội hình lên PvP'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold border ${
            feedback.ok
              ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-200'
              : 'bg-rose-500/15 border-rose-500/45 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Your PvP Profile Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="fm-surface rounded-xl p-3.5 flex items-center gap-3">
          <ClubBadge club={userClub} size="md" />
          <div className="min-w-0">
            <div className="text-[10px] text-slate-400 uppercase font-bold">CLB của bạn</div>
            <div className="font-black text-sm text-white truncate">{userClub.name}</div>
            <div className="text-[11px] text-emerald-400">
              {userTactics?.formationId ?? '4-3-3 DM Wide'} • OVR {userClub.avgOvrTop11}
            </div>
          </div>
        </div>
        <div className="fm-surface rounded-xl p-3.5">
          <div className="text-[10px] text-slate-400 uppercase font-bold flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            Điểm ELO PvP
          </div>
          <div className="text-2xl font-black text-amber-300 mt-1">
            {myCloudEntry?.elo ?? 1000}
          </div>
          <div className="text-[10px] text-slate-400">
            {myCloudEntry ? 'Đã ghi danh Toàn cầu' : 'Chưa đăng ký đội hình'}
          </div>
        </div>
        <div className="fm-surface rounded-xl p-3.5">
          <div className="text-[10px] text-slate-400 uppercase font-bold flex items-center gap-1">
            <Shield className="w-3.5 h-3.5 text-sky-400" />
            Thành tích PvP
          </div>
          <div className="text-lg font-black text-white mt-1">
            <span className="text-emerald-400">{myCloudEntry?.wins ?? 0}T</span> -{' '}
            <span className="text-slate-300">{myCloudEntry?.draws ?? 0}H</span> -{' '}
            <span className="text-rose-400">{myCloudEntry?.losses ?? 0}B</span>
          </div>
          <div className="text-[10px] text-slate-400">Thắng / Hòa / Bại</div>
        </div>
        <div className="fm-surface rounded-xl p-3.5">
          <div className="text-[10px] text-slate-400 uppercase font-bold flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-emerald-400" />
            HLV Online
          </div>
          <div className="text-2xl font-black text-emerald-300 mt-1">
            {cloudSquads.length}
          </div>
          <div className="text-[10px] text-slate-400 flex items-center gap-1">
            <Cloud className="w-3 h-3 text-emerald-400" />
            {isCloud ? 'Kết nối Cloud PvP' : 'Chế độ Offline'}
          </div>
        </div>
      </div>

      {/* Live Invite Room Card (Challenge a Friend by 6-Char Room Code) */}
      <div className="fm-surface rounded-2xl p-4 border-sky-500/35 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-sm text-sky-300">
            <KeyRound className="w-4 h-4" />
            <span>Phòng Đấu Bạn Bè (Mã mời trực tiếp)</span>
          </div>
          {!liveRoom && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleCreateRoom}
                disabled={roomBusy || !isCloud}
                className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer disabled:opacity-45"
              >
                + Tạo Phòng Mời
              </button>
              <form onSubmit={handleJoinRoom} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Nhập mã (VD: PM-7K4X)"
                  maxLength={7}
                  className="w-40 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono uppercase focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={roomBusy || !isCloud || joinCode.trim().length < 6}
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-45"
                >
                  Vào Phòng
                </button>
              </form>
            </div>
          )}
        </div>

        {liveRoom ? (
          <div className="rounded-xl bg-slate-950/80 border border-sky-500/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/50 text-sky-200 font-mono font-black text-sm tracking-wider">
                  {liveRoom.code}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(liveRoom.code);
                    setFeedback({ ok: true, text: `Đã sao chép mã phòng ${liveRoom.code}!` });
                  }}
                  className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer"
                  title="Sao chép mã phòng"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    liveRoom.status === 'ready'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-500/20 text-amber-300 animate-pulse'
                  }`}
                >
                  {liveRoom.status === 'ready' ? 'Đủ 2 HLV — Sẵn sàng đá!' : 'Đang chờ bạn bè nhập mã...'}
                </span>
              </div>
              <div className="text-slate-300">
                <strong>{liveRoom.host.managerName}</strong> ({liveRoom.host.clubName} • {liveRoom.host.formationId})
                {' '}vs{' '}
                {liveRoom.guest ? (
                  <>
                    <strong>{liveRoom.guest.managerName}</strong> ({liveRoom.guest.clubName} • {liveRoom.guest.formationId})
                  </>
                ) : (
                  <span className="text-slate-500">Đang chờ đối thủ...</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {liveRoom.status === 'ready' && liveRoom.guest && (
                <button
                  onClick={() => {
                    const opp =
                      liveRoom.host.userId === currentAccount?.userId ? liveRoom.guest! : liveRoom.host;
                    playSuccessChime();
                    startPvpMatch({
                      userId: opp.userId,
                      managerName: opp.managerName,
                      clubId: opp.clubId,
                      formationId: opp.formationId,
                      styleId: (opp.styleId as TacticalStyleId) || 'gegenpress',
                      tactics: (opp.tactics as Tactics | undefined) ?? undefined,
                    });
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black inline-flex items-center gap-1.5 cursor-pointer shadow"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Vào Trận 2D Ngay
                </button>
              )}
              <button
                onClick={() => setLiveRoom(null)}
                className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-white cursor-pointer"
              >
                Rời phòng
              </button>
            </div>
          </div>
        ) : (
          <p className="text-slate-400">
            Tạo phòng để lấy mã 6 ký tự (VD: <code className="text-sky-300">PM-7K4X</code>) gửi cho bạn bè. Khi cả hai vào phòng, hệ thống tự đồng bộ đội hình &amp; chiến thuật 4 lớp của nhau để so tài trực tiếp trên sân 2D!
          </p>
        )}
      </div>

      {/* Opponents & ELO Ranking Table */}
      <div className="fm-surface rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-white flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-400" />
            <span>Danh sách Đối thủ &amp; Bảng xếp hạng ELO PvP</span>
          </h3>
          <span className="text-[11px] text-slate-400">
            {cloudSquads.length} HLV thật • {aiBosses.length} Boss Chiến thuật
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {combinedOpponents.map((opp, idx) => {
            const club = clubsById[opp.clubId];
            const isMe = opp.userId === currentAccount?.userId;
            return (
              <div
                key={`${opp.userId}-${idx}`}
                className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 transition ${
                  isMe
                    ? 'bg-emerald-500/12 border-emerald-500/45'
                    : opp.isAiBoss
                    ? 'bg-slate-950/65 border-amber-500/30 hover:border-amber-400/60'
                    : 'bg-slate-950/75 border-indigo-500/35 hover:border-indigo-400/70'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-7 text-center font-black text-xs text-slate-400 shrink-0">
                    #{idx + 1}
                  </div>
                  <ClubBadge club={club} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-sm text-white truncate">
                        {opp.managerName}
                      </span>
                      {opp.isAiBoss ? (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-black">
                          BOSS AI
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/25 text-indigo-200 text-[9px] font-black">
                          @{opp.username}
                        </span>
                      )}
                      {isMe && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-300 text-[9px] font-black">
                          BẠN
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {opp.clubName} • {opp.formationId} • OVR {opp.avgOvr} •{' '}
                      <span className="text-emerald-400 font-semibold">{opp.wins}T</span>-
                      {opp.draws}H-
                      <span className="text-rose-400">{opp.losses}B</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="text-right">
                    <div className="font-black text-sm text-amber-300 leading-none">{opp.elo}</div>
                    <div className="text-[9px] text-slate-500 uppercase mt-0.5">ELO</div>
                  </div>
                  <button
                    disabled={isMe}
                    onClick={() => {
                      playSuccessChime();
                      startPvpMatch({
                        userId: opp.userId,
                        managerName: opp.managerName,
                        clubId: opp.clubId,
                        formationId: opp.formationId,
                        styleId: (opp.styleId as TacticalStyleId) || 'gegenpress',
                        tactics: (opp.tactics as Tactics | undefined) ?? undefined,
                      });
                    }}
                    className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-35 disabled:cursor-default transition"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Thách đấu</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
