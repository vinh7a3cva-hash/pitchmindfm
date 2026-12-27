import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FolderOpen,
  Search,
  Star,
  Trophy,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { SAVE_SLOT_IDS, type SaveSlotId } from '../store/persistence';
import { playSuccessChime, playUiClick } from '../engine/soundEngine';
import { ClubBadge, PlayerAvatar } from './MediaBadges';
import type { CareerPresetMode } from './MainLobby';

function formatMoney(eur: number): string {
  if (eur >= 1_000_000) return `€${(eur / 1_000_000).toFixed(1)}M`;
  return `€${Math.round(eur / 1000)}K`;
}

function getStarCount(rep: number): number {
  if (rep >= 90) return 5;
  if (rep >= 82) return 4;
  if (rep >= 74) return 3;
  if (rep >= 66) return 2;
  return 1;
}

const REGION_TAG: Record<string, string> = {
  lg_premier_league: 'Anh',
  lg_laliga_ea_sports: 'TBN',
  lg_serie_a_enilive: 'Ý',
  lg_bundesliga: 'Đức',
  lg_ligue_1_mcdonald_s: 'Pháp',
  lg_liga_portugal: 'Bồ Đào Nha',
  lg_eredivisie: 'Hà Lan',
  lg_1a_pro_league: 'Bỉ',
  lg_trendyol_super_lig: 'Thổ Nhĩ Kỳ',
  lg_roshn_saudi_league: 'Saudi',
  lg_mls: 'MLS',
};

const REBUILD_CLUB_NAMES = new Set([
  'Manchester United',
  'AC Milan',
  'Juventus',
  'Chelsea',
  'Tottenham Hotspur',
  'Borussia Dortmund',
  'Ajax',
  'OM',
  'Olympique de Marseille',
  'AS Roma',
  'Valencia CF',
  'Sevilla FC',
  'Fenerbahçe',
  'Beşiktaş',
  'FC Porto',
  'Trabzonspor',
]);

interface ClubSelectProps {
  initialPreset?: CareerPresetMode;
  initialClubId?: string;
  initialSlotId?: SaveSlotId;
  onBackToLobby?: () => void;
}

export function ClubSelect({
  initialPreset = 'all',
  initialClubId,
  initialSlotId = 'slot_1',
  onBackToLobby,
}: ClubSelectProps) {
  const { leagues, clubsById, managersById, playersById, saveSlots, managerName, startCareer } = useGameStore();
  const initialClub = initialClubId ? clubsById[initialClubId] : undefined;
  const [presetMode, setPresetMode] = useState<CareerPresetMode>(initialPreset);
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>(
    initialClub?.leagueId ?? leagues[0]?.id ?? ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'ovr' | 'budget' | 'name'>('ovr');
  const [customMgrName, setCustomMgrName] = useState(managerName || 'HLV Trưởng');
  const [selectedSlotId, setSelectedSlotId] = useState<SaveSlotId>(initialSlotId);
  const [previewClubId, setPreviewClubId] = useState<string>(initialClubId ?? '');
  const [mobileDossierOpen, setMobileDossierOpen] = useState(Boolean(initialClubId));

  const activeLeague = selectedLeagueId || leagues[0]?.id || '';

  const clubs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const all = Object.values(clubsById);
    const list = all.filter((c) => {
      if (q) return c.name.toLowerCase().includes(q) || c.leagueName.toLowerCase().includes(q);
      if (presetMode === 'elite') return c.avgOvrTop11 >= 81 || c.reputation >= 88;
      if (presetMode === 'rebuild') return REBUILD_CLUB_NAMES.has(c.name);
      if (presetMode === 'underdog') return c.avgOvrTop11 <= 75;
      return c.leagueId === activeLeague;
    });
    return list.sort((a, b) => {
      if (sortBy === 'budget') return b.transferBudgetEur - a.transferBudgetEur;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return b.avgOvrTop11 - a.avgOvrTop11 || b.reputation - a.reputation;
    });
  }, [clubsById, activeLeague, searchQuery, sortBy, presetMode]);

  const inspectedClub = useMemo(() => {
    if (previewClubId && clubsById[previewClubId]) return clubsById[previewClubId];
    return clubs[0] ?? null;
  }, [previewClubId, clubsById, clubs]);

  const inspectedTopPlayers = useMemo(() => {
    if (!inspectedClub) return [];
    return Object.values(playersById)
      .filter((p) => p.clubId === inspectedClub.id)
      .sort((a, b) => b.ca - a.ca)
      .slice(0, 6);
  }, [inspectedClub, playersById]);

  const inspectedCoach = inspectedClub?.coachId ? managersById[inspectedClub.coachId] : undefined;

  return (
    <div className="min-h-dvh text-slate-100 pb-12">
      {/* Top Career Setup Header */}
      <div className="border-b border-white/10 bg-slate-950/75 backdrop-blur-xl sticky top-0 z-20 safe-top">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-5 pb-3 pt-1 sm:py-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3">
            {onBackToLobby && (
              <button
                onClick={onBackToLobby}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Sảnh chính
              </button>
            )}
            <div>
              <h1 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-emerald-400" />
                Thiết lập Hồ sơ HLV &amp; Chọn Câu lạc bộ
              </h1>
            </div>
          </div>

          {/* Manager Name + Save Slot Setup Controls */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1.5 bg-slate-900/90 border border-slate-700 rounded-xl px-2.5 py-1.5">
              <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-slate-400">Tên HLV:</span>
              <input
                type="text"
                value={customMgrName}
                onChange={(e) => setCustomMgrName(e.target.value)}
                maxLength={24}
                className="bg-transparent text-white font-bold w-28 sm:w-32 focus:outline-none"
                placeholder="Nhập tên bạn..."
              />
            </div>

            <div className="flex items-center gap-1.5 bg-slate-900/90 border border-slate-700 rounded-xl px-2.5 py-1.5">
              <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
              <select
                value={selectedSlotId}
                onChange={(e) => setSelectedSlotId(e.target.value as SaveSlotId)}
                className="bg-slate-900 text-slate-100 font-semibold focus:outline-none"
              >
                {SAVE_SLOT_IDS.map((sid, idx) => {
                  const occ = saveSlots.find((s) => s.slotId === sid);
                  return (
                    <option key={sid} value={sid}>
                      Ô lưu #{idx + 1} {occ ? `(${occ.clubName} - ghi đè)` : '(Trống)'}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Main Split-Screen Club Browser + Live Club Dossier */}
      <div className="max-w-[1440px] mx-auto px-5 pt-5 space-y-4">
        {/* Search, Challenge Presets & League Filter */}
        <div className="fm-surface rounded-2xl p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5 text-xs">
              {(
                [
                  ['all', 'Tất cả theo Giải'],
                  ['elite', 'Đỉnh cao C1 (5★)'],
                  ['rebuild', 'Tái thiết Ông lớn'],
                  ['underdog', 'Khởi nghiệp Underdog'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => {
                    setPresetMode(key);
                    setSearchQuery('');
                  }}
                  className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer transition ${
                    presetMode === key && !searchQuery.trim()
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950/50'
                      : 'bg-slate-950/80 text-slate-300 border border-slate-800 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm nhanh CLB..."
                  className="bg-slate-950/90 border border-slate-700 focus:border-emerald-500 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white w-52 focus:outline-none"
                />
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'ovr' | 'budget' | 'name')}
                className="bg-slate-950/90 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="ovr">Xếp theo OVR</option>
                <option value="budget">Xếp theo Ngân sách</option>
                <option value="name">Xếp theo A–Z</option>
              </select>
            </div>
          </div>

          {presetMode === 'all' && !searchQuery.trim() && (
            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-white/8">
              {leagues.map((lg) => {
                const active = activeLeague === lg.id;
                return (
                  <button
                    key={lg.id}
                    onClick={() => setSelectedLeagueId(lg.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 border ${
                      active
                        ? 'bg-emerald-600/90 border-emerald-400/60 text-white'
                        : 'bg-slate-950/75 text-slate-300 border-slate-800 hover:border-slate-600 hover:text-white'
                    }`}
                  >
                    <span>{lg.name}</span>
                    <span className="text-[10px] opacity-75">({REGION_TAG[lg.id] ?? lg.clubCount})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 12-Column Split: Left Club Cards (8 cols) + Right Live Club Dossier (4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Selectable Club Cards */}
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3 fm-fade-in">
            {clubs.map((club) => {
              const selected = inspectedClub?.id === club.id;
              const stars = getStarCount(club.reputation);
              const accent = club.primaryColor ?? '#10b981';

              return (
                <button
                  key={club.id}
                  onClick={() => {
                    playUiClick();
                    setPreviewClubId(club.id);
                    setMobileDossierOpen(true);
                  }}
                  onDoubleClick={() => {
                    playSuccessChime();
                    startCareer(club.id, {
                      managerName: customMgrName,
                      slotId: selectedSlotId,
                    });
                  }}
                  className={`text-left fm-surface fm-card-interactive rounded-2xl overflow-hidden cursor-pointer ${
                    selected
                      ? 'border-emerald-400 ring-2 ring-emerald-400/35 bg-emerald-950/25'
                      : 'hover:border-slate-500'
                  }`}
                >
                  <div
                    className="h-1 w-full"
                    style={{ background: `linear-gradient(90deg, ${accent}, #10b981)` }}
                  />
                  <div className="p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ClubBadge club={club} size="md" />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-white truncate flex items-center gap-1.5">
                          <span className="truncate">{club.name}</span>
                          {selected && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">{club.leagueName}</div>
                        <div className="flex items-center gap-2 mt-1 text-[10px]">
                          <span className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={`w-2.5 h-2.5 ${
                                  n <= stars ? 'text-amber-400 fill-amber-400' : 'text-slate-700'
                                }`}
                              />
                            ))}
                          </span>
                          <span className="text-emerald-400 font-semibold">
                            CN: {formatMoney(club.transferBudgetEur)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="text-center shrink-0 px-2.5 py-1 rounded-xl bg-slate-950/85 border border-slate-700/80">
                      <div className="text-[8px] text-slate-400 font-bold uppercase">OVR</div>
                      <div className="text-base font-black text-emerald-400 leading-tight">
                        {club.avgOvrTop11}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
            {clubs.length === 0 && (
              <div className="sm:col-span-2 fm-surface rounded-2xl p-10 text-center text-xs text-slate-400">
                Không tìm thấy CLB nào khớp với bộ lọc hiện tại.
              </div>
            )}
          </div>

          {/* Right: Desktop Sticky Live Club Dossier Preview + Mobile Bottom-Sheet Modal */}
          {inspectedClub && (
            <div
              className={`${
                mobileDossierOpen
                  ? 'fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end lg:static lg:inset-auto lg:z-auto lg:bg-transparent lg:backdrop-blur-none lg:block'
                  : 'hidden lg:block'
              } lg:col-span-4 lg:sticky lg:top-20`}
              onClick={() => setMobileDossierOpen(false)}
            >
              <div
                className="w-full max-h-[86dvh] overflow-y-auto rounded-t-3xl lg:rounded-2xl fm-surface border-emerald-500/40 mobile-bottom-nav lg:pb-0"
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  className="p-5 border-b border-white/10 relative"
                  style={{
                    background: `linear-gradient(135deg, ${inspectedClub.primaryColor ?? '#10b981'}38 0%, rgba(10, 18, 34, 0.92) 75%)`,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setMobileDossierOpen(false)}
                    className="lg:hidden absolute right-3 top-3 p-2 rounded-xl bg-slate-950/80 border border-slate-700 text-slate-200 cursor-pointer"
                    aria-label="Đóng hồ sơ CLB"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <div className="flex items-center gap-3.5 pr-10 lg:pr-0">
                  <ClubBadge club={inspectedClub} size="lg" />
                  <div className="min-w-0">
                    <h2 className="text-xl font-black text-white truncate">{inspectedClub.name}</h2>
                    <div className="text-xs text-slate-300">
                      {inspectedClub.leagueName} • {inspectedClub.country}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {inspectedClub.stadiumName} ({inspectedClub.stadiumSeats.toLocaleString()} chỗ)
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-4 text-center text-xs">
                  <div className="bg-slate-950/75 rounded-xl p-2 border border-white/8">
                    <div className="text-[10px] text-slate-400">OVR Top 11</div>
                    <div className="font-black text-base text-emerald-400">{inspectedClub.avgOvrTop11}</div>
                  </div>
                  <div className="bg-slate-950/75 rounded-xl p-2 border border-white/8">
                    <div className="text-[10px] text-slate-400">Ngân sách CN</div>
                    <div className="font-black text-sm text-amber-300 mt-0.5">
                      {formatMoney(inspectedClub.transferBudgetEur)}
                    </div>
                  </div>
                  <div className="bg-slate-950/75 rounded-xl p-2 border border-white/8">
                    <div className="text-[10px] text-slate-400">Đội hình</div>
                    <div className="font-black text-base text-sky-300">{inspectedClub.squadSize}</div>
                  </div>
                </div>
              </div>

              <div className="p-4 space-y-3.5 text-xs">
                <div className="flex items-center justify-between bg-slate-950/70 rounded-xl px-3 py-2 border border-white/8">
                  <span className="text-slate-400">HLV tiền nhiệm:</span>
                  <span className="font-bold text-slate-100">{inspectedCoach?.name ?? 'Đang trống ghế'}</span>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-emerald-400" />
                      Trụ cột đội hình hiện tại
                    </span>
                    <span className="text-slate-500">CA / PA</span>
                  </div>
                  <div className="space-y-1.5">
                    {inspectedTopPlayers.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between bg-slate-950/65 border border-white/6 rounded-lg px-2.5 py-1.5"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <PlayerAvatar player={p} size="xs" />
                          <span className="font-semibold text-slate-100 truncate">{p.name}</span>
                          <span className="px-1.5 py-0.2 rounded bg-slate-800 text-emerald-400 text-[10px] font-bold shrink-0">
                            {p.position}
                          </span>
                        </div>
                        <span className="font-bold text-slate-200 shrink-0">
                          {p.ca} <span className="text-slate-500">/ {p.pa}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-slate-400 bg-slate-950/55 rounded-lg p-2.5 border border-white/6">
                  <Wallet className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>
                    Quỹ lương: <strong className="text-slate-200">{formatMoney(inspectedClub.wageBudgetWeeklyEur)}/tuần</strong> •{' '}
                    Uy tín CLB: <strong className="text-emerald-300">{inspectedClub.reputation}/100</strong>
                  </span>
                </div>

                <button
                  onClick={() => {
                    playSuccessChime();
                    startCareer(inspectedClub.id, {
                      managerName: customMgrName,
                      slotId: selectedSlotId,
                    });
                  }}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-950/70 transition"
                >
                  <span>Ký hợp đồng dẫn dắt {inspectedClub.name}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
