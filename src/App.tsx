import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Award,
  Building2,
  Calendar,
  Cloud,
  Dumbbell,
  Flag,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Music,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Save,
  ShieldCheck,
  Sliders,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { useGameStore, type ActiveTab } from './store/gameStore';
import type { SaveSlotId } from './store/persistence';
import { playUiClick } from './engine/soundEngine';
import { useSoundToggle } from './hooks/useSoundToggle';
import { formatMoney } from './hooks/useFormatters';
import { computeStandings } from './engine/seasonEngine';
import { getTransferWindowState } from './engine/transferEngine';
import { ClubSelect } from './components/ClubSelect';
import { MainLobby, type CareerPresetMode } from './components/MainLobby';
import { OverviewHub } from './components/OverviewHub';
import { ClubBadge } from './components/MediaBadges';
import { CloudSyncModal } from './components/CloudSyncModal';
import { MusicPlayerDrawer } from './components/MusicPlayerDrawer';

// Code-split views via React.lazy (protected by vite:preloadError + SW controllerchange auto-recovery)
const PreMatchLobbyView = lazy(() => import('./components/PreMatchLobbyView').then((m) => ({ default: m.PreMatchLobbyView })));
const TacticsBoard = lazy(() => import('./components/TacticsBoard').then((m) => ({ default: m.TacticsBoard })));
const SetPiecesView = lazy(() => import('./components/SetPiecesView').then((m) => ({ default: m.SetPiecesView })));
const TrainingView = lazy(() => import('./components/TrainingView').then((m) => ({ default: m.TrainingView })));
const DressingRoomView = lazy(() => import('./components/DressingRoomView').then((m) => ({ default: m.DressingRoomView })));
const SquadView = lazy(() => import('./components/SquadView').then((m) => ({ default: m.SquadView })));
const TransferMarketView = lazy(() => import('./components/TransferMarketView').then((m) => ({ default: m.TransferMarketView })));
const LeagueTableView = lazy(() => import('./components/LeagueTableView').then((m) => ({ default: m.LeagueTableView })));
const CupsView = lazy(() => import('./components/CupsView').then((m) => ({ default: m.CupsView })));
const StaffFinanceView = lazy(() => import('./components/StaffFinanceView').then((m) => ({ default: m.StaffFinanceView })));
const PvPArenaView = lazy(() => import('./components/PvPArenaView').then((m) => ({ default: m.PvPArenaView })));
const MatchDayView = lazy(() => import('./components/MatchDayView').then((m) => ({ default: m.MatchDayView })));

function TabFallback() {
  return (
    <div className="fm-surface rounded-2xl p-12 text-center text-xs text-slate-400">
      <div className="w-7 h-7 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-2.5" />
      Đang tải giao diện...
    </div>
  );
}

const TAB_TITLES: Record<ActiveTab, string> = {
  overview: 'Bàn làm việc HLV & Hộp thư',
  prematch: 'Sảnh Trước Trận, Họp báo & Soi Đối thủ',
  tactics: 'Sa bàn Chiến thuật 4 Lớp (IP / OOP)',
  setpieces: 'Thiết lập Tình huống Cố định',
  training: 'Tập luyện & Phát triển Kỹ năng',
  dressingroom: 'Phòng thay đồ & Tinh thần',
  squad: 'Đội hình, Hợp đồng & Cho mượn',
  transfers: 'Thị trường Chuyển nhượng & Tuyển trạch',
  league: 'Bảng xếp hạng Giải VĐQG',
  cups: 'Cúp C1, C2 Thụy Sĩ & Phòng Truyền thống',
  staff: 'Ban huấn luyện, FFP & Thị trường Việc làm',
  pvp: 'Đấu trường PvP Chiến thuật (Online ELO)',
  matchday: 'Sân đấu 2D Trực tiếp',
};

export function App() {
  const {
    loaded,
    loading,
    loadDatabase,
    userClubId,
    activeLeagueId,
    clubsById,
    fixtures,
    ucl,
    uel,
    domesticCup,
    pointsDeductions,
    incomingBids,
    currentWeek,
    maxWeeks,
    seasonYear,
    managerName,
    currentAccount,
    activeSlotId,
    activeTab,
    setActiveTab,
    returnToClubSelect,
    logoutAccountSession,
    playCurrentWeek,
    startNextSeason,
    liveSession,
    saveGame,
    saveStatus,
  } = useGameStore();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [lobbyScreen, setLobbyScreen] = useState<'lobby' | 'club_select'>('lobby');
  const [clubSelectPreset, setClubSelectPreset] = useState<CareerPresetMode>('all');
  const [preselectClubId, setPreselectClubId] = useState<string | undefined>(undefined);
  const [targetSlotId, setTargetSlotId] = useState<SaveSlotId>('slot_1');
  const { soundOn, toggleSound } = useSoundToggle();
  const [showCloudModal, setShowCloudModal] = useState(false);
  const [showMusicDrawer, setShowMusicDrawer] = useState(false);

  useEffect(() => {
    loadDatabase();
  }, [loadDatabase]);

  const userClub = userClubId ? clubsById[userClubId] : null;
  const seasonOver = currentWeek > maxWeeks;
  const windowState = getTransferWindowState(currentWeek);

  const userRank = useMemo(() => {
    if (!userClubId || !activeLeagueId) return null;
    const lgClubs = Object.values(clubsById).filter((c) => c.leagueId === activeLeagueId);
    const standings = computeStandings(lgClubs, fixtures, pointsDeductions);
    const idx = standings.findIndex((r) => r.clubId === userClubId);
    return idx >= 0 ? { rank: idx + 1, total: standings.length, pts: standings[idx].points } : null;
  }, [userClubId, activeLeagueId, clubsById, fixtures, pointsDeductions]);

  const nextMatchInfo = useMemo(() => {
    if (!userClubId || seasonOver) return null;
    const lgFx = fixtures.find(
      (f) =>
        f.week === currentWeek &&
        !f.played &&
        (f.homeClubId === userClubId || f.awayClubId === userClubId)
    );
    if (lgFx) {
      const oppId = lgFx.homeClubId === userClubId ? lgFx.awayClubId : lgFx.homeClubId;
      return {
        kind: 'league' as const,
        oppName: clubsById[oppId]?.name ?? '',
        isHome: lgFx.homeClubId === userClubId,
        label: `Đá Vòng ${currentWeek}`,
      };
    }
    const uclM = ucl?.matches.find(
      (m) =>
        m.week === currentWeek &&
        !m.played &&
        (m.homeClubId === userClubId || m.awayClubId === userClubId)
    );
    if (uclM) {
      const oppId = uclM.homeClubId === userClubId ? uclM.awayClubId : uclM.homeClubId;
      return {
        kind: 'ucl' as const,
        oppName: clubsById[oppId]?.name ?? '',
        isHome: uclM.homeClubId === userClubId,
        label:
          uclM.phase === 'league'
            ? `Đá C1 Lượt ${uclM.matchday ?? 1}/8`
            : `Đá C1 (${uclM.roundName}${uclM.leg ? ` - Lượt ${uclM.leg === 1 ? 'đi' : 'về'}` : ''})`,
      };
    }
    const uelM = uel?.matches.find(
      (m) =>
        m.week === currentWeek &&
        !m.played &&
        (m.homeClubId === userClubId || m.awayClubId === userClubId)
    );
    if (uelM) {
      const oppId = uelM.homeClubId === userClubId ? uelM.awayClubId : uelM.homeClubId;
      return {
        kind: 'uel' as const,
        oppName: clubsById[oppId]?.name ?? '',
        isHome: uelM.homeClubId === userClubId,
        label:
          uelM.phase === 'league'
            ? `Đá C2 Lượt ${uelM.matchday ?? 1}/8`
            : `Đá C2 (${uelM.roundName}${uelM.leg ? ` - Lượt ${uelM.leg === 1 ? 'đi' : 'về'}` : ''})`,
      };
    }
    const domM = domesticCup?.matches.find(
      (m) =>
        m.week === currentWeek &&
        !m.played &&
        (m.homeClubId === userClubId || m.awayClubId === userClubId)
    );
    if (domM) {
      const oppId = domM.homeClubId === userClubId ? domM.awayClubId : domM.homeClubId;
      return {
        kind: 'domestic_cup' as const,
        oppName: clubsById[oppId]?.name ?? '',
        isHome: domM.homeClubId === userClubId,
        label: `Đá Cúp QG (${domM.roundName})`,
      };
    }
    return null;
  }, [fixtures, ucl, uel, domesticCup, clubsById, currentWeek, userClubId, seasonOver]);

  if (!loaded || loading) {
    return (
      <div className="min-h-screen text-slate-200 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-11 h-11 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-300">Đang nạp dữ liệu 11 giải đấu mùa 2026/27...</p>
        </div>
      </div>
    );
  }

  if (!userClubId || !userClub || !currentAccount) {
    if (currentAccount && lobbyScreen === 'club_select') {
      return (
        <ClubSelect
          initialPreset={clubSelectPreset}
          initialClubId={preselectClubId}
          initialSlotId={targetSlotId}
          onBackToLobby={() => setLobbyScreen('lobby')}
        />
      );
    }
    return (
      <>
        <MainLobby
          onOpenMusic={() => setShowMusicDrawer(true)}
          onOpenClubSelect={(preset, clubId, slotId) => {
            setClubSelectPreset(preset);
            setPreselectClubId(clubId);
            if (slotId) setTargetSlotId(slotId);
            setLobbyScreen('club_select');
          }}
        />
        <MusicPlayerDrawer open={showMusicDrawer} onClose={() => setShowMusicDrawer(false)} />
      </>
    );
  }

  const pendingBidCount = incomingBids.filter((b) => b.status === 'pending').length;

  const navGroups: {
    groupLabel: string;
    items: { id: ActiveTab; label: string; icon: typeof LayoutDashboard; badge?: number; liveDot?: boolean }[];
  }[] = [
    {
      groupLabel: 'Điều hành CLB',
      items: [
        { id: 'overview', label: 'Trang chủ & Inbox', icon: LayoutDashboard },
        { id: 'squad', label: 'Đội hình & Hợp đồng', icon: Users },
        { id: 'dressingroom', label: 'Phòng thay đồ', icon: HeartHandshake },
        { id: 'staff', label: 'Staff, FFP & Việc làm', icon: Building2 },
      ],
    },
    {
      groupLabel: 'Chiến thuật & Sân tập',
      items: [
        { id: 'tactics', label: 'Sa bàn Chiến thuật', icon: Sliders },
        { id: 'setpieces', label: 'Tình huống Cố định', icon: Flag },
        { id: 'training', label: 'Tập luyện & Kỹ năng', icon: Dumbbell },
        { id: 'matchday', label: 'Sân đấu 2D', icon: Play, liveDot: Boolean(liveSession && !liveSession.finished) },
      ],
    },
    {
      groupLabel: 'Đấu trường & Thị trường',
      items: [
        { id: 'league', label: 'Bảng xếp hạng', icon: Trophy },
        { id: 'cups', label: 'Cúp C1, C2 & QG', icon: Award },
        { id: 'transfers', label: 'Chuyển nhượng & Scout', icon: ArrowRightLeft, badge: pendingBidCount },
        { id: 'pvp', label: 'Đấu trường PvP', icon: Swords },
      ],
    },
  ];

  const clubAccent = userClub.primaryColor ?? '#10b981';

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex flex-col h-full">
      {/* Club Identity Header tinted with club primaryColor */}
      <div
        className="p-3.5 border-b border-slate-800/80 relative overflow-hidden"
        style={{
          background: `linear-gradient(135deg, ${clubAccent}28 0%, rgba(15, 23, 42, 0.96) 75%)`,
        }}
      >
        <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3'}`}>
          <ClubBadge club={userClub} size={collapsed ? 'md' : 'lg'} />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="font-black text-sm text-white truncate leading-tight">{userClub.name}</div>
              <div className="text-[11px] text-slate-300 truncate mt-0.5">
                {managerName} • {userClub.leagueName}
              </div>
              <div className="flex items-center gap-1.5 mt-1.5 text-[10px]">
                <span className="px-1.5 py-0.5 rounded bg-slate-950/80 border border-slate-700/80 text-emerald-300 font-bold">
                  {userRank ? `Hạng #${userRank.rank}` : `OVR ${userClub.avgOvrTop11}`}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-slate-950/80 border border-slate-700/80 text-slate-300">
                  {seasonYear}/{String(seasonYear + 1).slice(-2)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Grouped FM Navigation */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {navGroups.map((grp) => (
          <div key={grp.groupLabel} className="space-y-1">
            {!collapsed && (
              <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {grp.groupLabel}
              </div>
            )}
            {grp.items.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileDrawerOpen(false);
                  }}
                  title={collapsed ? item.label : undefined}
                  className={`w-full rounded-xl px-2.5 py-2 text-xs font-semibold flex items-center ${
                    collapsed ? 'justify-center' : 'justify-between'
                  } gap-2.5 transition cursor-pointer ${
                    active
                      ? 'bg-emerald-500/18 text-emerald-300 border border-emerald-500/40 shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </div>
                  {!collapsed && item.liveDot && (
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  )}
                  {!collapsed && item.badge && item.badge > 0 ? (
                    <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black shrink-0">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Sidebar Footer Actions (Account-Scoped Save & Navigation) */}
      <div className="p-2.5 border-t border-slate-800/80 space-y-1.5">
        {!collapsed && (
          <div className="px-2.5 py-1.5 rounded-lg bg-emerald-950/45 border border-emerald-500/25 flex items-center justify-between text-[10px]">
            <span className="font-bold text-emerald-300 truncate">@{currentAccount.username}</span>
            <span className="text-slate-400 shrink-0">
              {currentAccount.mode === 'cloud' ? 'Cloud ✓' : 'Tự động lưu'}
            </span>
          </div>
        )}

        <button
          onClick={() => void saveGame()}
          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 hover:text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          title="Lưu tiến trình vào tài khoản ngay"
        >
          <Save className="w-3.5 h-3.5 text-emerald-400" />
          {!collapsed && <span>Lưu tiến trình</span>}
        </button>

        <button
          onClick={() => {
            setLobbyScreen('lobby');
            returnToClubSelect();
          }}
          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          title="Về Sảnh chính"
        >
          <LogOut className="w-3.5 h-3.5" />
          {!collapsed && <span>Về Sảnh chính</span>}
        </button>

        {!collapsed && (
          <button
            onClick={() => {
              setLobbyScreen('lobby');
              void logoutAccountSession();
            }}
            className="w-full px-2.5 py-1 rounded-lg text-slate-500 hover:text-rose-300 text-[10px] font-medium text-center cursor-pointer transition"
          >
            Đăng xuất tài khoản
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh text-slate-100 flex">
      {/* Desktop Collapsible Left FM Sidebar */}
      <aside
        className={`hidden lg:flex flex-col sticky top-0 h-dvh shrink-0 bg-slate-950/74 backdrop-blur-xl border-r border-white/10 transition-all duration-200 z-30 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile Slide-Over Drawer (Full 12-screen menu for secondary views) */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[82vw] max-w-[300px] bg-slate-950/98 backdrop-blur-xl border-r border-slate-800 h-full relative safe-top">
            <button
              onClick={() => setMobileDrawerOpen(false)}
              className="absolute right-2.5 top-3 z-10 p-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 cursor-pointer"
              aria-label="Đóng menu"
            >
              <X className="w-4 h-4" />
            </button>
            {renderSidebarContent(false)}
          </div>
          <div
            className="flex-1 bg-black/65 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Adaptive Top Command Bar (Compact on Mobile, Full on Desktop) */}
        <header className="sticky top-0 z-20 safe-top bg-slate-950/78 backdrop-blur-xl border-b border-white/10 px-3 sm:px-6 pb-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 cursor-pointer shrink-0"
              aria-label="Mở menu đầy đủ"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="lg:hidden shrink-0">
              <ClubBadge club={userClub} size="sm" />
            </div>
            <button
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="hidden lg:inline-flex p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
              title={sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>

            <div className="min-w-0">
              <h1 className="font-bold text-xs sm:text-base text-white truncate">
                {TAB_TITLES[activeTab]}
              </h1>
              <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] text-slate-400 truncate">
                <span className="inline-flex items-center gap-1 shrink-0">
                  <Calendar className="w-3 h-3 text-sky-400" />
                  T<strong className="text-slate-200">{Math.min(currentWeek, maxWeeks)}</strong>/{maxWeeks}
                </span>
                <span>•</span>
                <span className={`truncate ${windowState === 'closed' ? 'text-slate-500' : 'text-emerald-400 font-semibold'}`}>
                  {windowState === 'summer'
                    ? 'CN Hè mở'
                    : windowState === 'winter'
                    ? 'CN Đông mở'
                    : 'Đóng CN'}
                </span>
                {saveStatus && (
                  <>
                    <span className="hidden sm:inline">•</span>
                    <span className="hidden sm:inline text-emerald-400 font-bold">{saveStatus}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right Status + Account Profile + Global Audio Toggle + Primary Matchday CTA */}
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs shrink-0">
            <button
              onClick={() => {
                playUiClick();
                setShowCloudModal(true);
              }}
              className="p-2 sm:px-2.5 sm:py-1.5 rounded-xl bg-emerald-950/75 hover:bg-emerald-900/80 border border-emerald-500/40 text-emerald-200 hover:text-white inline-flex items-center gap-1.5 font-semibold cursor-pointer transition"
              title="Tài khoản, Bảng Vàng HLV & Trạng thái Bảo mật"
              aria-label="Tài khoản và Bảng Vàng HLV"
            >
              {currentAccount.mode === 'cloud' ? (
                <Cloud className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-400" />
              ) : (
                <ShieldCheck className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-400" />
              )}
              <span className="hidden md:inline">@{currentAccount.username}</span>
            </button>
            <button
              onClick={() => {
                playUiClick();
                setShowMusicDrawer(true);
              }}
              className="p-2 rounded-xl bg-indigo-950/75 hover:bg-indigo-900/80 border border-indigo-500/40 text-indigo-200 hover:text-white cursor-pointer transition"
              title="Mở trình phát nhạc nền"
              aria-label="Mở trình phát nhạc nền"
            >
              <Music className="w-4 h-4 text-indigo-300" />
            </button>
            <button
              onClick={toggleSound}
              className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white cursor-pointer transition"
              title={soundOn ? 'Tắt âm thanh sân đấu & UI' : 'Bật âm thanh sân đấu & UI'}
              aria-label={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}
            >
              {soundOn ? (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-500" />
              )}
            </button>

            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800">
              <Wallet className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-slate-400">CN:</span>
              <strong className="text-emerald-400">{formatMoney(userClub.transferBudgetEur)}</strong>
              <span className="text-slate-600">|</span>
              <span className="text-[10px] text-slate-400 font-bold">Ô #{activeSlotId.replace('slot_', '')}</span>
            </div>

            {seasonOver ? (
              <button
                onClick={startNextSeason}
                className="px-3 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs cursor-pointer shadow-lg shadow-amber-950/50 transition"
              >
                <span className="sm:hidden">Mùa {seasonYear + 1} →</span>
                <span className="hidden sm:inline">Tổng kết mùa &amp; Sang mùa {seasonYear + 1} →</span>
              </button>
            ) : liveSession ? (
              <button
                onClick={() => setActiveTab('matchday')}
                className="px-3 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-bold text-xs cursor-pointer shadow-lg shadow-sky-950/50 transition"
              >
                <span className="sm:hidden">Trận ({liveSession.minute}&apos;)</span>
                <span className="hidden sm:inline">Quay lại trận đang đá ({liveSession.minute}&apos;)</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  playUiClick();
                  if (activeTab === 'prematch') {
                    playCurrentWeek();
                  } else {
                    setActiveTab('prematch');
                  }
                }}
                className={`px-3 sm:px-4 py-2 rounded-xl text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-lg transition ${
                  nextMatchInfo?.kind === 'ucl'
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 shadow-indigo-950/60'
                    : nextMatchInfo?.kind === 'uel'
                    ? 'bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 shadow-orange-950/60'
                    : nextMatchInfo?.kind === 'domestic_cup'
                    ? 'bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 shadow-amber-950/60'
                    : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-emerald-950/60'
                }`}
              >
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                <span className="sm:hidden">
                  {activeTab === 'prematch' ? 'Vào Trận 2D' : nextMatchInfo ? nextMatchInfo.label : `Vòng ${currentWeek}`}
                </span>
                <span className="hidden sm:inline">
                  {activeTab === 'prematch'
                    ? 'Bắt đầu Trận đấu 2D ngay'
                    : nextMatchInfo
                    ? `${nextMatchInfo.label} (${nextMatchInfo.isHome ? 'Nhà' : 'Khách'} vs ${nextMatchInfo.oppName})`
                    : `Đá Vòng ${currentWeek}`}
                </span>
              </button>
            )}
          </div>
        </header>

        {/* Active View Area (Extra bottom padding on mobile so Fixed Bottom Nav never overlaps content!) */}
        <main className="flex-1 max-w-[1440px] w-full mx-auto p-3 sm:p-5 pb-24 lg:pb-6">
          {activeTab === 'overview' && <OverviewHub />}
          <Suspense fallback={<TabFallback />}>
            {activeTab === 'prematch' && <PreMatchLobbyView />}
            {activeTab === 'tactics' && <TacticsBoard />}
            {activeTab === 'setpieces' && <SetPiecesView />}
            {activeTab === 'training' && <TrainingView />}
            {activeTab === 'dressingroom' && <DressingRoomView />}
            {activeTab === 'squad' && <SquadView />}
            {activeTab === 'transfers' && <TransferMarketView />}
            {activeTab === 'league' && <LeagueTableView />}
            {activeTab === 'cups' && <CupsView />}
            {activeTab === 'staff' && <StaffFinanceView />}
            {activeTab === 'pvp' && <PvPArenaView />}
            {activeTab === 'matchday' && <MatchDayView />}
          </Suspense>
        </main>
      </div>

      {/* Native-Style Mobile Bottom Navigation Bar (< lg) */}
      <nav
        aria-label="Điều hướng chính trên di động"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950/92 backdrop-blur-xl border-t border-white/12 mobile-bottom-nav pt-1.5"
      >
        <div className="grid grid-cols-5 gap-1 max-w-lg mx-auto">
          {(
            [
              { id: 'overview' as ActiveTab, label: 'Trang chủ', icon: LayoutDashboard },
              { id: 'tactics' as ActiveTab, label: 'Chiến thuật', icon: Sliders },
              { id: 'squad' as ActiveTab, label: 'Đội hình', icon: Users },
              { id: 'transfers' as ActiveTab, label: 'Chợ CN', icon: ArrowRightLeft, badge: pendingBidCount },
              liveSession && !liveSession.finished
                ? { id: 'matchday' as ActiveTab, label: 'Trận 2D', icon: Play, liveDot: true }
                : { id: 'league' as ActiveTab, label: 'BXH 11', icon: Trophy },
            ]
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  playUiClick();
                  setActiveTab(item.id);
                }}
                className={`relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl min-h-[48px] transition cursor-pointer ${
                  active
                    ? 'text-emerald-300 bg-emerald-500/15'
                    : 'text-slate-400 active:bg-slate-800/70'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${active ? 'text-emerald-400' : ''}`} />
                  {'liveDot' in item && item.liveDot && (
                    <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  )}
                  {'badge' in item && item.badge && item.badge > 0 ? (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-black flex items-center justify-center">
                      {item.badge}
                    </span>
                  ) : null}
                </div>
                <span className="text-[10px] font-bold mt-0.5 leading-none truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {showCloudModal && <CloudSyncModal onClose={() => setShowCloudModal(false)} />}
      <MusicPlayerDrawer open={showMusicDrawer} onClose={() => setShowMusicDrawer(false)} />
    </div>
  );
}

export default App;
