import { useMemo, useState } from 'react';
import { ArrowUpRight, FileSignature, RotateCcw, Send, TrendingUp, Users, X } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { PlayerProfileModal } from './PlayerProfileModal';
import { PlayerAvatar } from './MediaBadges';
import { getLoanOffersForPlayer } from '../engine/developmentEngine';
import { getPlayerForm } from '../engine/match/matchMath';
import type { Player } from '../types/game';

function formatMoney(eur: number): string {
  if (eur >= 1_000_000) return `€${(eur / 1_000_000).toFixed(1)}M`;
  return `€${Math.round(eur / 1000)}K`;
}

export function SquadView() {
  const { userClubId, seasonYear, playersById, clubsById, loanOutPlayer, recallLoanedPlayer, renewPlayerContract } =
    useGameStore();
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'squad' | 'loaned'>('squad');
  const [inspectPlayer, setInspectPlayer] = useState<Player | null>(null);
  const [loanModalPlayer, setLoanModalPlayer] = useState<Player | null>(null);
  const [renewPlayer, setRenewPlayer] = useState<Player | null>(null);
  const [renewWage, setRenewWage] = useState<number>(20000);
  const [renewYears, setRenewYears] = useState<number>(3);
  const [renewFeedback, setRenewFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const squad = useMemo(() => {
    if (!userClubId) return [];
    return Object.values(playersById)
      .filter((p) => p.clubId === userClubId)
      .filter((p) => groupFilter === 'ALL' || p.positionGroup === groupFilter)
      .sort((a, b) => b.ca - a.ca);
  }, [userClubId, playersById, groupFilter]);

  const loanedOutPlayers = useMemo(() => {
    if (!userClubId) return [];
    return Object.values(playersById)
      .filter((p) => p.loanInfo?.parentClubId === userClubId)
      .sort((a, b) => b.ca - a.ca);
  }, [userClubId, playersById]);

  const loanOffers = useMemo(() => {
    if (!loanModalPlayer || !userClubId) return [];
    return getLoanOffersForPlayer(loanModalPlayer, clubsById, userClubId);
  }, [loanModalPlayer, clubsById, userClubId]);

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-400" />
              Đội hình &amp; Cho mượn Cầu thủ trẻ
            </h2>
            <p className="text-xs text-slate-400">
              Bấm tên cầu thủ xem hồ sơ chi tiết, hoặc bấm <strong>Cho mượn</strong> để gửi cầu thủ trẻ sang CLB khác đá chính &amp; tăng tốc phát triển kỹ năng.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              onClick={() => setViewMode('squad')}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                viewMode === 'squad'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
              }`}
            >
              Đội một ({Object.values(playersById).filter((p) => p.clubId === userClubId).length})
            </button>
            <button
              onClick={() => setViewMode('loaned')}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'loaned'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              Đang cho mượn ({loanedOutPlayers.length})
            </button>
          </div>
        </div>

        {viewMode === 'squad' && (
          <>
            <div className="flex flex-wrap gap-1.5 text-xs mb-4">
              {['ALL', 'GK', 'DEF', 'DM', 'CM', 'AM', 'W', 'ST'].map((g) => (
                <button
                  key={g}
                  onClick={() => setGroupFilter(g)}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition ${
                    groupFilter === g
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            {/* Mobile Native Card List (< md) — Zero horizontal table scrolling! */}
            <div className="md:hidden space-y-2.5 text-xs">
              {squad.map((p) => {
                const isYouth = p.age <= 23;
                const caGrow = p.recentGrowth?.ca ?? 0;
                const isLoanedIn = p.loanInfo?.loanClubId === userClubId;
                const expiringSoon = !isLoanedIn && p.contractUntilYear <= seasonYear + 1;
                const canLoan = !isLoanedIn && (p.injuredWeeks ?? 0) === 0 && squad.length > 16;
                const stam = p.stamina ?? 100;
                const form = getPlayerForm(p);
                return (
                  <div
                    key={p.id}
                    className="mobile-card-item bg-slate-950/85 border border-slate-800 rounded-xl p-3 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setInspectPlayer(p)}
                        className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                      >
                        <PlayerAvatar player={p} size="md" />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-100 truncate flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-400 text-[10px] font-bold">
                              {p.position}
                            </span>
                            <span className="truncate">{p.name}</span>
                            {p.setPieceRoles.isCaptain && (
                              <span className="px-1 rounded bg-amber-500/20 text-amber-400 text-[10px] font-bold">
                                C
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span>{p.age}t</span>
                            <span>•</span>
                            <span>{p.goals ?? 0}B / {p.assists ?? 0}KT</span>
                            <span>•</span>
                            {(p.injuredWeeks ?? 0) > 0 ? (
                              <span className="text-amber-400 font-semibold">Chấn thương {p.injuredWeeks}t</span>
                            ) : (p.suspendedMatches ?? 0) > 0 ? (
                              <span className="text-rose-400 font-semibold">Treo giò {p.suspendedMatches}tr</span>
                            ) : (
                              <span className="text-emerald-400">Sẵn sàng</span>
                            )}
                          </div>
                        </div>
                      </button>

                      <div className="text-right shrink-0">
                        <div className="font-bold text-slate-100">
                          {p.ca}
                          <span className="text-slate-500"> / {p.pa}</span>
                          {caGrow > 0 && <span className="ml-1 text-emerald-400 text-[10px]">+{caGrow}</span>}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 flex items-center justify-end gap-1">
                          <span className={`px-1.5 py-0.2 rounded border font-bold ${form.badgeClass}`}>
                            {form.arrow} {form.label}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {formatMoney(p.weeklyWageEur)}/t • HĐ {p.contractUntilYear}
                        </div>
                      </div>
                    </div>

                    {/* Stamina bar */}
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-500 w-12">Thể lực</span>
                      <div className="flex-1 bg-slate-800 rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-full ${
                            stam >= 75 ? 'bg-emerald-500' : stam >= 55 ? 'bg-amber-400' : 'bg-rose-500'
                          }`}
                          style={{ width: `${stam}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-bold text-slate-300 w-8 text-right">{stam}%</span>
                    </div>

                    {/* Touch-friendly Actions */}
                    <div className="grid grid-cols-3 gap-1.5 pt-1.5 border-t border-slate-800/80">
                      <button
                        onClick={() => setInspectPlayer(p)}
                        className="min-h-[38px] px-2 py-1.5 rounded-lg bg-slate-800 active:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                      >
                        Hồ sơ
                      </button>
                      {!isLoanedIn ? (
                        <button
                          onClick={() => {
                            setRenewPlayer(p);
                            setRenewWage(Math.round(Math.max(p.weeklyWageEur * 1.1, 10000) / 500) * 500);
                            setRenewYears(3);
                            setRenewFeedback(null);
                          }}
                          className={`min-h-[38px] px-2 py-1.5 rounded-lg font-semibold cursor-pointer ${
                            expiringSoon
                              ? 'bg-amber-500/25 border border-amber-500/50 text-amber-200'
                              : 'bg-slate-800 active:bg-slate-700 text-slate-200'
                          }`}
                        >
                          Gia hạn
                        </button>
                      ) : (
                        <span className="min-h-[38px] flex items-center justify-center text-[10px] text-sky-400 font-semibold">
                          Đang mượn
                        </span>
                      )}
                      <button
                        disabled={!canLoan}
                        onClick={() => setLoanModalPlayer(p)}
                        className={`min-h-[38px] px-2 py-1.5 rounded-lg font-semibold disabled:opacity-35 cursor-pointer ${
                          isYouth && !isLoanedIn
                            ? 'bg-indigo-600/85 active:bg-indigo-500 text-white'
                            : 'bg-slate-800 active:bg-slate-700 text-slate-200'
                        }`}
                      >
                        Cho mượn
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-800 text-left">
                    <th className="py-2 pr-3">Cầu thủ</th>
                    <th className="py-2 pr-3">Vị trí</th>
                    <th className="py-2 pr-3">Tuổi</th>
                    <th className="py-2 pr-3">CA / PA</th>
                    <th className="py-2 pr-3">Phong độ</th>
                    <th className="py-2 pr-3">Thể lực</th>
                    <th className="py-2 pr-3">Bàn / KT</th>
                    <th className="py-2 pr-3">Thẻ (V/Đ)</th>
                    <th className="py-2 pr-3">Trạng thái</th>
                    <th className="py-2 pr-3">Hợp đồng &amp; Lương</th>
                    <th className="py-2 text-right">Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {squad.map((p) => {
                    const isYouth = p.age <= 23;
                    const caGrow = p.recentGrowth?.ca ?? 0;
                    const isLoanedIn = p.loanInfo?.loanClubId === userClubId;
                    const expiringSoon = !isLoanedIn && p.contractUntilYear <= seasonYear + 1;
                    const canLoan = !isLoanedIn && (p.injuredWeeks ?? 0) === 0 && squad.length > 16;
                    const form = getPlayerForm(p);
                    return (
                      <tr key={p.id} className="hover:bg-slate-800/40">
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2.5">
                            <PlayerAvatar player={p} size="sm" />
                            <div>
                              <button
                                onClick={() => setInspectPlayer(p)}
                                className="text-left font-semibold text-slate-100 hover:text-emerald-400 flex items-center gap-1.5 cursor-pointer"
                              >
                                {p.name}
                                {p.setPieceRoles.isCaptain && (
                                  <span className="px-1 py-0.2 rounded bg-amber-500/20 text-amber-400 text-[10px]">
                                    C
                                  </span>
                                )}
                                {isYouth && p.pa - p.ca >= 6 && (
                                  <span className="px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-bold">
                                    U23 Tiềm năng
                                  </span>
                                )}
                              </button>
                              {p.traits.length > 0 && (
                                <div className="text-[10px] text-slate-500 truncate max-w-[200px]">
                                  {p.traits.slice(0, 3).join(', ')}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-400 font-semibold">
                            {p.position}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">{p.age}</td>
                        <td className="py-2.5 pr-3 font-bold">
                          <span className="text-slate-100">{p.ca}</span>
                          <span className="text-slate-500"> / {p.pa}</span>
                          {caGrow > 0 && (
                            <span className="ml-1 text-emerald-400 text-[10px]">↑+{caGrow}</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          <span
                            title={`TB ${form.avgRating} (${form.multiplier >= 1 ? '+' : ''}${Math.round((form.multiplier - 1) * 100)}% hiệu suất thi đấu)`}
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-bold ${form.badgeClass}`}
                          >
                            {form.arrow} {form.label}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="w-16 bg-slate-800 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-full ${
                                (p.stamina ?? 100) >= 75
                                  ? 'bg-emerald-500'
                                  : (p.stamina ?? 100) >= 55
                                  ? 'bg-amber-400'
                                  : 'bg-rose-500'
                              }`}
                              style={{ width: `${p.stamina ?? 100}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          {p.goals ?? 0} / {p.assists ?? 0}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="text-amber-400">{p.yellowCards ?? 0}</span> /{' '}
                          <span className="text-rose-400">{p.redCards ?? 0}</span>
                        </td>
                        <td className="py-2.5 pr-3">
                          {(p.injuredWeeks ?? 0) > 0 ? (
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 font-medium">
                              Chấn thương {p.injuredWeeks} tuần
                            </span>
                          ) : (p.suspendedMatches ?? 0) > 0 ? (
                            <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 font-medium">
                              Treo giò {p.suspendedMatches} trận
                            </span>
                          ) : (
                            <span className="text-emerald-400">Sẵn sàng</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-300">
                          <div>{formatMoney(p.weeklyWageEur)}/tuần</div>
                          {isLoanedIn ? (
                            <span className="text-[10px] text-sky-400 font-semibold">
                              Mượn từ {p.loanInfo?.parentClubName}
                            </span>
                          ) : (
                            <span
                              className={`text-[10px] ${
                                expiringSoon ? 'text-amber-400 font-bold' : 'text-slate-500'
                              }`}
                            >
                              HĐ đến {p.contractUntilYear}
                              {expiringSoon ? ' (Sắp hết hạn!)' : ''}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {!isLoanedIn && (
                              <button
                                onClick={() => {
                                  setRenewPlayer(p);
                                  setRenewWage(Math.round((Math.max(p.weeklyWageEur * 1.1, 10000)) / 500) * 500);
                                  setRenewYears(3);
                                  setRenewFeedback(null);
                                }}
                                className={`px-2 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                                  expiringSoon
                                    ? 'bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/50 text-amber-300'
                                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                                }`}
                                title="Đàm phán gia hạn hợp đồng"
                              >
                                <FileSignature className="w-3 h-3" />
                                Gia hạn
                              </button>
                            )}
                            <button
                              disabled={!canLoan}
                              onClick={() => setLoanModalPlayer(p)}
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-35 transition ${
                                isYouth && !isLoanedIn
                                  ? 'bg-indigo-600/25 hover:bg-indigo-600/45 border border-indigo-500/45 text-indigo-300'
                                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                              }`}
                              title={
                                canLoan
                                  ? 'Gửi sang CLB khác theo dạng cho mượn để tích lũy kinh nghiệm'
                                  : 'Cần tối thiểu 17 cầu thủ khỏe mạnh (không áp dụng cho cầu thủ đi mượn)'
                              }
                            >
                              <Send className="w-3 h-3" />
                              Mượn đi
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* LOAN WATCH TAB */}
        {viewMode === 'loaned' && (
          <div className="space-y-3">
            {loanedOutPlayers.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 space-y-2">
                <p>Hiện chưa có cầu thủ nào được cho mượn.</p>
                <p className="text-slate-500">
                  Hãy chuyển sang tab <strong>Đội một</strong> và bấm <strong>Cho mượn</strong> ở các tài năng U23 để giúp họ đá chính hàng tuần và phát triển kỹ năng nhanh hơn 1.6x!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {loanedOutPlayers.map((p) => {
                  const li = p.loanInfo!;
                  return (
                    <div
                      key={p.id}
                      className="bg-slate-950/80 border border-indigo-500/35 rounded-xl p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <PlayerAvatar player={p} size="md" />
                          <div>
                            <button
                              onClick={() => setInspectPlayer(p)}
                              className="font-bold text-sm text-slate-100 hover:text-emerald-400 cursor-pointer text-left"
                            >
                              {p.name}
                            </button>
                            <div className="text-[11px] text-slate-400">
                              {p.position} • {p.age} tuổi • CA <strong className="text-slate-100">{p.ca}</strong> / PA {p.pa}
                            </div>
                          </div>
                        </div>
                        {li.caGainedOnLoan > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold text-[11px] flex items-center gap-1">
                            <TrendingUp className="w-3 h-3" /> +{li.caGainedOnLoan} CA
                          </span>
                        )}
                      </div>

                      <div className="bg-slate-900 rounded-lg p-2.5 space-y-1 text-[11px]">
                        <div className="flex justify-between">
                          <span className="text-slate-400">CLB đang mượn:</span>
                          <span className="font-bold text-indigo-300">{li.loanClubName}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Đối tác trả lương:</span>
                          <span className="font-semibold text-emerald-400">{li.wageSharePct}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Thi đấu / Bàn / KT:</span>
                          <span className="font-semibold text-slate-200">
                            {li.matchesPlayed} trận • {li.goals} bàn • {li.assists} KT
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Điểm trung bình:</span>
                          <span className="font-bold text-amber-300">{li.avgRating.toFixed(2)}</span>
                        </div>
                      </div>

                      <button
                        onClick={() => recallLoanedPlayer(p.id)}
                        className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Gọi về đội một ngay (Recall)
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Loan Offer Selection Modal */}
      {loanModalPlayer && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-xl w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-100">
                  Chọn CLB cho mượn: {loanModalPlayer.name}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {loanModalPlayer.position} • {loanModalPlayer.age} tuổi • CA {loanModalPlayer.ca} / PA {loanModalPlayer.pa} • Lương {formatMoney(loanModalPlayer.weeklyWageEur)}/tuần
                </p>
              </div>
              <button
                onClick={() => setLoanModalPlayer(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              {loanOffers.map((offer) => (
                <div
                  key={offer.clubId}
                  className="bg-slate-950/80 border border-slate-800 hover:border-indigo-500/50 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold text-sm text-slate-100">
                      {offer.clubName}{' '}
                      <span className="text-[11px] font-normal text-slate-400">({offer.leagueName})</span>
                    </div>
                    <div className="text-sky-300">{offer.playingTimeLabel}</div>
                    <div className="text-emerald-400 text-[11px]">
                      {offer.growthLabel} • Đối tác trả <strong>{offer.wageSharePct}% lương</strong>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      loanOutPlayer(loanModalPlayer.id, offer.clubId, offer.wageSharePct);
                      setLoanModalPlayer(null);
                      setViewMode('loaned');
                    }}
                    className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer"
                  >
                    Đồng ý cho mượn
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Contract Renewal Modal */}
      {renewPlayer && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-100">
                  Gia hạn hợp đồng: {renewPlayer.name}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  HĐ hiện tại đến {renewPlayer.contractUntilYear} • Lương hiện tại {formatMoney(renewPlayer.weeklyWageEur)}/tuần • Loyalty {renewPlayer.hiddenAttributes?.loyalty ?? 12}/20
                </p>
              </div>
              <button
                onClick={() => setRenewPlayer(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-300 font-semibold block mb-1">
                  Đề nghị lương mới/tuần: <span className="text-emerald-400">{formatMoney(renewWage)}</span>
                </label>
                <input
                  type="range"
                  min={Math.max(5000, Math.round(renewPlayer.weeklyWageEur * 0.85))}
                  max={Math.max(50000, Math.round(renewPlayer.weeklyWageEur * 1.8))}
                  step={500}
                  value={renewWage}
                  onChange={(e) => setRenewWage(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>

              <div>
                <label className="text-slate-300 font-semibold block mb-1">Thời hạn hợp đồng mới</label>
                <div className="flex gap-2">
                  {[2, 3, 4, 5].map((y) => (
                    <button
                      key={y}
                      type="button"
                      onClick={() => setRenewYears(y)}
                      className={`flex-1 py-1.5 rounded-lg font-bold border cursor-pointer ${
                        renewYears === y
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-slate-950 border-slate-700 text-slate-400'
                      }`}
                    >
                      {y} năm
                    </button>
                  ))}
                </div>
              </div>

              {renewFeedback && (
                <div
                  className={`p-2.5 rounded-lg border font-medium ${
                    renewFeedback.ok
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  }`}
                >
                  {renewFeedback.message}
                </div>
              )}

              <button
                onClick={() => {
                  const res = renewPlayerContract(renewPlayer.id, renewWage, renewYears);
                  setRenewFeedback(res);
                  if (res.ok) {
                    window.setTimeout(() => setRenewPlayer(null), 900);
                  }
                }}
                className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
              >
                Gửi đề nghị gia hạn
              </button>
            </div>
          </div>
        </div>
      )}

      {inspectPlayer && (
        <PlayerProfileModal player={inspectPlayer} onClose={() => setInspectPlayer(null)} />
      )}
    </div>
  );
}
