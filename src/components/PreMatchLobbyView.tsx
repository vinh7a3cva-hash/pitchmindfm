import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  Flame,
  Mic,
  Play,
  Shield,
  Sliders,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { autoPickTactics, FORMATIONS, TACTICAL_PRESETS } from '../engine/formations';
import { buildPressConferencePrompt, getDerbyInfo } from '../engine/rivalryEngine';
import { playSuccessChime, playUiClick } from '../engine/soundEngine';
import { ClubBadge, PlayerAvatar } from './MediaBadges';
import { PlayerProfileModal } from './PlayerProfileModal';
import type { Player, TacticalStyleId } from '../types/game';

const STYLE_COUNTERS: Record<TacticalStyleId, { beats: TacticalStyleId[]; weakTo: TacticalStyleId[]; tip: string }> = {
  gegenpress: {
    beats: ['tiki_taka', 'control_possession'],
    weakTo: ['direct_counter', 'route_one'],
    tip: 'Đối thủ pressing tầm cao rát. Phất bóng dài vượt tuyến (Direct Counter / Route One) hoặc phản công nhanh sau lưng hàng thủ dâng cao sẽ rất hiệu quả.',
  },
  tiki_taka: {
    beats: ['direct_counter', 'park_the_bus'],
    weakTo: ['gegenpress', 'fluid_counter'],
    tip: 'Đối thủ cầm bóng và ban bật ngắn. Áp sát tầm cao (Gegenpress) hoặc cắt tuyến giữa sẽ bóp nghẹt nguồn cung bóng.',
  },
  vertical_tiki_taka: {
    beats: ['wing_play', 'park_the_bus'],
    weakTo: ['gegenpress', 'catenaccio'],
    tip: 'Đối thủ chọc khe thẳng trung lộ tốc độ cao. Cần tiền vệ trụ (CDM) khóa chặt Zone 14 và bọc lót nách trung vệ.',
  },
  control_possession: {
    beats: ['wing_play', 'route_one'],
    weakTo: ['gegenpress', 'fluid_counter'],
    tip: 'Đối thủ giữ bóng chắc và bóp nghẹt nhịp trận. Hãy tận dụng chuyển trạng thái nhanh ngay khi cướp bóng.',
  },
  fluid_counter: {
    beats: ['tiki_taka', 'control_possession'],
    weakTo: ['wing_play', 'park_the_bus'],
    tip: 'Đối thủ chờ phản công sắc bén. Giữ Rest Defence tối thiểu 3–4 người và tránh dâng cả 2 hậu vệ biên cùng lúc.',
  },
  direct_counter: {
    beats: ['gegenpress', 'vertical_tiki_taka'],
    weakTo: ['tiki_taka', 'control_possession'],
    tip: 'Đối thủ phòng ngự thấp rồi phất dài. Kiểm soát bóng kiên nhẫn và kéo giãn 2 biên sẽ mở khoảng trống.',
  },
  wing_play: {
    beats: ['catenaccio', 'fluid_counter'],
    weakTo: ['control_possession', 'vertical_tiki_taka'],
    tip: 'Đối thủ tập trung chồng biên và tạt bóng. Cần khóa 2 hành lang cánh và bố trí trung vệ không chiến tốt.',
  },
  route_one: {
    beats: ['gegenpress'],
    weakTo: ['control_possession', 'tiki_taka'],
    tip: 'Đối thủ đá bóng dài tranh chấp bóng hai. Kiểm soát tuyến giữa và thắng không chiến ở trục dọc là chìa khóa.',
  },
  catenaccio: {
    beats: ['vertical_tiki_taka'],
    weakTo: ['wing_play', 'tiki_taka'],
    tip: 'Đối thủ đổ bê tông chặt khu trung lộ. Kéo giãn chiều rộng sân (Wide) và đánh biên tạt cánh để phá vỡ khối phòng ngự.',
  },
  park_the_bus: {
    beats: ['fluid_counter'],
    weakTo: ['tiki_taka', 'wing_play'],
    tip: 'Đối thủ tử thủ sâu trước vòng cấm. Phối hợp kiên nhẫn (Work Ball Into Box), sút xa và khai thác tình huống cố định.',
  },
};

export function PreMatchLobbyView() {
  const {
    userClubId,
    clubsById,
    playersById,
    fixtures,
    ucl,
    uel,
    domesticCup,
    tacticsByClub,
    tacticalFamiliarity,
    currentWeek,
    maxWeeks,
    pressConferenceBonus,
    submitPressConference,
    oppositionInstructions,
    toggleOppositionInstruction,
    scoutedPlayerIds,
    liveSession,
    setActiveTab,
    playCurrentWeek,
  } = useGameStore();

  const [inspectPlayer, setInspectPlayer] = useState<Player | null>(null);

  const userClub = userClubId ? clubsById[userClubId] : null;
  const seasonOver = currentWeek > maxWeeks;

  const matchData = useMemo(() => {
    if (!userClubId || seasonOver) return null;

    // Resolve the exact match that playCurrentWeek() will kick off next
    const lgFx = fixtures.find(
      (f) =>
        f.week === currentWeek &&
        !f.played &&
        (f.homeClubId === userClubId || f.awayClubId === userClubId)
    );
    const uclFx = !lgFx
      ? ucl?.matches.find(
          (m) =>
            m.week === currentWeek &&
            !m.played &&
            (m.homeClubId === userClubId || m.awayClubId === userClubId)
        )
      : undefined;
    const uelFx =
      !lgFx && !uclFx
        ? uel?.matches.find(
            (m) =>
              m.week === currentWeek &&
              !m.played &&
              (m.homeClubId === userClubId || m.awayClubId === userClubId)
          )
        : undefined;
    const cupFx =
      !lgFx && !uclFx && !uelFx
        ? domesticCup?.matches.find(
            (m) =>
              m.week === currentWeek &&
              !m.played &&
              (m.homeClubId === userClubId || m.awayClubId === userClubId)
          )
        : undefined;

    let compLabel = '';
    let homeId = '';
    let awayId = '';
    let kind: 'league' | 'ucl' | 'uel' | 'cup' = 'league';

    if (lgFx) {
      compLabel = `Vòng ${lgFx.week} • Giải VĐQG`;
      homeId = lgFx.homeClubId;
      awayId = lgFx.awayClubId;
      kind = 'league';
    } else if (uclFx) {
      compLabel =
        uclFx.phase === 'league'
          ? `UEFA Champions League • Vòng phân hạng (Lượt ${uclFx.matchday})`
          : `UEFA Champions League • ${uclFx.roundName}`;
      homeId = uclFx.homeClubId;
      awayId = uclFx.awayClubId;
      kind = 'ucl';
    } else if (uelFx) {
      compLabel =
        uelFx.phase === 'league'
          ? `UEFA Europa League • Vòng phân hạng (Lượt ${uelFx.matchday})`
          : `UEFA Europa League • ${uelFx.roundName}`;
      homeId = uelFx.homeClubId;
      awayId = uelFx.awayClubId;
      kind = 'uel';
    } else if (cupFx) {
      compLabel = `${domesticCup?.name ?? 'Cúp Quốc gia'} • ${cupFx.roundName}`;
      homeId = cupFx.homeClubId;
      awayId = cupFx.awayClubId;
      kind = 'cup';
    } else {
      return null;
    }

    const isHome = homeId === userClubId;
    const oppId = isHome ? awayId : homeId;
    const oppClub = clubsById[oppId];
    if (!oppClub || !userClub) return null;

    // User & Opponent tactics (generate opponent's predicted XI if not yet cached)
    const userTactics = tacticsByClub[userClubId];
    const oppSquad = Object.values(playersById).filter((p) => p.clubId === oppId);
    const oppTactics =
      tacticsByClub[oppId] ?? autoPickTactics(oppSquad, '4-3-3-dm', 'control_possession');

    const avgOvrFromXI = (slots: typeof oppTactics.startingXI) => {
      if (!slots.length) return 75;
      const sum = slots.reduce((acc, s) => acc + (playersById[s.playerId]?.ca ?? 72), 0);
      return Number((sum / slots.length).toFixed(1));
    };

    const userXiOvr = userTactics ? avgOvrFromXI(userTactics.startingXI) : userClub.avgOvrTop11;
    const oppXiOvr = avgOvrFromXI(oppTactics.startingXI);

    // Tactical Familiarity average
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

    // Style Matchup evaluation
    const uStyle = userTactics?.styleId ?? 'gegenpress';
    const oStyle = oppTactics.styleId;
    const oppCounterInfo = STYLE_COUNTERS[oStyle];
    const userHasStyleEdge = oppCounterInfo?.weakTo.includes(uStyle) ?? false;
    const oppHasStyleEdge = oppCounterInfo?.beats.includes(uStyle) ?? false;

    // Win / Draw / Loss % probability model
    const homeEdge = isHome ? 2.1 : -2.1;
    const famEdge = (avgFam - 70) * 0.08;
    const styleEdge = userHasStyleEdge ? 1.8 : oppHasStyleEdge ? -1.8 : 0;
    const pressEdge =
      pressConferenceBonus && pressConferenceBonus.week === currentWeek
        ? (pressConferenceBonus.userBonusDelta - pressConferenceBonus.oppBonusDelta) * 28
        : 0;
    const diff = userXiOvr - oppXiOvr + homeEdge + famEdge + styleEdge + pressEdge;

    // Logistic curve for realistic football probabilities
    const rawWin = 1 / (1 + Math.exp(-diff * 0.19));
    const drawProb = Math.max(14, Math.min(30, Math.round(28 - Math.abs(diff) * 1.1)));
    const rem = 100 - drawProb;
    const winProb = Math.max(6, Math.min(rem - 6, Math.round(rawWin * rem)));
    const loseProb = Math.max(6, 100 - winProb - drawProb);

    const oppStarters = oppTactics.startingXI
      .map((slot) => ({
        slot,
        player: playersById[slot.playerId],
      }))
      .filter((x): x is { slot: (typeof oppTactics.startingXI)[number]; player: Player } => Boolean(x.player));

    const oppStar = [...oppStarters].sort((a, b) => b.player.ca - a.player.ca)[0]?.player;
    const derby = getDerbyInfo(userClub, oppClub);

    const userInjuredStarters = (userTactics?.startingXI ?? []).filter((s) => {
      const p = playersById[s.playerId];
      return (p?.injuredWeeks ?? 0) > 0 || (p?.suspendedMatches ?? 0) > 0;
    }).length;

    const predictions: { title: string; detail: string; tone: 'emerald' | 'amber' | 'sky' | 'rose' }[] = [
      {
        title: userHasStyleEdge
          ? `Khắc chế chiến thuật (+Lợi thế ${TACTICAL_PRESETS[uStyle].name})`
          : oppHasStyleEdge
          ? `Cảnh báo khắc chế (${TACTICAL_PRESETS[oStyle].name} kỵ rơ ${TACTICAL_PRESETS[uStyle].name})`
          : `Thế trận cân bằng (${TACTICAL_PRESETS[uStyle].name} vs ${TACTICAL_PRESETS[oStyle].name})`,
        detail: oppCounterInfo.tip,
        tone: userHasStyleEdge ? 'emerald' : oppHasStyleEdge ? 'rose' : 'sky',
      },
      {
        title: `Chênh lệch đội hình xuất phát: ${userXiOvr} vs ${oppXiOvr} OVR`,
        detail:
          userXiOvr >= oppXiOvr + 2.5
            ? `${userClub.name} vượt trội chất lượng nhân sự. Chủ động áp đặt lối chơi và dâng cao đội hình tìm bàn sớm.`
            : oppXiOvr >= userXiOvr + 2.5
            ? `${oppClub.name} sở hữu đội hình mạnh hơn. Giữ cự ly khối phòng ngự chặt chẽ và rình rập phản công.`
            : `Hai đội ngang tài ngang sức (${isHome ? 'bạn có lợi thế sân nhà' : 'đối thủ có lợi thế sân nhà'}). Quyết định nằm ở chỉ dẫn kèm người và thay người hiệp 2.`,
        tone: userXiOvr >= oppXiOvr ? 'emerald' : 'amber',
      },
    ];

    if (oppStar) {
      predictions.push({
        title: `Ngòi nổ nguy hiểm nhất: ${oppStar.name} (${oppStar.position})`,
        detail: `Cầu thủ có chỉ số cao nhất bên phía ${oppClub.name}. Bật "Kèm chặt ngôi sao" hoặc "Ép chân không thuận" ở cột phải để hạn chế tầm ảnh hưởng.`,
        tone: 'amber',
      });
    }

    if (userInjuredStarters > 0) {
      predictions.push({
        title: `Cảnh báo đội hình: ${userInjuredStarters} cầu thủ đá chính đang chấn thương/treo giò!`,
        detail: `Hãy bấm "Chỉnh Đội Hình (Sa bàn)" bên dưới để thay thế trước khi thổi còi khai cuộc.`,
        tone: 'rose',
      });
    }

    // Warn user if on a 3+ league win streak (AI tactical adaptation & complacency!)
    const recentUserLg = fixtures
      .filter((f) => f.played && (f.homeClubId === userClubId || f.awayClubId === userClubId))
      .sort((a, b) => b.week - a.week);
    let winStreak = 0;
    for (const fx of recentUserLg) {
      const gf = fx.homeClubId === userClubId ? (fx.homeGoals ?? 0) : (fx.awayGoals ?? 0);
      const ga = fx.homeClubId === userClubId ? (fx.awayGoals ?? 0) : (fx.homeGoals ?? 0);
      if (gf > ga) winStreak += 1;
      else break;
    }
    if (winStreak >= 3) {
      predictions.push({
        title: `Cảnh báo bắt bài & chủ quan (Chuỗi ${winStreak} trận thắng liên tiếp)`,
        detail: `${oppClub.name} đã phân tích kỹ sơ đồ của bạn và sẽ chơi cực rát để cắt mạch thắng. Hãy ưu tiên cầu thủ có Phong độ ↑/↑↑ và cân nhắc điều chỉnh chiến thuật trong trận!`,
        tone: 'amber',
      });
    }

    const getRecentForm = (cid: string): ('W' | 'D' | 'L')[] => {
      const played = fixtures
        .filter((f) => f.played && (f.homeClubId === cid || f.awayClubId === cid))
        .sort((a, b) => b.week - a.week)
        .slice(0, 5)
        .reverse();
      return played.map((f) => {
        const gf = f.homeClubId === cid ? (f.homeGoals ?? 0) : (f.awayGoals ?? 0);
        const ga = f.homeClubId === cid ? (f.awayGoals ?? 0) : (f.homeGoals ?? 0);
        return gf > ga ? 'W' : gf < ga ? 'L' : 'D';
      });
    };

    const homeForm = getRecentForm(homeId);
    const awayForm = getRecentForm(awayId);

    return {
      compLabel,
      kind,
      isHome,
      homeClub: clubsById[homeId],
      awayClub: clubsById[awayId],
      homeForm,
      awayForm,
      oppClub,
      userTactics,
      oppTactics,
      oppStarters,
      oppStar,
      userXiOvr,
      oppXiOvr,
      winProb,
      drawProb,
      loseProb,
      derby,
      predictions,
      fixtureKey: `w${currentWeek}_${oppId}`,
    };
  }, [
    userClubId,
    userClub,
    seasonOver,
    fixtures,
    ucl,
    uel,
    domesticCup,
    currentWeek,
    clubsById,
    playersById,
    tacticsByClub,
    tacticalFamiliarity,
    pressConferenceBonus,
  ]);

  if (liveSession && !liveSession.finished) {
    return (
      <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-8 text-center space-y-4">
        <div className="text-emerald-400 font-black text-lg">Trận đấu đang diễn ra trực tiếp!</div>
        <button
          onClick={() => setActiveTab('matchday')}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer"
        >
          Quay lại Sân đấu 2D ngay
        </button>
      </div>
    );
  }

  if (!userClub || !matchData) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
        <p className="text-slate-300 font-semibold">Không có trận đấu nào cần chuẩn bị ở tuần hiện tại.</p>
        <button
          onClick={() => setActiveTab('overview')}
          className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
        >
          Về Trang chủ
        </button>
      </div>
    );
  }

  const pressDone =
    pressConferenceBonus &&
    pressConferenceBonus.week === currentWeek &&
    pressConferenceBonus.fixtureKey === matchData.fixtureKey;
  const pressPrompt = buildPressConferencePrompt(
    userClub,
    matchData.oppClub,
    matchData.derby,
    matchData.isHome,
    matchData.compLabel
  );
  const oppFormName =
    FORMATIONS.find((f) => f.id === matchData.oppTactics.formationId)?.name ??
    matchData.oppTactics.formationId;
  const oppStyleName =
    TACTICAL_PRESETS[matchData.oppTactics.styleId]?.name ?? matchData.oppTactics.styleId;

  return (
    <div className="space-y-5">
      {/* Step Breadcrumb Bar */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-semibold">
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
            1. Sảnh Họp báo &amp; Phân tích
          </span>
          <ArrowRight className="w-3.5 h-3.5 text-slate-600" />
          <button
            onClick={() => {
              playUiClick();
              setActiveTab('tactics');
            }}
            className="px-2 py-0.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            2. Chỉnh Đội hình (Sa bàn)
          </button>
          <ArrowRight className="w-3.5 h-3.5 text-slate-600" />
          <span className="px-2 py-0.5 rounded-full bg-slate-950 text-slate-500">
            3. Sân đấu 2D
          </span>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => {
              playUiClick();
              setActiveTab('tactics');
            }}
            className="min-h-[42px] flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer transition"
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span>Chỉnh Đội hình</span>
          </button>
          <button
            onClick={() => {
              playUiClick();
              playCurrentWeek();
            }}
            className="min-h-[42px] flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer shadow-lg shadow-emerald-950/50 transition"
          >
            <Play className="w-3.5 h-3.5 shrink-0" />
            <span>Bắt đầu Trận 2D</span>
          </button>
        </div>
      </div>

      {/* Match Banner + Win / Draw / Loss Probability Bar */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/35 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-bold">
              {matchData.compLabel}
            </span>
            {matchData.derby && (
              <span className="px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 font-bold flex items-center gap-1">
                <Flame className="w-3.5 h-3.5" />
                {matchData.derby.name}
              </span>
            )}
          </div>
          <span className="text-slate-400">
            Sân vận động: <strong className="text-slate-200">{matchData.homeClub.stadiumName}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 items-center gap-4 py-2">
          <div className="flex items-center gap-3 md:justify-end">
            <div className="text-left md:text-right">
              <div className="text-lg font-black text-slate-100">{matchData.homeClub.name}</div>
              <div className="text-xs text-slate-400">
                Sân nhà • XI OVR{' '}
                <strong className="text-emerald-400">
                  {matchData.isHome ? matchData.userXiOvr : matchData.oppXiOvr}
                </strong>
              </div>
              {matchData.homeForm.length > 0 && (
                <div className="flex items-center md:justify-end gap-1 mt-1">
                  <span className="text-[10px] text-slate-500 mr-0.5">Phong độ:</span>
                  {matchData.homeForm.map((r, i) => (
                    <span
                      key={i}
                      className={`w-4 h-4 rounded text-[9px] font-black inline-flex items-center justify-center ${
                        r === 'W'
                          ? 'bg-emerald-500/25 text-emerald-300'
                          : r === 'D'
                          ? 'bg-slate-700 text-slate-300'
                          : 'bg-rose-500/25 text-rose-300'
                      }`}
                    >
                      {r === 'W' ? 'T' : r === 'D' ? 'H' : 'B'}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <ClubBadge club={matchData.homeClub} size="lg" />
          </div>

          <div className="text-center space-y-1">
            <div className="text-2xl font-black text-slate-500 tracking-widest">VS</div>
            <div className="text-[11px] text-slate-400">
              {matchData.isHome ? 'Bạn đá Sân Nhà' : 'Bạn đá Sân Khách'}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ClubBadge club={matchData.awayClub} size="lg" />
            <div>
              <div className="text-lg font-black text-slate-100">{matchData.awayClub.name}</div>
              <div className="text-xs text-slate-400">
                Sân khách • XI OVR{' '}
                <strong className="text-sky-400">
                  {matchData.isHome ? matchData.oppXiOvr : matchData.userXiOvr}
                </strong>
              </div>
              {matchData.awayForm.length > 0 && (
                <div className="flex items-center gap-1 mt-1">
                  <span className="text-[10px] text-slate-500 mr-0.5">Phong độ:</span>
                  {matchData.awayForm.map((r, i) => (
                    <span
                      key={i}
                      className={`w-4 h-4 rounded text-[9px] font-black inline-flex items-center justify-center ${
                        r === 'W'
                          ? 'bg-emerald-500/25 text-emerald-300'
                          : r === 'D'
                          ? 'bg-slate-700 text-slate-300'
                          : 'bg-rose-500/25 text-rose-300'
                      }`}
                    >
                      {r === 'W' ? 'T' : r === 'D' ? 'H' : 'B'}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Win / Draw / Loss Probability Bar */}
        <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="flex items-center gap-1.5 text-emerald-400">
              <TrendingUp className="w-4 h-4" />
              Dự đoán Tỷ lệ Chiến thắng (PitchMind Analytics)
            </span>
            <span className="text-[11px] font-normal text-slate-400">
              Tính theo OVR đội hình, sân nhà, độ thuộc bài &amp; tương khắc chiến thuật
            </span>
          </div>

          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-emerald-400">
              {userClub.name} thắng: {matchData.winProb}%
            </span>
            <span className="text-slate-300">Hòa: {matchData.drawProb}%</span>
            <span className="text-rose-400">
              {matchData.oppClub.name} thắng: {matchData.loseProb}%
            </span>
          </div>

          <div className="w-full h-3.5 rounded-full overflow-hidden flex bg-slate-800">
            <div
              className="bg-emerald-500 transition-all duration-500"
              style={{ width: `${matchData.winProb}%` }}
            />
            <div
              className="bg-slate-500 transition-all duration-500"
              style={{ width: `${matchData.drawProb}%` }}
            />
            <div
              className="bg-rose-500 transition-all duration-500"
              style={{ width: `${matchData.loseProb}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main 2-Column Content: Left (Tactical Predictions + Press Conference) | Right (Opponent XI Scout + Opposition Instructions) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-6 space-y-5">
          {/* Tactical Predictions */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-sky-400 flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              Nhận định &amp; Dự đoán Chiến thuật trước trận
            </h3>
            <div className="space-y-2.5 text-xs">
              {matchData.predictions.map((pred, i) => {
                const styleMap = {
                  emerald: 'bg-emerald-950/35 border-emerald-500/35 text-emerald-300',
                  amber: 'bg-amber-950/35 border-amber-500/35 text-amber-300',
                  sky: 'bg-sky-950/35 border-sky-500/35 text-sky-300',
                  rose: 'bg-rose-950/35 border-rose-500/35 text-rose-300',
                }[pred.tone];
                return (
                  <div key={i} className={`rounded-xl border p-3 ${styleMap}`}>
                    <div className="font-bold flex items-center gap-1.5">
                      {pred.tone === 'rose' && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                      <span>{pred.title}</span>
                    </div>
                    <p className="text-slate-300 mt-1 leading-relaxed">{pred.detail}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pre-Match Press Conference */}
          <div className="bg-slate-900 border border-indigo-500/35 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-indigo-300 flex items-center gap-2">
                <Mic className="w-4 h-4" />
                Họp báo Trước trận đấu
              </h3>
              {pressDone && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Đã phát biểu
                </span>
              )}
            </div>

            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 text-xs">
              <div className="text-[11px] uppercase tracking-wider text-indigo-400 font-bold mb-1">
                Phóng viên đặt câu hỏi:
              </div>
              <p className="text-slate-200 italic leading-relaxed">&ldquo;{pressPrompt.question}&rdquo;</p>
            </div>

            {pressDone ? (
              <div className="bg-emerald-950/30 border border-emerald-500/35 rounded-xl p-3 text-xs text-emerald-300">
                Bạn đã chọn thông điệp: <strong>{pressConferenceBonus.headline}</strong>. Toàn đội đã nhận hiệu ứng tinh thần sẵn sàng ra sân!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {pressPrompt.options.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => {
                      playSuccessChime();
                      submitPressConference(opt, matchData.fixtureKey);
                    }}
                    className="text-left p-3 rounded-xl bg-slate-950/80 hover:bg-indigo-500/15 border border-slate-800 hover:border-indigo-500/50 transition cursor-pointer space-y-1"
                  >
                    <div className="font-bold text-slate-100">{opt.label}</div>
                    <p className="text-[11px] text-slate-400 line-clamp-2">&ldquo;{opt.quote}&rdquo;</p>
                    <div className="text-[10px] font-semibold text-emerald-400 pt-0.5">
                      {opt.effectSummary}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Opponent Predicted Starting XI + Opposition Instructions */}
        <div className="lg:col-span-6 space-y-5">
          {/* Opponent Scout: Predicted Starting XI */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-amber-400 flex items-center gap-2">
                <Eye className="w-4 h-4" />
                Soi Đội hình dự kiến của {matchData.oppClub.name}
              </h3>
              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-bold">
                  {oppFormName}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-semibold">
                  {oppStyleName}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {matchData.oppStarters.map(({ slot, player }) => {
                const isRevealed = player.ca >= 85 || scoutedPlayerIds.includes(player.id);
                const isStar = matchData.oppStar?.id === player.id;
                return (
                  <button
                    key={slot.slotId}
                    type="button"
                    onClick={() => setInspectPlayer(player)}
                    className={`flex items-center justify-between gap-2 p-2 rounded-xl border text-left transition cursor-pointer ${
                      isStar
                        ? 'bg-amber-950/25 border-amber-500/40 hover:border-amber-400'
                        : 'bg-slate-950/75 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PlayerAvatar player={player} size="sm" />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-100 truncate flex items-center gap-1">
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 font-bold">
                            {slot.label}
                          </span>
                          <span className="truncate">{player.name}</span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {player.position} • {slot.roleId} ({slot.duty})
                          {isStar && <span className="ml-1 text-amber-400 font-bold">★ Ngòi nổ</span>}
                        </div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-sky-300 font-bold text-[11px] shrink-0">
                      {isRevealed ? player.ca : `~${Math.max(55, player.ca - 2)}`}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500">
              Bấm vào từng cầu thủ đối thủ để xem hồ sơ chi tiết hoặc cử Tuyển trạch viên (Scout) mở khóa chỉ số ẩn.
            </p>
          </div>

          {/* Opposition Instructions */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-emerald-400 flex items-center gap-2">
              <Shield className="w-4 h-4" />
              Chỉ dẫn Kèm người Đối thủ (Opposition Instructions)
            </h3>
            <div className="space-y-2 text-xs">
              {(
                [
                  {
                    key: 'tightMarkStar',
                    title: 'Kèm chặt ngôi sao đối thủ (Tight Marking)',
                    desc: 'Giảm 25% cơ hội dứt điểm của cầu thủ hay nhất bên kia chiến tuyến.',
                  },
                  {
                    key: 'triggerPressMidfield',
                    title: 'Pressing gắt tuyến giữa (Trigger Press CM/CDM)',
                    desc: 'Tăng tỷ lệ cướp bóng ở khu trung tuyến nhưng hao thể lực nhanh hơn nhẹ.',
                  },
                  {
                    key: 'showOntoWeakerFoot',
                    title: 'Ép đá chân không thuận (Show Onto Weaker Foot)',
                    desc: 'Đẩy tiền đạo cánh đối thủ ra biên, giảm chất lượng xG các pha cắt vào trong.',
                  },
                ] as const
              ).map((item) => {
                const active = oppositionInstructions[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      playUiClick();
                      toggleOppositionInstruction(item.key);
                    }}
                    className={`w-full text-left p-3 rounded-xl border flex items-center justify-between gap-3 transition cursor-pointer ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-500 text-slate-100'
                        : 'bg-slate-950/75 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="font-bold">{item.title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{item.desc}</div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
                        active ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {active ? 'ĐANG BẬT' : 'TẮT'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Footer */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-400">
          Mẹo: Kiểm tra lại thể lực &amp; chấn thương ở <strong className="text-slate-200">Sa bàn Chiến thuật</strong> trước khi khai cuộc!
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => {
              playUiClick();
              setActiveTab('tactics');
            }}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm cursor-pointer transition"
          >
            <Sliders className="w-4 h-4" />
            <span>Bước tiếp: Chỉnh Đội hình (Sa bàn)</span>
          </button>
          <button
            onClick={() => {
              playUiClick();
              playCurrentWeek();
            }}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer shadow-lg shadow-emerald-950/50 transition"
          >
            <Play className="w-4 h-4" />
            <span>Vào Trận 2D Ngay!</span>
          </button>
        </div>
      </div>

      {inspectPlayer && (
        <PlayerProfileModal player={inspectPlayer} onClose={() => setInspectPlayer(null)} />
      )}
    </div>
  );
}
