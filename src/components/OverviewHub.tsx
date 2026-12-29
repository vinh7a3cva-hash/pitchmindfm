import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Flame,
  Inbox,
  Mic,
  Play,
  Sliders,
  Sparkles,
  Trophy,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { computeStandings } from '../engine/seasonEngine';
import { getTransferWindowState } from '../engine/transferEngine';
import { buildPressConferencePrompt, getDerbyInfo } from '../engine/rivalryEngine';
import { playSuccessChime, playUiClick } from '../engine/soundEngine';
import { ClubBadge, PlayerAvatar } from './MediaBadges';
import { formatMoney } from '../hooks/useFormatters';
import type { NewsItem } from '../types/game';

const NEWS_STYLE: Record<NewsItem['category'], { label: string; border: string; badge: string }> = {
  match: { label: 'Trận đấu', border: 'border-l-emerald-500', badge: 'bg-emerald-500/15 text-emerald-300' },
  finance: { label: 'Tài chính & CN', border: 'border-l-amber-500', badge: 'bg-amber-500/15 text-amber-300' },
  tactics: { label: 'Chiến thuật', border: 'border-l-sky-500', badge: 'bg-sky-500/15 text-sky-300' },
  discipline: { label: 'Kỷ luật & Y tế', border: 'border-l-rose-500', badge: 'bg-rose-500/15 text-rose-300' },
  season: { label: 'Mùa giải', border: 'border-l-indigo-500', badge: 'bg-indigo-500/15 text-indigo-300' },
};

export function OverviewHub() {
  const {
    userClubId,
    activeLeagueId,
    clubsById,
    playersById,
    fixtures,
    ucl,
    uel,
    domesticCup,
    pointsDeductions,
    incomingBids,
    tacticalFamiliarity,
    managerSupport,
    currentWeek,
    maxWeeks,
    seasonYear,
    news,
    tacticsByClub,
    pressConferenceBonus,
    submitPressConference,
    oppositionInstructions,
    toggleOppositionInstruction,
    liveSession,
    setActiveTab,
    startNextSeason,
  } = useGameStore();

  const [inboxFilter, setInboxFilter] = useState<'all' | NewsItem['category']>('all');
  const [hideGuide, setHideGuide] = useState(false);
  const [showPressPanel, setShowPressPanel] = useState(false);

  const userClub = userClubId ? clubsById[userClubId] : null;
  const seasonOver = currentWeek > maxWeeks;
  const windowState = getTransferWindowState(currentWeek);

  const data = useMemo(() => {
    if (!userClubId || !activeLeagueId) return null;
    const lgClubs = Object.values(clubsById).filter((c) => c.leagueId === activeLeagueId);
    const standings = computeStandings(lgClubs, fixtures, pointsDeductions);
    const rankIdx = standings.findIndex((r) => r.clubId === userClubId);
    const standingRow = rankIdx >= 0 ? standings[rankIdx] : null;

    const squad = Object.values(playersById).filter((p) => p.clubId === userClubId);
    const injured = squad.filter((p) => (p.injuredWeeks ?? 0) > 0);
    const suspended = squad.filter((p) => (p.suspendedMatches ?? 0) > 0);
    const expiring = squad.filter((p) => !p.loanInfo && p.contractUntilYear <= seasonYear + 1);
    const topScorer = [...squad].sort((a, b) => (b.goals ?? 0) - (a.goals ?? 0) || b.ca - a.ca)[0];
    const topAssister = [...squad].sort((a, b) => (b.assists ?? 0) - (a.assists ?? 0) || b.ca - a.ca)[0];

    const avgFam = Math.round(
      (tacticalFamiliarity.positionRoleDuty +
        tacticalFamiliarity.mentality +
        tacticalFamiliarity.passingStyle +
        tacticalFamiliarity.creativeFreedom +
        tacticalFamiliarity.closingDown +
        tacticalFamiliarity.marking +
        tacticalFamiliarity.width +
        tacticalFamiliarity.tempo) /
        8
    );

    type UpMatch = {
      week: number;
      comp: string;
      kind: 'league' | 'ucl' | 'uel' | 'cup';
      homeClubId: string;
      awayClubId: string;
      oppId: string;
      isHome: boolean;
    };
    const upcoming: UpMatch[] = [];
    for (const f of fixtures) {
      if (!f.played && (f.homeClubId === userClubId || f.awayClubId === userClubId)) {
        upcoming.push({
          week: f.week,
          comp: `Vòng ${f.week} Giải VĐQG`,
          kind: 'league',
          homeClubId: f.homeClubId,
          awayClubId: f.awayClubId,
          oppId: f.homeClubId === userClubId ? f.awayClubId : f.homeClubId,
          isHome: f.homeClubId === userClubId,
        });
      }
    }
    for (const m of ucl?.matches ?? []) {
      if (!m.played && (m.homeClubId === userClubId || m.awayClubId === userClubId)) {
        upcoming.push({
          week: m.week,
          comp: m.phase === 'league' ? `UEFA Champions League • Vòng phân hạng (Lượt ${m.matchday})` : `UEFA Champions League • ${m.roundName}`,
          kind: 'ucl',
          homeClubId: m.homeClubId,
          awayClubId: m.awayClubId,
          oppId: m.homeClubId === userClubId ? m.awayClubId : m.homeClubId,
          isHome: m.homeClubId === userClubId,
        });
      }
    }
    for (const m of uel?.matches ?? []) {
      if (!m.played && (m.homeClubId === userClubId || m.awayClubId === userClubId)) {
        upcoming.push({
          week: m.week,
          comp: m.phase === 'league' ? `UEFA Europa League • Vòng phân hạng (Lượt ${m.matchday})` : `UEFA Europa League • ${m.roundName}`,
          kind: 'uel',
          homeClubId: m.homeClubId,
          awayClubId: m.awayClubId,
          oppId: m.homeClubId === userClubId ? m.awayClubId : m.homeClubId,
          isHome: m.homeClubId === userClubId,
        });
      }
    }
    for (const m of domesticCup?.matches ?? []) {
      if (!m.played && (m.homeClubId === userClubId || m.awayClubId === userClubId)) {
        upcoming.push({
          week: m.week,
          comp: `${domesticCup?.name ?? 'Cúp Quốc gia'} • ${m.roundName}`,
          kind: 'cup',
          homeClubId: m.homeClubId,
          awayClubId: m.awayClubId,
          oppId: m.homeClubId === userClubId ? m.awayClubId : m.homeClubId,
          isHome: m.homeClubId === userClubId,
        });
      }
    }
    upcoming.sort((a, b) => a.week - b.week || (a.kind === 'league' ? -1 : 1));

    const nextMatch = upcoming[0] ?? null;
    const nextDerby = nextMatch
      ? getDerbyInfo(
          clubsById[nextMatch.homeClubId],
          clubsById[nextMatch.awayClubId],
          nextMatch.kind === 'league' ? standings : undefined,
          currentWeek
        )
      : null;

    return {
      rank: rankIdx >= 0 ? rankIdx + 1 : 0,
      totalClubs: standings.length,
      standingRow,
      injured,
      suspended,
      expiring,
      topScorer,
      topAssister,
      avgFam,
      nextMatch,
      nextDerby,
      upcoming: upcoming.slice(0, 5),
      pendingBids: incomingBids.filter((b) => b.status === 'pending').length,
    };
  }, [
    userClubId,
    activeLeagueId,
    clubsById,
    playersById,
    fixtures,
    ucl,
    uel,
    domesticCup,
    pointsDeductions,
    seasonYear,
    incomingBids,
    tacticalFamiliarity,
  ]);

  if (!userClub || !data) return null;

  const nextHome = data.nextMatch ? clubsById[data.nextMatch.homeClubId] : null;
  const nextAway = data.nextMatch ? clubsById[data.nextMatch.awayClubId] : null;
  const nextOpp = data.nextMatch ? clubsById[data.nextMatch.oppId] : null;
  const oppDangerStars = useMemo(() => {
    if (!nextOpp) return [];
    return Object.values(playersById)
      .filter((p) => p.clubId === nextOpp.id && (p.injuredWeeks ?? 0) === 0 && (p.suspendedMatches ?? 0) === 0)
      .sort((a, b) => b.ca - a.ca)
      .slice(0, 3);
  }, [nextOpp, playersById]);
  const oppPredictedFormation = nextOpp ? tacticsByClub[nextOpp.id]?.formationId ?? '4-3-3 DM Wide' : '4-3-3 DM Wide';
  const nextFixtureKey = data.nextMatch
    ? `w${currentWeek}_${data.nextMatch.homeClubId}_${data.nextMatch.awayClubId}`
    : '';
  const pressDoneThisWeek =
    Boolean(pressConferenceBonus && pressConferenceBonus.week === currentWeek);
  const pressPrompt =
    data.nextMatch && nextOpp
      ? buildPressConferencePrompt(
          userClub,
          nextOpp,
          data.nextDerby,
          data.nextMatch.isHome,
          data.nextMatch.comp
        )
      : null;
  const filteredNews = inboxFilter === 'all' ? news : news.filter((n) => n.category === inboxFilter);

  return (
    <div className="space-y-5 fm-fade-in">
      {/* Friendly Quick-Start Guide for Week 1 */}
      {currentWeek === 1 && !hideGuide && (
        <div className="fm-surface rounded-2xl p-4 border-emerald-500/35 bg-gradient-to-r from-emerald-950/40 via-slate-900/90 to-sky-950/30 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              Hướng dẫn nhanh
            </span>
            <span className="text-slate-200">
              <strong className="text-emerald-400">1.</strong> Kéo thả đội hình ở <strong>Sa bàn Chiến thuật</strong> →{' '}
              <strong className="text-sky-400">2.</strong> Cử Scout &amp; rèn kỹ năng trẻ →{' '}
              <strong className="text-amber-400">3.</strong> Bấm <strong>Đá trận</strong> chỉ đạo trực tiếp 2D!
            </span>
          </div>
          <button
            onClick={() => setHideGuide(true)}
            className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Đóng hướng dẫn"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Hero Next Matchday Card */}
      {data.nextMatch && nextHome && nextAway && !seasonOver ? (
        <div
          className="fm-surface rounded-2xl p-5 relative overflow-hidden"
          style={{
            backgroundImage: `radial-gradient(circle at 18% 50%, ${nextHome.primaryColor ?? '#0284c7'}26, transparent 48%), radial-gradient(circle at 82% 50%, ${nextAway.primaryColor ?? '#e11d48'}26, transparent 48%)`,
          }}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-3 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`px-2.5 py-0.5 rounded-full font-bold border ${
                    data.nextMatch.kind === 'ucl'
                      ? 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200'
                      : data.nextMatch.kind === 'uel'
                      ? 'bg-orange-500/20 border-orange-400/50 text-orange-200'
                      : data.nextMatch.kind === 'cup'
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                  }`}
                >
                  TRẬN TIẾP THEO • {data.nextMatch.comp}
                </span>
                <span className="text-slate-400">
                  Sân {nextHome.stadiumName} ({nextHome.stadiumSeats.toLocaleString()} chỗ)
                </span>
                {data.nextDerby && (
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/60 text-rose-200 font-black tracking-wide animate-pulse">
                    🔥 {data.nextDerby.name}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                <div className="flex items-center gap-3">
                  <ClubBadge club={nextHome} size="lg" />
                  <div>
                    <div className="text-lg font-black text-white">
                      {nextHome.name} {nextHome.id === userClubId ? '★' : ''}
                    </div>
                    <div className="text-xs text-sky-300 font-semibold">Sân nhà • OVR {nextHome.avgOvrTop11}</div>
                  </div>
                </div>

                <div className="px-3.5 py-1.5 rounded-xl bg-slate-950/85 border border-slate-700/80 text-xs font-black text-slate-300 tracking-widest">
                  VS
                </div>

                <div className="flex items-center gap-3">
                  <ClubBadge club={nextAway} size="lg" />
                  <div>
                    <div className="text-lg font-black text-white">
                      {nextAway.name} {nextAway.id === userClubId ? '★' : ''}
                    </div>
                    <div className="text-xs text-rose-300 font-semibold">Sân khách • OVR {nextAway.avgOvrTop11}</div>
                  </div>
                </div>
              </div>

              {/* Pre-Match Opponent Tactical Scout & Opposition Instructions */}
              {nextOpp && oppDangerStars.length > 0 && !liveSession && (
                <div className="pt-3 mt-1 border-t border-white/10 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                    <span className="font-bold text-amber-300">Báo cáo Đối thủ ({nextOpp.name}):</span>
                    <span className="px-2 py-0.5 rounded bg-slate-950/80 border border-slate-700 text-slate-200 font-semibold">
                      Sơ đồ dự kiến: {oppPredictedFormation}
                    </span>
                    <span className="text-slate-400">
                      Ngòi nổ:{' '}
                      {oppDangerStars.map((s) => `${s.name} (${s.position} ${s.ca})`).join(' • ')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                      Chỉ đạo kèm người:
                    </span>
                    {(
                      [
                        ['tightMarkStar', `Kèm chặt ${oppDangerStars[0]?.name.split(' ').slice(-1)[0] ?? 'Ngôi sao'}`],
                        ['triggerPressMidfield', 'Pressing tuyến giữa'],
                        ['showOntoWeakerFoot', 'Ép chân không thuận'],
                      ] as const
                    ).map(([key, label]) => {
                      const active = oppositionInstructions[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            playUiClick();
                            toggleOppositionInstruction(key);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition ${
                            active
                              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                              : 'bg-slate-950/75 border-slate-700/80 text-slate-400 hover:text-white'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap sm:flex-col gap-2.5 shrink-0">
              <button
                onClick={liveSession ? () => setActiveTab('matchday') : () => setActiveTab('prematch')}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-950/60 transition"
              >
                <Play className="w-4 h-4 fill-current" />
                {liveSession ? `Quay lại trận đang đá (${liveSession.minute}')` : 'Vào Sảnh Họp báo & Chuẩn bị Trận'}
              </button>
              <button
                onClick={() => setActiveTab('tactics')}
                className="px-4 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                Chỉnh chiến thuật trước trận
              </button>
              {!liveSession && pressPrompt && (
                <button
                  onClick={() => {
                    playUiClick();
                    setShowPressPanel((v) => !v);
                  }}
                  className={`px-4 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition ${
                    pressDoneThisWeek
                      ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200'
                      : 'bg-indigo-500/20 hover:bg-indigo-500/30 border-indigo-400/50 text-indigo-200'
                  }`}
                >
                  {pressDoneThisWeek ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      Đã họp báo: {pressConferenceBonus?.headline}
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5 text-indigo-300" />
                      Họp báo trước trận {data.nextDerby ? '(Đại chiến!)' : ''}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Expandable Pre-Match Press Conference Panel */}
          {showPressPanel && pressPrompt && !liveSession && (
            <div className="mt-4 pt-4 border-t border-white/10 space-y-3 fm-fade-in">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-black text-indigo-300 flex items-center gap-1.5 uppercase tracking-wider">
                    <Mic className="w-3.5 h-3.5" />
                    Phòng họp báo Truyền thông — Trước trận gặp {nextOpp?.name}
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{pressPrompt.question}</p>
                </div>
                <button
                  onClick={() => setShowPressPanel(false)}
                  className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                {pressPrompt.options.map((opt) => {
                  const chosen = pressDoneThisWeek && pressConferenceBonus?.stance === opt.id;
                  return (
                    <button
                      key={opt.id}
                      disabled={pressDoneThisWeek}
                      onClick={() => {
                        playSuccessChime();
                        submitPressConference(opt, nextFixtureKey);
                      }}
                      className={`text-left rounded-xl p-3 border transition cursor-pointer disabled:cursor-default ${
                        chosen
                          ? 'bg-emerald-500/20 border-emerald-400 text-white'
                          : pressDoneThisWeek
                          ? 'bg-slate-950/40 border-slate-800 opacity-50'
                          : 'bg-slate-950/75 hover:bg-slate-900 border-slate-700/80 hover:border-indigo-400/60'
                      }`}
                    >
                      <div className="font-bold text-white flex items-center justify-between">
                        <span>{opt.label}</span>
                        {chosen && <span className="text-[10px] text-emerald-300">ĐÃ PHÁT BIỂU</span>}
                      </div>
                      <p className="text-[11px] text-slate-300 italic mt-1">{opt.quote}</p>
                      <div className="text-[10px] text-indigo-300 mt-1.5 font-semibold">
                        {opt.effectSummary}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : seasonOver ? (
        <div className="fm-surface rounded-2xl p-5 border-amber-500/40 bg-amber-950/20 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-black text-amber-300">Mùa giải {seasonYear}/{String(seasonYear + 1).slice(-2)} đã kết thúc!</h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Bấm tổng kết mùa để nhận tiền thưởng, vinh danh Quả Bóng Vàng, đón lứa Newgen 17 tuổi và bước sang mùa giải mới.
            </p>
          </div>
          <button
            onClick={startNextSeason}
            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer shadow-lg"
          >
            Tổng kết mùa &amp; Sang mùa {seasonYear + 1} →
          </button>
        </div>
      ) : null}

      {/* 4 Interactive Manager KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 text-xs">
        <button
          onClick={() => setActiveTab('league')}
          className="text-left fm-surface fm-card-interactive hover:border-emerald-500/50 rounded-2xl p-4 space-y-2 cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="flex items-center gap-1.5 font-semibold">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              Bảng xếp hạng
            </span>
            <ArrowRight className="w-3.5 h-3.5 opacity-60" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-400">#{data.rank}</span>
            <span className="text-slate-400">/ {data.totalClubs} đội</span>
            <span className="ml-auto font-bold text-slate-200">{data.standingRow?.points ?? 0} điểm</span>
          </div>
          <div className="flex items-center gap-1 pt-0.5">
            {(data.standingRow?.form ?? []).length > 0 ? (
              data.standingRow!.form.map((f, i) => (
                <span
                  key={i}
                  className={`w-5 h-5 rounded-md text-[10px] font-black flex items-center justify-center ${
                    f === 'W'
                      ? 'bg-emerald-500/25 text-emerald-300'
                      : f === 'D'
                      ? 'bg-amber-500/25 text-amber-300'
                      : 'bg-rose-500/25 text-rose-300'
                  }`}
                >
                  {f}
                </span>
              ))
            ) : (
              <span className="text-[11px] text-slate-500">Chưa có phong độ 5 trận</span>
            )}
          </div>
        </button>

        <button
          onClick={() => setActiveTab('training')}
          className="text-left fm-surface fm-card-interactive hover:border-sky-500/50 rounded-2xl p-4 space-y-2.5 cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="flex items-center gap-1.5 font-semibold">
              <Flame className="w-3.5 h-3.5 text-sky-400" />
              Độ nhuần nhuyễn &amp; Niềm tin
            </span>
            <ArrowRight className="w-3.5 h-3.5 opacity-60" />
          </div>
          <div className="space-y-1.5">
            <div>
              <div className="flex justify-between text-[11px] mb-0.5">
                <span className="text-slate-300">Thuộc bài chiến thuật</span>
                <span className="font-bold text-emerald-400">{data.avgFam}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-emerald-500" style={{ width: `${data.avgFam}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[11px] mb-0.5">
                <span className="text-slate-300">Ủng hộ từ Phòng thay đồ</span>
                <span className="font-bold text-sky-400">{managerSupport}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-sky-500" style={{ width: `${managerSupport}%` }} />
              </div>
            </div>
          </div>
        </button>

        <button
          onClick={() => setActiveTab('squad')}
          className="text-left fm-surface fm-card-interactive hover:border-amber-500/50 rounded-2xl p-4 space-y-2 cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="flex items-center gap-1.5 font-semibold">
              <Users className="w-3.5 h-3.5 text-emerald-400" />
              Đội hình &amp; Nhân sự
            </span>
            <ArrowRight className="w-3.5 h-3.5 opacity-60" />
          </div>
          {data.topScorer && (
            <div className="flex items-center gap-2">
              <PlayerAvatar player={data.topScorer} size="xs" />
              <span className="font-bold text-slate-100 truncate">
                {data.topScorer.name.split(' ').slice(-1)[0]} ({data.topScorer.goals ?? 0}B / {data.topScorer.assists ?? 0}KT)
              </span>
            </div>
          )}
          <div className="flex flex-wrap gap-2 text-[11px] pt-0.5">
            <span className="text-amber-400">
              <AlertTriangle className="w-3 h-3 inline mr-0.5" />
              CT: <strong>{data.injured.length}</strong>
            </span>
            <span className="text-rose-400">
              Treo giò: <strong>{data.suspended.length}</strong>
            </span>
            <span className="text-sky-300">
              HĐ sắp hết: <strong>{data.expiring.length}</strong>
            </span>
          </div>
        </button>

        <button
          onClick={() => setActiveTab('transfers')}
          className="text-left fm-surface fm-card-interactive hover:border-indigo-500/50 rounded-2xl p-4 space-y-2 cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="flex items-center gap-1.5 font-semibold">
              <Wallet className="w-3.5 h-3.5 text-amber-400" />
              Chuyển nhượng &amp; Quỹ
            </span>
            <ArrowRight className="w-3.5 h-3.5 opacity-60" />
          </div>
          <div className="text-xl font-black text-emerald-400">
            {formatMoney(userClub.transferBudgetEur)}
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span
              className={`font-semibold ${
                windowState === 'closed' ? 'text-slate-400' : 'text-emerald-300'
              }`}
            >
              {windowState === 'summer'
                ? 'Kỳ Hè đang mở'
                : windowState === 'winter'
                ? 'Kỳ Đông đang mở'
                : 'Thị trường đóng'}
            </span>
            {data.pendingBids > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-black text-[10px]">
                {data.pendingBids} lời hỏi mua!
              </span>
            )}
          </div>
        </button>
      </div>

      {/* Bottom 2 Columns: Upcoming Calendar + Rich Categorized Inbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 fm-surface rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2 text-sky-400">
              <Calendar className="w-4 h-4" />
              Lịch thi đấu 5 trận tới
            </h2>
            <span className="text-[11px] text-slate-500">VĐQG • C1 • C2 • Cúp QG</span>
          </div>

          <div className="space-y-2 text-xs">
            {data.upcoming.map((u, idx) => {
              const opp = clubsById[u.oppId];
              return (
                <div
                  key={idx}
                  className={`rounded-xl border p-3 flex items-center justify-between gap-2.5 ${
                    u.kind === 'ucl'
                      ? 'bg-indigo-950/35 border-indigo-500/35'
                      : u.kind === 'uel'
                      ? 'bg-orange-950/30 border-orange-500/35'
                      : u.kind === 'cup'
                      ? 'bg-amber-950/30 border-amber-500/35'
                      : 'bg-slate-950/75 border-slate-800/90'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ClubBadge club={opp} size="sm" />
                    <div className="min-w-0">
                      <div className="font-bold text-slate-100 truncate">
                        {u.isHome ? 'Sân nhà vs' : 'Sân khách @'} {opp?.name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">{u.comp}</div>
                    </div>
                  </div>
                  <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700/70 text-slate-300 text-[10px] font-bold shrink-0">
                    Tuần {u.week}
                  </span>
                </div>
              );
            })}
            {data.upcoming.length === 0 && (
              <p className="text-slate-500 text-center py-6">Đã hoàn thành toàn bộ lịch thi đấu mùa này!</p>
            )}
          </div>
        </div>

        {/* Categorized Manager Inbox */}
        <div className="lg:col-span-7 fm-surface rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold flex items-center gap-2 text-slate-100">
              <Inbox className="w-4 h-4 text-emerald-400" />
              Hộp thư Ban huấn luyện ({filteredNews.length})
            </h2>
            <div className="flex flex-wrap gap-1 text-[11px]">
              {(
                [
                  ['all', 'Tất cả'],
                  ['match', 'Trận đấu'],
                  ['finance', 'Chuyển nhượng'],
                  ['tactics', 'Tập luyện'],
                  ['discipline', 'Y tế & Thẻ'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setInboxFilter(key)}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition ${
                    inboxFilter === key
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {filteredNews.map((n) => {
              const st = NEWS_STYLE[n.category] ?? NEWS_STYLE.match;
              return (
                <div
                  key={n.id}
                  className={`bg-slate-950/80 border border-slate-800/90 border-l-4 ${st.border} rounded-xl p-3 text-xs space-y-1`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${st.badge}`}>
                        {st.label}
                      </span>
                      <span className="font-bold text-slate-100">{n.title}</span>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-900 text-slate-400 shrink-0">
                      Tuần {n.week}
                    </span>
                  </div>
                  <p className="text-slate-400 leading-relaxed">{n.body}</p>
                </div>
              );
            })}
            {filteredNews.length === 0 && (
              <p className="text-slate-500 text-xs text-center py-8">Chưa có tin nhắn nào trong mục này.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
