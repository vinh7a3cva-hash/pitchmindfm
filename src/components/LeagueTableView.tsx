import { useMemo, useState } from 'react';
import { Globe2, Medal, Trophy } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { computeStandings } from '../engine/seasonEngine';
import { ClubBadge, PlayerAvatar } from './MediaBadges';
import { playUiClick } from '../engine/soundEngine';

export function LeagueTableView() {
  const {
    activeLeagueId,
    userClubId,
    clubsById,
    playersById,
    fixtures,
    worldFixturesByLeague,
    currentWeek,
    leagues,
    pointsDeductions,
  } = useGameStore();

  const [viewedLeagueId, setViewedLeagueId] = useState<string>(activeLeagueId ?? leagues[0]?.id ?? '');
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

  const topScorers = useMemo(
    () =>
      Object.values(playersById)
        .filter((p) => p.leagueId === selectedLeagueId && (p.goals ?? 0) > 0)
        .sort((a, b) => (b.goals ?? 0) - (a.goals ?? 0) || (b.assists ?? 0) - (a.assists ?? 0))
        .slice(0, 10),
    [playersById, selectedLeagueId]
  );

  const topAssisters = useMemo(
    () =>
      Object.values(playersById)
        .filter((p) => p.leagueId === selectedLeagueId && (p.assists ?? 0) > 0)
        .sort((a, b) => (b.assists ?? 0) - (a.assists ?? 0) || (b.goals ?? 0) - (a.goals ?? 0))
        .slice(0, 6),
    [playersById, selectedLeagueId]
  );

  const recentFixtures = useMemo(() => {
    const playedWeeks = leagueFixtures.filter((f) => f.played).map((f) => f.week);
    const targetWeek = playedWeeks.length > 0 ? Math.max(...playedWeeks) : Math.max(1, currentWeek - 1);
    return leagueFixtures.filter((f) => f.week === targetWeek && f.played);
  }, [leagueFixtures, currentWeek]);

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
                Xanh lá: Vô địch / Cúp C1 (Top 4) • Xanh dương: Cúp C2 • Đỏ: Nhóm xuống hạng (Bottom 3)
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
                      className={`${
                        isUser ? 'bg-emerald-500/15 font-semibold' : 'hover:bg-slate-800/40'
                      }`}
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
                          <span>{row.clubName}</span>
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
                  <div
                    key={p.id}
                    className="flex items-center justify-between py-1 border-b border-slate-800/60 last:border-0 gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-slate-500 w-4 shrink-0">{idx + 1}.</span>
                      <PlayerAvatar player={p} size="xs" />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-100 truncate">{p.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">{p.clubName}</div>
                      </div>
                    </div>
                    <span className="font-black text-emerald-400 shrink-0">{p.goals} bàn</span>
                  </div>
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
                  <div
                    key={p.id}
                    className="flex items-center justify-between py-1 border-b border-slate-800/60 last:border-0"
                  >
                    <div className="truncate pr-2">
                      <span className="text-slate-500 mr-1.5">{idx + 1}.</span>
                      <span className="font-medium text-slate-100">{p.name}</span>
                      <span className="text-slate-500 ml-1">({p.clubName})</span>
                    </div>
                    <span className="font-bold text-sky-400 shrink-0">{p.assists} KT</span>
                  </div>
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
    </div>
  );
}
