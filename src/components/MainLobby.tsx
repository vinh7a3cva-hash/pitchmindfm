import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Cloud,
  Compass,
  Crown,
  Flame,
  FolderOpen,
  Globe2,
  LogIn,
  LogOut,
  Music,
  Play,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { SAVE_SLOT_IDS, type SaveSlotId } from '../store/persistence';
import { isSoundEnabled, playSuccessChime, playUiClick, setSoundEnabled } from '../engine/soundEngine';
import { ClubBadge, PlayerAvatar } from './MediaBadges';
import { CloudSyncModal } from './CloudSyncModal';

export type CareerPresetMode = 'all' | 'elite' | 'rebuild' | 'underdog';

interface MainLobbyProps {
  onOpenMusic?: () => void;
  onOpenClubSelect: (preset: CareerPresetMode, preselectClubId?: string, targetSlotId?: SaveSlotId) => void;
}

export function MainLobby({ onOpenMusic, onOpenClubSelect }: MainLobbyProps) {
  const {
    leagues,
    clubsById,
    playersById,
    cloudSyncing,
    backendOnline,
    currentAccount,
    saveSlots,
    refreshAccountSlots,
    loginAccountSession,
    registerAccountSession,
    logoutAccountSession,
    loadSavedGame,
    deleteSaveSlot,
  } = useGameStore();

  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [showSlotManager, setShowSlotManager] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);

  // Account Login / Register form state (when not signed in)
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authSlowHint, setAuthSlowHint] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const latestSlot = saveSlots[0] ?? null;
  const savedClub = latestSlot ? clubsById[latestSlot.clubId] : null;
  const totalClubs = Object.keys(clubsById).length;
  const totalPlayers = Object.keys(playersById).length;

  const firstEmptySlot = useMemo<SaveSlotId>(() => {
    const used = new Set(saveSlots.map((s) => s.slotId));
    return SAVE_SLOT_IDS.find((id) => !used.has(id)) ?? 'slot_1';
  }, [saveSlots]);

  // Showcase 6 iconic global stars currently active in the Dec 2026 database
  const featuredStars = useMemo(() => {
    const names = [
      'Kylian Mbappé',
      'Lamine Yamal',
      'Erling Haaland',
      'Mohamed Salah',
      'Lionel Messi',
      'Cristiano Ronaldo',
    ];
    const all = Object.values(playersById);
    const picked = names
      .map((n) => all.find((p) => p.name.toLowerCase() === n.toLowerCase() && p.clubId))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
    if (picked.length < 6) {
      const top = [...all]
        .filter((p) => p.clubId && !picked.some((x) => x.id === p.id))
        .sort((a, b) => b.ca - a.ca)
        .slice(0, 6 - picked.length);
      picked.push(...top);
    }
    return picked;
  }, [playersById]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
    if (next) playUiClick();
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    setAuthSlowHint(false);
    const slowTimer = window.setTimeout(() => setAuthSlowHint(true), 3500);
    const res =
      authTab === 'register'
        ? await registerAccountSession(username, password)
        : await loginAccountSession(username, password);
    window.clearTimeout(slowTimer);
    setAuthBusy(false);
    setAuthSlowHint(false);
    if (!res.ok) {
      setAuthError(res.error ?? 'Không thể xác thực tài khoản.');
      return;
    }
    playSuccessChime();
    setPassword('');
  };

  return (
    <div className="min-h-dvh flex flex-col justify-between text-slate-100">
      {/* Top Broadcast Title Bar */}
      <header className="px-4 sm:px-6 pb-3.5 safe-top flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-slate-950/55 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <img
            src="/icons/icon.svg"
            alt="PitchMind FM"
            width={40}
            height={40}
            className="w-10 h-10 rounded-xl shadow-lg shadow-emerald-950/60"
          />
          <div>
            <div className="font-black text-lg tracking-tight text-white leading-none">
              PITCHMIND <span className="text-emerald-400">FM</span>
            </div>
            <div className="text-[11px] text-slate-300 mt-0.5 tracking-wide">
              MÙA GIẢI 2026/27 • CẬP NHẬT 27/12/2026
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {onOpenMusic && (
            <button
              onClick={() => {
                playUiClick();
                onOpenMusic();
              }}
              className="p-2 rounded-xl bg-indigo-950/80 hover:bg-indigo-900/85 border border-indigo-500/45 text-indigo-200 hover:text-white cursor-pointer transition"
              title="Mở trình phát nhạc nền"
              aria-label="Mở trình phát nhạc nền"
            >
              <Music className="w-4 h-4 text-indigo-300" />
            </button>
          )}
          <button
            onClick={toggleSound}
            className="p-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-slate-200 cursor-pointer transition"
            title={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh sân đấu'}
            aria-label={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}
          >
            {soundOn ? (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-500" />
            )}
          </button>

          {cloudSyncing && (
            <span className="px-3 py-2 rounded-xl bg-sky-950/80 border border-sky-500/40 text-sky-200 font-semibold inline-flex items-center gap-2 text-xs">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400" />
              <span>Đang kết nối Cloud &amp; nạp ô lưu...</span>
            </span>
          )}

          {currentAccount && (
            <>
              <button
                onClick={() => {
                  playUiClick();
                  setShowSlotManager((v) => !v);
                }}
                className="px-3 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-slate-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                <span>Tiến trình đã lưu ({saveSlots.length}/5)</span>
              </button>

              <button
                onClick={() => {
                  playUiClick();
                  setShowAccountModal(true);
                }}
                className="px-3 py-2 rounded-xl bg-emerald-950/75 hover:bg-emerald-900/80 border border-emerald-500/40 text-emerald-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                {currentAccount.mode === 'cloud' ? (
                  <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span>@{currentAccount.username}</span>
              </button>

              <button
                onClick={() => {
                  playUiClick();
                  void logoutAccountSession();
                }}
                className="px-3 py-2 rounded-xl bg-slate-900/80 hover:bg-rose-950/75 border border-white/15 hover:border-rose-500/45 text-slate-300 hover:text-rose-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
                title="Đăng xuất để đổi tài khoản khác"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Đăng xuất</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Expandable 5-Slot Account Save Manager Drawer */}
      {currentAccount && showSlotManager && (
        <div className="max-w-7xl w-full mx-auto px-6 pt-5 fm-fade-in">
          <div className="fm-surface rounded-2xl p-4 space-y-3 border-amber-400/35">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-sm text-white flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-amber-400" />
                <span>5 Ô Tiến trình của tài khoản @{currentAccount.username}</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    playUiClick();
                    void refreshAccountSlots();
                  }}
                  className="text-xs text-sky-300 hover:text-sky-200 inline-flex items-center gap-1 font-semibold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncing ? 'animate-spin' : ''}`} />
                  Đồng bộ Cloud
                </button>
                <button
                  onClick={() => setShowSlotManager(false)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {SAVE_SLOT_IDS.map((slotId, idx) => {
                const slot = saveSlots.find((s) => s.slotId === slotId);
                const c = slot ? clubsById[slot.clubId] : null;
                return (
                  <div
                    key={slotId}
                    className={`rounded-xl p-3 border flex flex-col justify-between gap-2.5 text-xs ${
                      slot
                        ? 'bg-slate-950/75 border-sky-500/35'
                        : 'bg-slate-950/45 border-dashed border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
                        Ô #{idx + 1}
                        {slot?.syncedCloud && (
                          <span className="text-emerald-400" title="Đã đồng bộ máy chủ Cloud">
                            • Cloud
                          </span>
                        )}
                      </span>
                      {slot && (
                        <button
                          onClick={() => {
                            if (window.confirm(`Xóa tiến trình Ô #${idx + 1} (${slot.clubName})?`)) {
                              void deleteSaveSlot(slotId);
                            }
                          }}
                          className="text-slate-500 hover:text-rose-400 cursor-pointer"
                          title="Xóa ô lưu này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {slot ? (
                      <>
                        <div className="flex items-center gap-2 min-w-0">
                          <ClubBadge club={c} size="sm" />
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">{slot.clubName}</div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {slot.managerName} • Mùa {slot.seasonYear}/{String(slot.seasonYear + 1).slice(-2)} • T{slot.currentWeek}
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            playSuccessChime();
                            void loadSavedGame(slotId);
                          }}
                          className="w-full py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition"
                        >
                          <Play className="w-3 h-3 fill-current" /> Tiếp tục
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="text-[11px] text-slate-500 py-2">Ô trống sẵn sàng tạo sự nghiệp mới.</div>
                        <button
                          onClick={() => {
                            playUiClick();
                            onOpenClubSelect('all', undefined, slotId);
                          }}
                          className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-slate-200 hover:text-white font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition"
                        >
                          <Plus className="w-3 h-3" /> Tạo mới ở Ô #{idx + 1}
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Center AAA Lobby Stage */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 lg:py-10 flex items-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 w-full items-stretch fm-fade-in">
          {/* LEFT STAGE (7 cols): Hero + Account Auth Gate OR Logged-in Career Launcher */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <h1 className="text-[clamp(2rem,6vw,3.15rem)] font-black tracking-tight text-white leading-[1.1] drop-shadow-lg">
                Xây Dựng Đế Chế <br />
                <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-sky-400 bg-clip-text text-transparent">
                  Bóng Đá Của Riêng Bạn
                </span>
              </h1>
              <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
                Đăng nhập tài khoản HLV để lưu toàn bộ tiến trình mùa giải, chiến thuật 4 lớp Có bóng / Không bóng, chuyển nhượng và phòng truyền thống tự động theo tài khoản của bạn.
              </p>
            </div>

            {!currentAccount ? (
              /* ACCOUNT LOGIN / REGISTER GATE */
              <div className="fm-surface rounded-2xl p-6 border-emerald-400/45 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        playUiClick();
                        setAuthTab('login');
                        setAuthError(null);
                      }}
                      className={`px-4 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                        authTab === 'login'
                          ? 'bg-emerald-600 text-white shadow-md'
                          : 'bg-slate-900/90 text-slate-300 hover:text-white border border-slate-700'
                      }`}
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      Đăng nhập
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playUiClick();
                        setAuthTab('register');
                        setAuthError(null);
                      }}
                      className={`px-4 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                        authTab === 'register'
                          ? 'bg-emerald-600 text-white shadow-md'
                          : 'bg-slate-900/90 text-slate-300 hover:text-white border border-slate-700'
                      }`}
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Tạo tài khoản mới
                    </button>
                  </div>

                  <span className="text-[11px] px-2.5 py-1 rounded-full bg-slate-900/90 border border-slate-700 text-emerald-300 font-semibold inline-flex items-center gap-1.5">
                    {backendOnline ? (
                      <>
                        <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                        Đồng bộ Máy chủ Cloud
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
                        Kho tài khoản mã hóa
                      </>
                    )}
                  </span>
                </div>

                {authSlowHint && authBusy && (
                  <div className="rounded-xl px-3.5 py-2.5 bg-amber-500/15 border border-amber-400/45 text-amber-200 text-xs font-medium">
                    Đang đánh thức máy chủ Cloud sau thời gian nghỉ (lần đầu có thể mất 20–35 giây, bạn chờ chút nhé)...
                  </div>
                )}

                {authError && (
                  <div className="rounded-xl px-3.5 py-2.5 bg-rose-500/20 border border-rose-400/50 text-rose-200 text-xs font-semibold">
                    {authError}
                  </div>
                )}

                <form onSubmit={handleAuthSubmit} className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300">Tên tài khoản HLV</label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={24}
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Ví dụ: hlv_vinh2026"
                        className="w-full bg-slate-950/90 border border-slate-700 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300">Mật khẩu (tối thiểu 8 ký tự)</label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        maxLength={128}
                        autoComplete={authTab === 'register' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full bg-slate-950/90 border border-slate-700 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm inline-flex items-center gap-2 cursor-pointer shadow-lg shadow-emerald-950/70 disabled:opacity-50 transition"
                    >
                      <span>{authBusy ? 'Đang xử lý...' : authTab === 'register' ? 'Tạo tài khoản & Vào game' : 'Đăng nhập & Chơi ngay'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              /* LOGGED-IN CAREER LAUNCHER */
              <>
                <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-emerald-950/55 border border-emerald-500/35 text-xs">
                  <div className="flex items-center gap-2 text-emerald-100">
                    <UserCheck className="w-4 h-4 text-emerald-400" />
                    <span>
                      Chào mừng trở lại, <strong className="text-white">@{currentAccount.username}</strong>! Mọi tiến trình đều tự động lưu vào tài khoản của bạn.
                    </span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 shrink-0">
                    {currentAccount.mode === 'cloud' ? 'Cloud Sync Bật' : 'Tài khoản Cục bộ'}
                  </span>
                </div>

                {/* Primary Action Cards: Continue Career + New Career */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {latestSlot ? (
                    <button
                      onClick={() => {
                        playSuccessChime();
                        void loadSavedGame(latestSlot.slotId);
                      }}
                      className="text-left group fm-surface fm-card-interactive rounded-2xl p-5 border-sky-400/50 bg-gradient-to-br from-sky-950/75 via-slate-900/80 to-indigo-950/75 flex flex-col justify-between gap-4 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <ClubBadge club={savedClub} size="lg" />
                        <span className="px-2.5 py-0.5 rounded-full bg-sky-500/25 border border-sky-400/40 text-sky-200 text-[10px] font-bold">
                          Ô #{latestSlot.slotId.replace('slot_', '')} • {latestSlot.syncedCloud ? 'CLOUD ✓' : 'ĐÃ LƯU'}
                        </span>
                      </div>
                      <div>
                        <div className="text-lg font-black text-white group-hover:text-sky-300 transition">
                          Tiếp tục: {latestSlot.clubName}
                        </div>
                        <div className="text-xs text-slate-300 mt-0.5">
                          {latestSlot.managerName} • Mùa {latestSlot.seasonYear}/{String(latestSlot.seasonYear + 1).slice(-2)} • Tuần {latestSlot.currentWeek}
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-2 text-xs font-bold text-sky-300 group-hover:translate-x-1 transition">
                        <Play className="w-4 h-4 fill-current" />
                        Vào bàn làm việc ngay
                      </div>
                    </button>
                  ) : null}

                  <button
                    onClick={() => {
                      playUiClick();
                      onOpenClubSelect('all', undefined, firstEmptySlot);
                    }}
                    className={`text-left group fm-surface fm-card-interactive rounded-2xl p-5 border-emerald-400/60 bg-gradient-to-br from-emerald-900/65 via-teal-950/75 to-slate-900/85 flex flex-col justify-between gap-4 cursor-pointer ${
                      !latestSlot ? 'sm:col-span-2' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-12 h-12 rounded-xl bg-emerald-500/25 border border-emerald-400/50 flex items-center justify-center">
                        <Trophy className="w-6 h-6 text-emerald-300" />
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold">
                        CHẾ ĐỘ CHÍNH
                      </span>
                    </div>
                    <div>
                      <div className="text-xl font-black text-white group-hover:text-emerald-300 transition">
                        Sự nghiệp HLV Mới
                      </div>
                      <div className="text-xs text-slate-300 mt-0.5">
                        Chọn 1 trong {totalClubs} CLB thuộc {leagues.length} giải đấu &amp; tự động lưu vào tài khoản @{currentAccount.username}.
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300 group-hover:translate-x-1 transition">
                      Chọn Câu lạc bộ &amp; Ký hợp đồng <ArrowRight className="w-4 h-4" />
                    </div>
                  </button>
                </div>

                {/* 3 Career Challenge Shortcuts */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Hoặc chọn nhanh Chế độ Thử thách (Career Challenges)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <button
                      onClick={() => {
                        playUiClick();
                        onOpenClubSelect('elite', undefined, firstEmptySlot);
                      }}
                      className="text-left fm-surface fm-card-interactive rounded-xl p-3.5 space-y-1.5 cursor-pointer hover:border-amber-400/60"
                    >
                      <div className="flex items-center gap-2 font-bold text-amber-300">
                        <Crown className="w-4 h-4" />
                        <span>Đỉnh cao Cúp C1</span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Dẫn dắt các ông lớn 5★ săn cú ăn ba &amp; vô địch C1 Thụy Sĩ.
                      </p>
                    </button>

                    <button
                      onClick={() => {
                        playUiClick();
                        onOpenClubSelect('rebuild', undefined, firstEmptySlot);
                      }}
                      className="text-left fm-surface fm-card-interactive rounded-xl p-3.5 space-y-1.5 cursor-pointer hover:border-rose-400/60"
                    >
                      <div className="flex items-center gap-2 font-bold text-rose-300">
                        <Flame className="w-4 h-4" />
                        <span>Tái thiết Ông lớn</span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Vực dậy các thế lực đang khát danh hiệu bằng chiến thuật &amp; chuyển nhượng.
                      </p>
                    </button>

                    <button
                      onClick={() => {
                        playUiClick();
                        onOpenClubSelect('underdog', undefined, firstEmptySlot);
                      }}
                      className="text-left fm-surface fm-card-interactive rounded-xl p-3.5 space-y-1.5 cursor-pointer hover:border-sky-400/60"
                    >
                      <div className="flex items-center gap-2 font-bold text-sky-300">
                        <Compass className="w-4 h-4" />
                        <span>Hành trình Vô danh</span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Khởi đầu ở đội nhỏ, rèn tài năng trẻ &amp; leo dần trên Thị trường HLV.
                      </p>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* RIGHT STAGE (5 cols): World Stars Showcase + Live Database Telemetry */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            <div className="fm-surface rounded-2xl p-5 space-y-3.5 flex-1">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm text-white flex items-center gap-2">
                  <Shield className="w-4 h-4 text-emerald-400" />
                  <span>Ngôi sao Mùa giải 2026/27</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold">
                  {currentAccount ? 'Bấm để xem Hồ sơ CLB' : 'Đăng nhập để cầm quân'}
                </span>
              </div>

              <div className="space-y-2">
                {featuredStars.map((star) => {
                  const club = star.clubId ? clubsById[star.clubId] : null;
                  return (
                    <button
                      key={star.id}
                      disabled={!currentAccount}
                      onClick={() => {
                        playUiClick();
                        if (club && currentAccount) onOpenClubSelect('all', club.id, firstEmptySlot);
                      }}
                      className="w-full text-left p-2.5 rounded-xl bg-slate-950/65 hover:bg-slate-900/90 border border-white/8 hover:border-emerald-400/50 flex items-center justify-between gap-3 cursor-pointer disabled:cursor-default disabled:hover:border-white/8 transition group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayerAvatar player={star} size="md" />
                        <div className="min-w-0">
                          <div className="font-bold text-xs sm:text-sm text-white group-hover:text-emerald-300 truncate">
                            {star.name}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                            {club && <ClubBadge club={club} size="xs" />}
                            <span className="truncate">{star.clubName}</span>
                            <span>•</span>
                            <span className="text-emerald-400 font-semibold">{star.position}</span>
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-base font-black text-emerald-400 leading-none">{star.ca}</div>
                        <div className="text-[9px] text-slate-500 uppercase mt-0.5">OVR</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* World Data Telemetry Bar */}
            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="fm-surface rounded-xl p-3">
                <Globe2 className="w-4 h-4 text-sky-400 mx-auto mb-1" />
                <div className="font-black text-base text-white">{leagues.length}</div>
                <div className="text-[10px] text-slate-400">Giải song song</div>
              </div>
              <div className="fm-surface rounded-xl p-3">
                <Shield className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
                <div className="font-black text-base text-white">{totalClubs}</div>
                <div className="text-[10px] text-slate-400">CLB có Logo</div>
              </div>
              <div className="fm-surface rounded-xl p-3">
                <Users className="w-4 h-4 text-amber-400 mx-auto mb-1" />
                <div className="font-black text-base text-white">{totalPlayers.toLocaleString()}</div>
                <div className="text-[10px] text-slate-400">Cầu thủ thật</div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Ticker Footer */}
      <footer className="px-4 sm:px-6 py-3 mobile-bottom-nav border-t border-white/10 bg-slate-950/55 backdrop-blur-md text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
        <span>
          9 Giải Châu Âu (Anh, TBN, Ý, Đức, Pháp, Bồ Đào Nha, Hà Lan, Bỉ, Thổ Nhĩ Kỳ) • ROSHN Saudi League • MLS
        </span>
      </footer>

      {showAccountModal && <CloudSyncModal onClose={() => setShowAccountModal(false)} />}
    </div>
  );
}
