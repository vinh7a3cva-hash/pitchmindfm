import { useMemo, useState } from 'react';
import { Binoculars, Eye, Globe2, Medal, Shield, Trophy, Users, X } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { computeStandings } from '../engine/seasonEngine';
import { autoPickTactics } from '../engine/formations';
import { ClubBadge, PlayerAvatar } from './MediaBadges';
import { PlayerProfileModal } from './PlayerProfileModal';
import { playUiClick } from '../engine/soundEngine';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { formatMoney } from '../hooks/useFormatters';
import type { Player } from '../types/game';

export function LeagueTableView() {
  const {
    activeLeagueId,
    userClubId,
    clubsById,
    playersById,
    tacticsByClub,
    fixtures,
    worldFixturesByLeague,
    currentWeek,
    leagues,
    pointsDeductions,
    scoutedPlayerIds,
    scoutPlayer,
  } = useGameStore();

  const [viewedLeagueId, setViewedLeagueId] = useState<string>(activeLeagueId ?? leagues[0]?.id ?? '');
  const [inspectClubId, setInspectClubId] = useState<string | null>(null);
  const [inspectPlayer, setInspectPlayer] = useState<Player | null>(null);
  const [scoutToast, setScoutToast] = useState<{ ok: boolean; message: string } | null>(null);

  useEscapeKey(() => {
    if (inspectPlayer) setInspectPlayer(null);
    else if (inspectClubId) setInspectClubId(null);
  }, Boolean(inspectClubId || inspectPlayer));

  const selectedLeagueId = viewedLeagueId || activeLeagueId || leagues[0]?.id || '';
  const isUserLeague = selectedLeagueId === activeLeagueId;

  const league = leagues.find((l) => l.id === selectedLeagueId);
  const leagueFixtures = useMemo(() => {
    if (isUserLeague) return fixtures;
    return worldFixturesByLeague[selectedLeagueId] ?? [];
  }, [isUserLeague, fixtures, worldFixturesByLeague, selectedLeagueId]);

  const leagueClubs = useMemo(
    () => Object.values(clubsById).filter((c) => c.leagueId === selectedLeagueId),
    [clubsById, selectedLeagueId]
  );

  const standings = useMemo(
    () => computeStandings(leagueClubs, leagueFixtures, isUserLeague ? pointsDeductions : {}),
    [leagueClubs, leagueFixtures, isUserLeague, pointsDeductions]
  );

  const scoutSet = useMemo(() => new Set(scoutedPlayerIds), [scoutedPlayerIds]);
  const isRevealed = (p: Player) => p.clubId === userClubId || p.ca >= 85 || scoutSet.has(p.id);

  const resolvePlayerClubName = (p: Player) => {
    const liveClub = p.clubId ? clubsById[p.clubId] : null;
    const baseName = liveClub?.name ?? p.clubName;
    return p.loanInfo ? `${baseName} (Mượn)` : baseName;
  };

  const resolvePlayerLeagueId = (p: Player) => {
    const liveClub = p.clubId ? clubsById[p.clubId] : null;
    return liveClub?.leagueId ?? p.leagueId;
  };

  const topScorers = useMemo(
    () =>
      Object.values(playersById)
        .filter((p) => resolvePlayerLeagueId(p) === selectedLeagueId && (p.goals ?? 0) > 0)
        .sort((a, b) => (b.goals ?? 0) - (a.goals ?? 0) || (b.assists ?? 0) - (a.assists ?? 0))
        .slice(0, 10),
    [playersById, clubsById, selectedLeagueId]
  );

  const topAssisters = useMemo(
    () =>
      Object.values(playersById)
        .filter((p) => resolvePlayerLeagueId(p) === selectedLeagueId && (p.assists ?? 0) > 0)
        .sort((a, b) => (b.assists ?? 0) - (a.assists ?? 0) || (b.goals ?? 0) - (a.goals ?? 0))
        .slice(0, 6),
    [playersById, clubsById, selectedLeagueId]
  );

  const recentFixtures = useMemo(() => {
    const playedWeeks = leagueFixtures.filter((f) => f.played).map((f) => f.week);
    const targetWeek = playedWeeks.length > 0 ? Math.max(...playedWeeks) : Math.max(1, currentWeek - 1);
    return leagueFixtures.filter((f) => f.week === targetWeek && f.played);
  }, [leagueFixtures, currentWeek]);

  // Inspected rival club data (squad + predicted XI)
  const inspectedClubData = useMemo(() => {
    if (!inspectClubId) return null;
    const club = clubsById[inspectClubId];
    if (!club) return null;
    const squad = Object.values(playersById)
      .filter((p) => p.clubId === inspectClubId)
      .sort((a, b) => b.ca - a.ca);
    const tac =
      tacticsByClub[inspectClubId] ?? autoPickTactics(squad, '4-3-3 DM Wide', 'gegenpress');
    const standingIdx = standings.findIndex((r) => r.clubId === inspectClubId);
    const standing = standingIdx >= 0 ? standings[standingIdx] : null;
    const xiIds = new Set(tac.startingXI.map((s) => s.playerId));
    return {
      club,
      squad,
      tac,
      rank: standingIdx >= 0 ? standingIdx + 1 : null,
      standing,
      xiIds,
    };
  }, [inspectClubId, clubsById, playersById, tacticsByClub, standings]);

  return (
    <div className="space-y-4 fm-fade-in">
      {/* 11-League World Switcher */}
      <div className="fm-surface rounded-2xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-white">
            <Globe2 className="w-4 h-4 text-emerald-400" />
            <span>Thế giới Bóng đá — Bảng xếp hạng trực tiếp 11 Giải VĐQG</span>
          </div>
          {!isUserLeague && activeLeagueId && (
            <button
              onClick={() => {
                playUiClick();
                setViewedLeagueId(activeLeagueId);
              }}
              className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-semibold cursor-pointer transition"
            >
              Về giải của bạn
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {leagues.map((lg) => {
            const active = lg.id === selectedLeagueId;
            const mine = lg.id === activeLeagueId;
            return (
              <button
                key={lg.id}
                onClick={() => {
                  playUiClick();
                  setViewedLeagueId(lg.id);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 border ${
                  active
                    ? 'bg-emerald-600/90 border-emerald-400/60 text-white shadow-sm'
                    : 'bg-slate-950/75 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                <span>{lg.name}</span>
                {mine && (
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-white/15 text-emerald-100 font-bold">
                    CỦA BẠN
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Main Standings Table */}
        <div className="xl:col-span-8 fm-surface rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-lg font-black text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>{league?.name}</span>
              </h2>
              <p className="text-xs text-slate-400">
                Bấm vào bất kỳ CLB nào để soi đội hình &amp; sơ đồ chiến thuật • Top 4: C1 • Top 5–6: C2 • Cuối bảng: Xuống hạng
              </p>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-800 text-slate-300 font-semibold">
              Quỹ thưởng: €{((league?.prizePoolEur ?? 0) / 1_000_000).toFixed(0)}M
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-slate-400 border-b border-slate-800 text-left">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">Câu lạc bộ</th>
                  <th className="py-2 px-2 text-center">Trận</th>
                  <th className="py-2 px-2 text-center">T</th>
                  <th className="py-2 px-2 text-center">H</th>
                  <th className="py-2 px-2 text-center">B</th>
                  <th className="py-2 px-2 text-center">BT</th>
                  <th className="py-2 px-2 text-center">BB</th>
                  <th className="py-2 px-2 text-center">HS</th>
                  <th className="py-2 px-2 text-center font-bold">Điểm</th>
                  <th className="py-2 pl-2">Phong độ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {standings.map((row, idx) => {
                  const pos = idx + 1;
                  const isUser = row.clubId === userClubId;
                  const isUcl = pos <= 4;
                  const isUel = pos === 5 || pos === 6;
                  const isRel = pos > standings.length - 3;

                  return (
                    <tr
                      key={row.clubId}
                      onClick={() => {
                        playUiClick();
                        setScoutToast(null);
                        setInspectClubId(row.clubId);
                      }}
                      className={`cursor-pointer group transition ${
                        isUser ? 'bg-emerald-500/15 font-semibold' : 'hover:bg-slate-800/50'
                      }`}
                      title={`Bấm để soi đội hình ${row.clubName}`}
                    >
                      <td className="py-2 pr-2">
                        <span
                          className={`inline-flex w-5 h-5 items-center justify-center rounded text-[11px] font-bold ${
                            isUcl
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : isUel
                              ? 'bg-sky-500/20 text-sky-400'
                              : isRel
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {pos}
                        </span>
                      </td>
                      <td className="py-2 pr-2 text-slate-100">
                        <div className="flex items-center gap-2">
                          <ClubBadge club={clubsById[row.clubId]} size="xs" />
                          <span className="group-hover:text-emerald-300 transition">{row.clubName}</span>
                          <Eye className="w-3 h-3 text-slate-500 opacity-0 group-hover:opacity-100 transition shrink-0" />
                          {isUserLeague && (pointsDeductions[row.clubId] ?? 0) > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">
                              -{pointsDeductions[row.clubId]}đ FFP
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-center text-slate-300">{row.played}</td>
                      <td className="py-2 px-2 text-center text-slate-300">{row.won}</td>
                      <td className="py-2 px-2 text-center text-slate-300">{row.drawn}</td>
                      <td className="py-2 px-2 text-center text-slate-300">{row.lost}</td>
                      <td className="py-2 px-2 text-center text-slate-300">{row.gf}</td>
                      <td className="py-2 px-2 text-center text-slate-300">{row.ga}</td>
                      <td className="py-2 px-2 text-center text-slate-300">
                        {row.gd > 0 ? `+${row.gd}` : row.gd}
                      </td>
                      <td className="py-2 px-2 text-center font-bold text-emerald-400 text-sm">
                        {row.points}
                      </td>
                      <td className="py-2 pl-2">
                        <div className="flex gap-1">
                          {row.form.map((f, i) => (
                            <span
                              key={i}
                              className={`w-4 h-4 rounded text-[10px] font-bold flex items-center justify-center ${
                                f === 'W'
                                  ? 'bg-emerald-500/25 text-emerald-400'
                                  : f === 'D'
                                  ? 'bg-slate-700 text-slate-300'
                                  : 'bg-rose-500/25 text-rose-400'
                              }`}
                            >
                              {f}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Top Scorers + Top Assisters + Recent Round Results */}
        <div className="xl:col-span-4 space-y-4">
          <div className="fm-surface rounded-2xl p-4">
            <h3 className="text-sm font-bold mb-3 flex items-center gap-1.5 text-amber-300">
              <Medal className="w-4 h-4" />
              <span>Vua phá lưới — {league?.name}</span>
            </h3>
            {topScorers.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có bàn thắng nào được ghi.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {topScorers.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setInspectPlayer(p)}
                    className="w-full text-left flex items-center justify-between py-1 border-b border-slate-800/60 last:border-0 gap-2 hover:bg-slate-800/35 rounded px-1 cursor-pointer transition"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-slate-500 w-4 shrink-0">{idx + 1}.</span>
                      <PlayerAvatar player={p} size="xs" />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-100 truncate">{p.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {resolvePlayerClubName(p)}
                        </div>
                      </div>
                    </div>
                    <span className="font-black text-emerald-400 shrink-0">{p.goals} bàn</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="fm-surface rounded-2xl p-4">
            <h3 className="text-sm font-bold mb-3 text-sky-300">Vua kiến tạo</h3>
            {topAssisters.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có kiến tạo nào.</p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {topAssisters.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setInspectPlayer(p)}
                    className="w-full text-left flex items-center justify-between py-1 border-b border-slate-800/60 last:border-0 hover:bg-slate-800/35 rounded px-1 cursor-pointer transition"
                  >
                    <div className="truncate pr-2">
                      <span className="text-slate-500 mr-1.5">{idx + 1}.</span>
                      <span className="font-medium text-slate-100">{p.name}</span>
                      <span className="text-slate-400 ml-1">({resolvePlayerClubName(p)})</span>
                    </div>
                    <span className="font-bold text-sky-400 shrink-0">{p.assists} KT</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="fm-surface rounded-2xl p-4">
            <h3 className="text-sm font-bold mb-3">Kết quả vòng gần nhất</h3>
            {recentFixtures.length === 0 ? (
              <p className="text-xs text-slate-500">Bấm Đá vòng 1 để xem kết quả.</p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {recentFixtures.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between bg-slate-950/60 rounded-lg px-2.5 py-1.5"
                  >
                    <span className="truncate w-[40%] text-right text-slate-200">
                      {clubsById[f.homeClubId]?.name}
                    </span>
                    <span className="font-bold text-emerald-400 px-2">
                      {f.homeGoals} - {f.awayGoals}
                    </span>
                    <span className="truncate w-[40%] text-slate-200">
                      {clubsById[f.awayClubId]?.name}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Rival Club Inspector Modal (Soi đội hình & sơ đồ chiến thuật đối thủ) */}
      {inspectedClubData && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={() => setInspectClubId(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[88vh] overflow-y-auto fm-surface rounded-2xl border-emerald-500/40 p-5 space-y-4 text-xs text-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <ClubBadge club={inspectedClubData.club} size="lg" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-black text-white truncate">
                      {inspectedClubData.club.name}
                    </h2>
                    {inspectedClubData.rank && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                        Hạng #{inspectedClubData.rank}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                      Sơ đồ: {inspectedClubData.tac.formationId}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                    <span>Sân {inspectedClubData.club.stadiumName}</span>
                    <span>•</span>
                    <span>OVR Top 11: <strong className="text-emerald-400">{inspectedClubData.club.avgOvrTop11}</strong></span>
                    <span>•</span>
                    <span>Ngân sách CN: <strong className="text-amber-300">{formatMoney(inspectedClubData.club.transferBudgetEur)}</strong></span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setInspectClubId(null)}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer shrink-0"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {scoutToast && (
              <div
                className={`rounded-lg px-3 py-2 border font-semibold ${
                  scoutToast.ok
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                }`}
              >
                {scoutToast.message}
              </div>
            )}

            {/* Predicted Starting XI Strip */}
            <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Đội hình xuất phát dự kiến ({inspectedClubData.tac.formationId})</span>
                </div>
                <span className="text-[10px] text-slate-400">
                  Lối chơi: <strong className="text-slate-200">{inspectedClubData.tac.styleId}</strong>
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {inspectedClubData.tac.startingXI.map((slot) => {
                  const pl = playersById[slot.playerId];
                  if (!pl) return null;
                  const rev = isRevealed(pl);
                  return (
                    <button
                      key={slot.slotId}
                      type="button"
                      onClick={() => setInspectPlayer(pl)}
                      className="text-left rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/40 px-2.5 py-2 flex items-center justify-between gap-1.5 cursor-pointer transition"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="text-[9px] font-black px-1 py-0.2 rounded bg-emerald-500/20 text-emerald-300 shrink-0">
                            {slot.label}
                          </span>
                          <span className="font-bold text-slate-100 truncate">{pl.name}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {pl.age}t • {pl.goals ?? 0}B {pl.assists ?? 0}KT
                          {pl.loanInfo ? ' • Mượn' : ''}
                        </div>
                      </div>
                      <span className="font-black text-xs text-emerald-400 shrink-0">
                        {rev ? pl.ca : `~${Math.max(50, pl.ca - 3)}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Full Club Squad List */}
            <div className="space-y-2">
              <div className="font-bold text-slate-200 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-400" />
                <span>Toàn bộ danh sách cầu thủ ({inspectedClubData.squad.length} người)</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-800 text-left">
                      <th className="py-1.5 pr-2">Cầu thủ</th>
                      <th className="py-1.5 px-2">Vị trí</th>
                      <th className="py-1.5 px-2 text-center">Tuổi</th>
                      <th className="py-1.5 px-2 text-center">CA / PA</th>
                      <th className="py-1.5 px-2 text-center">B / KT</th>
                      <th className="py-1.5 px-2 text-right">Giá trị</th>
                      <th className="py-1.5 pl-2 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {inspectedClubData.squad.map((pl) => {
                      const rev = isRevealed(pl);
                      const isXI = inspectedClubData.xiIds.has(pl.id);
                      return (
                        <tr key={pl.id} className="hover:bg-slate-800/40">
                          <td className="py-1.5 pr-2">
                            <div className="flex items-center gap-2">
                              <PlayerAvatar player={pl} size="xs" />
                              <div>
                                <div className="font-semibold text-slate-100 flex items-center gap-1.5">
                                  <span>{pl.name}</span>
                                  {isXI && (
                                    <span className="px-1 py-0.2 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-bold">
                                      XI
                                    </span>
                                  )}
                                  {pl.loanInfo && (
                                    <span className="px-1 py-0.2 rounded bg-sky-500/20 text-sky-300 text-[9px] font-bold">
                                      Mượn từ {pl.loanInfo.parentClubName}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-1.5 px-2 text-emerald-400 font-semibold">{pl.position}</td>
                          <td className="py-1.5 px-2 text-center text-slate-300">{pl.age}</td>
                          <td className="py-1.5 px-2 text-center font-semibold">
                            {rev ? (
                              <>
                                {pl.ca} <span className="text-slate-500">/ {pl.pa}</span>
                              </>
                            ) : (
                              <span className="text-amber-300">~{Math.max(50, pl.ca - 3)}-{Math.min(99, pl.ca + 3)}</span>
                            )}
                          </td>
                          <td className="py-1.5 px-2 text-center text-slate-300">
                            {pl.goals ?? 0} / {pl.assists ?? 0}
                          </td>
                          <td className="py-1.5 px-2 text-right text-emerald-400 font-semibold">
                            {formatMoney(pl.marketValueEur)}
                          </td>
                          <td className="py-1.5 pl-2 text-right">
                            <div className="inline-flex gap-1">
                              {!rev && (
                                <button
                                  onClick={() => setScoutToast(scoutPlayer(pl.id))}
                                  className="px-2 py-1 rounded bg-sky-600/80 hover:bg-sky-500 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  title="Check chính xác CA, PA & chỉ số ẩn"
                                >
                                  <Binoculars className="w-3 h-3" />
                                  Check
                                </button>
                              )}
                              <button
                                onClick={() => setInspectPlayer(pl)}
                                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                              >
                                Hồ sơ
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {inspectPlayer && (
        <PlayerProfileModal
          player={inspectPlayer}
          onClose={() => setInspectPlayer(null)}
        />
      )}
    </div>
  );
}
