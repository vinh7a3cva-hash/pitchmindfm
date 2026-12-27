import { useMemo, useState } from 'react';
import { Award, Calendar, GitBranch, ListOrdered, Trophy } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { ClubBadge } from './MediaBadges';
import {
  computeSwissStandings,
  DOMESTIC_WEEKS,
  UCL_KO_ROUND_NAMES,
  UCL_KO_WEEKS,
  UCL_SWISS_MD_WEEKS,
} from '../engine/cupEngine';

type UclSubTab = 'table' | 'schedule' | 'knockout';

export function CupsView() {
  const { ucl, uel, domesticCup, clubsById, userClubId, trophies, seasonAwards } = useGameStore();
  const [selectedCup, setSelectedCup] = useState<'ucl' | 'uel' | 'domestic_cup'>('ucl');
  const [uclTab, setUclTab] = useState<UclSubTab>('table');
  const [selectedMd, setSelectedMd] = useState<number>(1);
  const [onlyUserClub, setOnlyUserClub] = useState<boolean>(false);

  const activeCup = selectedCup === 'ucl' ? ucl : selectedCup === 'uel' ? uel : domesticCup;
  const isSwissEuro = (selectedCup === 'ucl' || selectedCup === 'uel') && activeCup?.format === 'swiss';

  const swissTable = useMemo(() => {
    if (!activeCup || activeCup.format !== 'swiss') return [];
    return computeSwissStandings(activeCup, clubsById);
  }, [activeCup, clubsById]);

  const userSwissRow = useMemo(
    () => swissTable.find((r) => r.clubId === userClubId),
    [swissTable, userClubId]
  );

  const swissScheduleMatches = useMemo(() => {
    if (!activeCup || activeCup.format !== 'swiss') return [];
    return activeCup.matches
      .filter((m) => m.phase === 'league')
      .filter((m) => (onlyUserClub ? m.homeClubId === userClubId || m.awayClubId === userClubId : m.matchday === selectedMd))
      .sort((a, b) => (a.matchday ?? 0) - (b.matchday ?? 0));
  }, [activeCup, onlyUserClub, userClubId, selectedMd]);

  const uclKoRounds = UCL_KO_ROUND_NAMES.map((name, idx) => ({
    idx,
    name,
    week: UCL_KO_WEEKS[idx],
  }));

  const domRounds = [
    { idx: 0, name: 'Vòng 1/8', week: DOMESTIC_WEEKS[0] },
    { idx: 1, name: 'Tứ kết', week: DOMESTIC_WEEKS[1] },
    { idx: 2, name: 'Bán kết', week: DOMESTIC_WEEKS[2] },
    { idx: 3, name: 'Chung kết', week: DOMESTIC_WEEKS[3] },
  ];

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            Đấu trường Cúp (Champions League Thể thức Thụy Sĩ &amp; Cúp Quốc gia)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            UEFA Champions League đá thể thức Thụy Sĩ 36 đội châu Âu (8 lượt vòng phân hạng: Top 8 vào thẳng 1/8, hạng 9–24 đá Play-off).
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            onClick={() => setSelectedCup('ucl')}
            className={`px-3.5 py-2 rounded-lg font-bold cursor-pointer transition ${
              selectedCup === 'ucl'
                ? 'bg-sky-600 text-white shadow-lg shadow-sky-900/40'
                : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
            }`}
          >
            Champions League (36 đội)
          </button>
          <button
            onClick={() => setSelectedCup('uel')}
            className={`px-3.5 py-2 rounded-lg font-bold cursor-pointer transition ${
              selectedCup === 'uel'
                ? 'bg-orange-600 text-white shadow-lg shadow-orange-900/40'
                : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
            }`}
          >
            Europa League C2 (36 đội)
          </button>
          <button
            onClick={() => setSelectedCup('domestic_cup')}
            className={`px-3.5 py-2 rounded-lg font-bold cursor-pointer transition ${
              selectedCup === 'domestic_cup'
                ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-900/40'
                : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
            }`}
          >
            Cúp Quốc gia
          </button>
        </div>
      </div>

      {/* SWISS MODEL EUROPEAN CUP VIEW (UCL & UEL) */}
      {isSwissEuro && activeCup && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="text-base font-bold text-slate-100">{activeCup.name}</h3>
                {activeCup.championClubId && (
                  <span className="px-3 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold">
                    🏆 Vô địch: {clubsById[activeCup.championClubId]?.name}
                  </span>
                )}
              </div>
              {userSwissRow ? (
                <p className="text-xs text-slate-400 mt-1">
                  Vị trí của bạn: <strong className="text-sky-400">Hạng #{userSwissRow.rank}/36</strong> •{' '}
                  <strong>{userSwissRow.points} điểm</strong> ({userSwissRow.won}T-{userSwissRow.drawn}H-{userSwissRow.lost}B, HS {userSwissRow.gd >= 0 ? `+${userSwissRow.gd}` : userSwissRow.gd}) •{' '}
                  <span
                    className={
                      userSwissRow.zone === 'top8'
                        ? 'text-emerald-400 font-semibold'
                        : userSwissRow.zone === 'playoff'
                        ? 'text-sky-400 font-semibold'
                        : 'text-rose-400 font-semibold'
                    }
                  >
                    {userSwissRow.zone === 'top8'
                      ? 'Nhóm Top 8 (Vào thẳng Vòng 1/8)'
                      : userSwissRow.zone === 'playoff'
                      ? 'Nhóm Play-off (Hạng 9–24)'
                      : 'Nhóm bị loại (Hạng 25–36)'}
                  </span>
                </p>
              ) : (
                <p className="text-xs text-slate-500 mt-1">
                  CLB của bạn không tham dự Champions League mùa này (chỉ gồm 36 CLB hàng đầu châu Âu).
                </p>
              )}
            </div>

            {/* Sub-tabs */}
            <div className="flex gap-1.5 text-xs">
              <button
                onClick={() => setUclTab('table')}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer ${
                  uclTab === 'table'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                <ListOrdered className="w-3.5 h-3.5" />
                BXH 36 đội
              </button>
              <button
                onClick={() => setUclTab('schedule')}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer ${
                  uclTab === 'schedule'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                8 Lượt phân hạng
              </button>
              <button
                onClick={() => setUclTab('knockout')}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer ${
                  uclTab === 'knockout'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" />
                Play-off &amp; Knock-out
              </button>
            </div>
          </div>

          {/* SUB-TAB 1: 36-TEAM SWISS TABLE */}
          {uclTab === 'table' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                  Hạng 1–8: Vào thẳng Vòng 1/8 (+€11M)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />
                  Hạng 9–24: Đá vòng Play-off Knock-out
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                  Hạng 25–36: Bị loại trực tiếp
                </span>
              </div>

              <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-slate-900 z-10">
                    <tr className="text-slate-400 border-b border-slate-800 text-left">
                      <th className="py-2 pl-2 pr-2">#</th>
                      <th className="py-2 pr-3">Câu lạc bộ</th>
                      <th className="py-2 pr-2">Pot</th>
                      <th className="py-2 pr-2 text-center">Tr</th>
                      <th className="py-2 pr-2 text-center">T</th>
                      <th className="py-2 pr-2 text-center">H</th>
                      <th className="py-2 pr-2 text-center">B</th>
                      <th className="py-2 pr-2 text-center">BT-BB</th>
                      <th className="py-2 pr-2 text-center">HS</th>
                      <th className="py-2 pr-3 text-center">Điểm</th>
                      <th className="py-2 pr-2">5 trận gần nhất</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {swissTable.map((row) => {
                      const isUser = row.clubId === userClubId;
                      const borderCls =
                        row.zone === 'top8'
                          ? 'border-l-4 border-l-emerald-500'
                          : row.zone === 'playoff'
                          ? 'border-l-4 border-l-sky-500'
                          : 'border-l-4 border-l-rose-500/70';
                      return (
                        <tr
                          key={row.clubId}
                          className={`${borderCls} ${
                            isUser ? 'bg-emerald-500/15 font-semibold' : 'hover:bg-slate-800/35'
                          }`}
                        >
                          <td className="py-2 pl-2 pr-2 font-bold text-slate-300">{row.rank}</td>
                          <td className="py-2 pr-3">
                            <div className="flex items-center gap-2">
                              <ClubBadge club={clubsById[row.clubId]} size="xs" />
                              <div>
                                <span className={isUser ? 'text-emerald-300 font-bold' : 'text-slate-100'}>
                                  {row.clubName} {isUser ? '★' : ''}
                                </span>
                                <span className="text-[10px] text-slate-500 ml-2">{row.leagueName}</span>
                              </div>
                            </div>
                          </td>
                          <td className="py-2 pr-2">
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-bold">
                              P{row.pot}
                            </span>
                          </td>
                          <td className="py-2 pr-2 text-center">{row.played}</td>
                          <td className="py-2 pr-2 text-center text-emerald-400">{row.won}</td>
                          <td className="py-2 pr-2 text-center text-slate-400">{row.drawn}</td>
                          <td className="py-2 pr-2 text-center text-rose-400">{row.lost}</td>
                          <td className="py-2 pr-2 text-center text-slate-400">
                            {row.gf}-{row.ga}
                          </td>
                          <td
                            className={`py-2 pr-2 text-center font-semibold ${
                              row.gd > 0 ? 'text-emerald-400' : row.gd < 0 ? 'text-rose-400' : 'text-slate-400'
                            }`}
                          >
                            {row.gd > 0 ? `+${row.gd}` : row.gd}
                          </td>
                          <td className="py-2 pr-3 text-center font-black text-slate-100 text-sm">
                            {row.points}
                          </td>
                          <td className="py-2 pr-2">
                            <div className="flex gap-1">
                              {row.form.map((f, i) => (
                                <span
                                  key={i}
                                  className={`w-4 h-4 rounded text-[10px] font-bold flex items-center justify-center ${
                                    f === 'W'
                                      ? 'bg-emerald-500/25 text-emerald-300'
                                      : f === 'D'
                                      ? 'bg-amber-500/25 text-amber-300'
                                      : 'bg-rose-500/25 text-rose-300'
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
          )}

          {/* SUB-TAB 2: 8 MATCHDAYS SCHEDULE */}
          {uclTab === 'schedule' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {UCL_SWISS_MD_WEEKS.map((wk, idx) => {
                    const md = idx + 1;
                    return (
                      <button
                        key={md}
                        disabled={onlyUserClub}
                        onClick={() => setSelectedMd(md)}
                        className={`px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer disabled:opacity-40 ${
                          !onlyUserClub && selectedMd === md
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
                        }`}
                      >
                        Lượt {md} <span className="text-[10px] opacity-75">(T{wk})</span>
                      </button>
                    );
                  })}
                </div>
                <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyUserClub}
                    onChange={(e) => setOnlyUserClub(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  Chỉ xem 8 trận của CLB mình
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {swissScheduleMatches.map((m) => {
                  const h = clubsById[m.homeClubId];
                  const a = clubsById[m.awayClubId];
                  const involvesUser = m.homeClubId === userClubId || m.awayClubId === userClubId;
                  return (
                    <div
                      key={m.id}
                      className={`rounded-lg border p-3 space-y-1.5 ${
                        involvesUser
                          ? 'bg-emerald-500/10 border-emerald-500/45'
                          : 'bg-slate-950/70 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span>Lượt {m.matchday}/8 • Tuần {m.week}</span>
                        <span>{m.played ? 'Đã đấu' : 'Chưa đấu'}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <ClubBadge club={h} size="xs" />
                          <span className={`truncate ${m.homeClubId === userClubId ? 'font-bold text-emerald-300' : 'text-slate-100'}`}>
                            {h?.name}
                          </span>
                        </div>
                        <span className="font-black text-sm">{m.played ? m.homeGoals : '—'}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <ClubBadge club={a} size="xs" />
                          <span className={`truncate ${m.awayClubId === userClubId ? 'font-bold text-emerald-300' : 'text-slate-100'}`}>
                            {a?.name}
                          </span>
                        </div>
                        <span className="font-black text-sm">{m.played ? m.awayGoals : '—'}</span>
                      </div>
                    </div>
                  );
                })}
                {swissScheduleMatches.length === 0 && (
                  <p className="text-slate-500 col-span-full py-4 text-center">
                    Không có trận đấu nào khớp bộ lọc.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* SUB-TAB 3: PLAY-OFF (9-24) -> R16 -> QF -> SF -> FINAL */}
          {uclTab === 'knockout' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
              {uclKoRounds.map((r) => {
                const matches = activeCup.matches.filter(
                  (m) => m.phase !== 'league' && m.roundIndex === r.idx
                );
                return (
                  <div key={r.idx} className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-200 border-b border-slate-800 pb-1.5">
                      <span>{r.name}</span>
                      <span className="text-slate-500">Tuần {r.week}</span>
                    </div>
                    {matches.length === 0 ? (
                      <div className="p-3 rounded-lg bg-slate-950/50 border border-slate-800/60 text-[11px] text-slate-500 text-center">
                        {r.idx === 0
                          ? 'Xác định sau Lượt 8 (Hạng 9–24)'
                          : r.idx === 1
                          ? 'Top 8 + 8 đội thắng Play-off'
                          : 'Chờ kết quả vòng trước'}
                      </div>
                    ) : (
                      matches.map((m) => {
                        const h = clubsById[m.homeClubId];
                        const a = clubsById[m.awayClubId];
                        const involvesUser = m.homeClubId === userClubId || m.awayClubId === userClubId;
                        return (
                          <div
                            key={m.id}
                            className={`rounded-lg border p-2.5 text-xs space-y-1 ${
                              involvesUser
                                ? 'bg-emerald-500/10 border-emerald-500/45'
                                : 'bg-slate-950/70 border-slate-800'
                            }`}
                          >
                            {m.leg && (
                              <div className="flex items-center justify-between text-[10px] text-slate-400 pb-0.5 border-b border-slate-800/70">
                                <span className="font-bold text-sky-300">
                                  {m.leg === 1 ? 'Lượt đi' : 'Lượt về'} • T{m.week}
                                </span>
                                {m.aggregateScore && (
                                  <span className="text-emerald-300 font-bold">
                                    Tổng: {m.aggregateScore}
                                  </span>
                                )}
                              </div>
                            )}
                            <div className="flex items-center justify-between">
                              <span
                                className={`truncate ${
                                  m.winnerId === m.homeClubId ? 'font-bold text-emerald-400' : 'text-slate-200'
                                }`}
                              >
                                {h?.name}
                              </span>
                              <span className="font-bold ml-2">{m.played ? m.homeGoals : '—'}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span
                                className={`truncate ${
                                  m.winnerId === m.awayClubId ? 'font-bold text-emerald-400' : 'text-slate-200'
                                }`}
                              >
                                {a?.name}
                              </span>
                              <span className="font-bold ml-2">{m.played ? m.awayGoals : '—'}</span>
                            </div>
                            {m.penaltiesWinnerId && (
                              <div className="text-[10px] text-amber-400">
                                Pen {m.penaltyScore ? `(${m.penaltyScore})` : ''}: {clubsById[m.penaltiesWinnerId]?.name} thắng
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* DOMESTIC CUP (OR LEGACY KNOCKOUT SAVE) */}
      {!isSwissEuro && activeCup && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-100">{activeCup.name}</h3>
            {selectedCup === 'ucl' && activeCup.format !== 'swiss' && (
              <span className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg">
                Bản lưu cũ đang chạy C1 cũ — Thể thức Thụy Sĩ 36 đội sẽ tự kích hoạt từ mùa giải mới hoặc sự nghiệp mới!
              </span>
            )}
            {activeCup.championClubId && (
              <span className="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold">
                🏆 Nhà vô địch: {clubsById[activeCup.championClubId]?.name}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {domRounds.map((r) => {
              const matches = activeCup.matches.filter((m) => m.roundIndex === r.idx);
              return (
                <div key={r.idx} className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-300 border-b border-slate-800 pb-1.5">
                    <span>{r.name}</span>
                    <span className="text-slate-500">Tuần {r.week}</span>
                  </div>
                  {matches.length === 0 ? (
                    <div className="p-3 rounded-lg bg-slate-950/50 border border-slate-800/60 text-xs text-slate-500 text-center">
                      Chờ xác định đội đi tiếp
                    </div>
                  ) : (
                    matches.map((m) => {
                      const h = clubsById[m.homeClubId];
                      const a = clubsById[m.awayClubId];
                      const involvesUser = m.homeClubId === userClubId || m.awayClubId === userClubId;
                      return (
                        <div
                          key={m.id}
                          className={`rounded-lg border p-2.5 text-xs space-y-1 ${
                            involvesUser
                              ? 'bg-emerald-500/10 border-emerald-500/40'
                              : 'bg-slate-950/70 border-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={`truncate ${
                                m.winnerId === m.homeClubId ? 'font-bold text-emerald-400' : 'text-slate-200'
                              }`}
                            >
                              {h?.name}
                            </span>
                            <span className="font-bold ml-2">{m.played ? m.homeGoals : '—'}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span
                              className={`truncate ${
                                m.winnerId === m.awayClubId ? 'font-bold text-emerald-400' : 'text-slate-200'
                              }`}
                            >
                              {a?.name}
                            </span>
                            <span className="font-bold ml-2">{m.played ? m.awayGoals : '—'}</span>
                          </div>
                          {m.penaltiesWinnerId && (
                            <div className="text-[10px] text-amber-400">
                              Pen: {clubsById[m.penaltiesWinnerId]?.name} thắng
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Hall of Fame: Ballon d'Or & Season Individual Awards */}
      <div className="bg-slate-900 border border-amber-500/30 rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-bold flex items-center gap-2 text-amber-300">
          <Trophy className="w-4 h-4 text-amber-400" />
          Quả Bóng Vàng &amp; Giải thưởng Cá nhân qua từng mùa (Hall of Fame)
        </h3>
        {seasonAwards.length === 0 ? (
          <p className="text-xs text-slate-500">
            Hoàn thành mùa giải đầu tiên để vinh danh Quả Bóng Vàng (Ballon d&apos;Or), Chiếc Giày Vàng, Vua Kiến tạo và Cậu Bé Vàng U21!
          </p>
        ) : (
          <div className="space-y-2.5 text-xs">
            {seasonAwards.map((aw) => (
              <div
                key={aw.seasonYear}
                className="bg-slate-950/75 border border-amber-500/25 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5"
              >
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5">
                  <div className="text-[10px] font-bold text-amber-300 uppercase">
                    Quả Bóng Vàng ({aw.seasonYear}/{String(aw.seasonYear + 1).slice(-2)})
                  </div>
                  <div className="font-black text-sm text-white mt-0.5">{aw.ballonDor.playerName}</div>
                  <div className="text-[11px] text-slate-400">
                    {aw.ballonDor.clubName} • {aw.ballonDor.goals}B/{aw.ballonDor.assists}KT (TB {aw.ballonDor.avgRating})
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[10px] font-bold text-emerald-400 uppercase">Chiếc Giày Vàng</div>
                  <div className="font-bold text-sm text-slate-100 mt-0.5">{aw.goldenBoot.playerName}</div>
                  <div className="text-[11px] text-slate-400">
                    {aw.goldenBoot.clubName} • {aw.goldenBoot.goals} bàn thắng
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[10px] font-bold text-sky-400 uppercase">Vua Kiến tạo</div>
                  <div className="font-bold text-sm text-slate-100 mt-0.5">{aw.topPlaymaker.playerName}</div>
                  <div className="text-[11px] text-slate-400">
                    {aw.topPlaymaker.clubName} • {aw.topPlaymaker.assists} kiến tạo
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[10px] font-bold text-fuchsia-400 uppercase">Cậu Bé Vàng (U21)</div>
                  <div className="font-bold text-sm text-slate-100 mt-0.5">{aw.goldenBoy.playerName}</div>
                  <div className="text-[11px] text-slate-400">
                    {aw.goldenBoy.clubName} ({aw.goldenBoy.age}t, CA {aw.goldenBoy.ca})
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Trophy Cabinet */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-bold flex items-center gap-2 text-amber-400">
          <Award className="w-4 h-4" />
          Phòng Truyền thống (Lịch sử Vô địch)
        </h3>
        {trophies.length === 0 ? (
          <p className="text-xs text-slate-500">Chưa có danh hiệu nào được trao trong sự nghiệp hiện tại.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {trophies.map((t, idx) => (
              <div
                key={idx}
                className="bg-slate-950/70 border border-amber-500/30 rounded-lg p-3 flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-amber-300">{t.competitionName}</div>
                  <div className="text-slate-400">
                    Mùa {t.seasonYear}/{String(t.seasonYear + 1).slice(-2)}
                  </div>
                </div>
                <span className="font-bold text-slate-100">{t.clubName}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
