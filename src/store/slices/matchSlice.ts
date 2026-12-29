import type { IndividualTrainingPlan, NewsItem, Tactics } from '../../types/game';
import { advanceCupForWeek, generateSeasonCups } from '../../engine/cupEngine';
import {
  getDefaultTrackForPlayer,
  processWeeklyDevelopmentAndLoans,
  processWeeklyPositionTraining,
} from '../../engine/developmentEngine';
import { processWeeklyAcademyTraining } from '../../engine/youthAcademyEngine';
import { autoPickTactics, getPositionFit } from '../../engine/formations';
import {
  applyLiveShout,
  applyLiveTacticChange,
  createLiveMatchSession,
  extractMatchResult,
  makeLiveSubstitution,
  simulateMatch,
  stepMatchMinute,
  swapLivePositions,
} from '../../engine/matchEngine';
import {
  applyMatchResultToState,
  computeStandings,
  generateLeagueFixtures,
  processEndOfSeason,
} from '../../engine/seasonEngine';
import {
  generateIncomingAiBids,
  simulateWeeklyAiTransfers,
} from '../../engine/transferEngine';
import { getDerbyInfo, type DerbyInfo } from '../../engine/rivalryEngine';
import { submitPvpResult } from '../../services/backendClient';
import {
  collectWorldLeagueChampions,
  generateAllWorldFixtures,
  simulateOtherLeaguesForWeek,
} from '../../engine/worldLeagueEngine';
import type { GameStore, StoreSlice } from './types';

export type MatchSlice = Pick<
  GameStore,
  | 'playCurrentWeek'
  | 'startPvpMatch'
  | 'tickLiveMatch'
  | 'tweakLiveTactics'
  | 'sendLiveShout'
  | 'makeLiveSub'
  | 'swapLivePosition'
  | 'simulateToFullTime'
  | 'finishMatchAndAdvance'
  | 'startNextSeason'
>;

export const createMatchSlice: StoreSlice<MatchSlice> = (set, get) => ({
  playCurrentWeek: () => {
    const {
      userClubId,
      currentWeek,
      fixtures,
      ucl,
      uel,
      domesticCup,
      clubsById,
      playersById,
      tacticsByClub,
      leagues,
      activeLeagueId,
    } = get();
    if (!userClubId) return;

    let matchId = '';
    let homeClubId = '';
    let awayClubId = '';
    let matchContext: {
      type: 'league' | 'ucl' | 'uel' | 'domestic_cup';
      matchId: string;
      title: string;
      isKnockout: boolean;
      derbyInfo?: DerbyInfo | null;
    } | null = null;

    const userLeagueFixture = fixtures.find(
      (f) =>
        f.week === currentWeek &&
        !f.played &&
        (f.homeClubId === userClubId || f.awayClubId === userClubId)
    );

    if (userLeagueFixture) {
      matchId = userLeagueFixture.id;
      homeClubId = userLeagueFixture.homeClubId;
      awayClubId = userLeagueFixture.awayClubId;
      const lgName = leagues.find((l) => l.id === activeLeagueId)?.name ?? 'Giải VĐQG';
      matchContext = {
        type: 'league',
        matchId,
        title: `${lgName} — Vòng ${currentWeek}`,
        isKnockout: false,
      };
    } else {
      const userUclMatch = ucl?.matches.find(
        (m) =>
          m.week === currentWeek &&
          !m.played &&
          (m.homeClubId === userClubId || m.awayClubId === userClubId)
      );
      if (userUclMatch) {
        matchId = userUclMatch.id;
        homeClubId = userUclMatch.homeClubId;
        awayClubId = userUclMatch.awayClubId;
        matchContext = {
          type: 'ucl',
          matchId,
          title:
            userUclMatch.phase === 'league'
              ? `UEFA Champions League — Vòng phân hạng (Lượt ${userUclMatch.matchday ?? 1})`
              : `UEFA Champions League — ${userUclMatch.roundName}`,
          isKnockout: userUclMatch.phase !== 'league',
        };
      } else {
        const userUelMatch = uel?.matches.find(
          (m) =>
            m.week === currentWeek &&
            !m.played &&
            (m.homeClubId === userClubId || m.awayClubId === userClubId)
        );
        if (userUelMatch) {
          matchId = userUelMatch.id;
          homeClubId = userUelMatch.homeClubId;
          awayClubId = userUelMatch.awayClubId;
          matchContext = {
            type: 'uel',
            matchId,
            title:
              userUelMatch.phase === 'league'
                ? `UEFA Europa League (C2) — Vòng phân hạng (Lượt ${userUelMatch.matchday ?? 1})`
                : `UEFA Europa League (C2) — ${userUelMatch.roundName}`,
            isKnockout: userUelMatch.phase !== 'league',
          };
        } else {
          const userDomMatch = domesticCup?.matches.find(
            (m) =>
              m.week === currentWeek &&
              !m.played &&
              (m.homeClubId === userClubId || m.awayClubId === userClubId)
          );
          if (userDomMatch && domesticCup) {
            matchId = userDomMatch.id;
            homeClubId = userDomMatch.homeClubId;
            awayClubId = userDomMatch.awayClubId;
            matchContext = {
              type: 'domestic_cup',
              matchId,
              title: `${domesticCup.name} — ${userDomMatch.roundName}`,
              isKnockout: true,
            };
          }
        }
      }
    }

    if (!matchContext || !homeClubId || !awayClubId) return;

    // Ensure suspended or injured starters & bench players in user's matchday squad are swapped cleanly
    const nextTactics = { ...tacticsByClub };
    const ut = structuredClone(nextTactics[userClubId]);
    const userPlayers = Object.values(playersById).filter((p) => p.clubId === userClubId);
    const isHealthy = (cand: { suspendedMatches?: number; injuredWeeks?: number } | undefined) =>
      Boolean(cand && (cand.suspendedMatches ?? 0) === 0 && (cand.injuredWeeks ?? 0) === 0);

    for (const slot of ut.startingXI) {
      const p = playersById[slot.playerId];
      if (!p || !isHealthy(p)) {
        const rep = userPlayers
          .filter((cand) => isHealthy(cand) && !ut.startingXI.some((x) => x.playerId === cand.id))
          .sort(
            (a, b) =>
              b.ca * getPositionFit(b, slot.positionGroup, slot.label) -
              a.ca * getPositionFit(a, slot.positionGroup, slot.label)
          )[0];
        if (rep) slot.playerId = rep.id;
      }
    }
    const starterSet = new Set(ut.startingXI.map((s) => s.playerId));
    ut.substitutes = ut.substitutes.filter((pid) => !starterSet.has(pid) && isHealthy(playersById[pid]));
    if (ut.substitutes.length < 7) {
      const extraSubs = userPlayers
        .filter((cand) => isHealthy(cand) && !starterSet.has(cand.id) && !ut.substitutes.includes(cand.id))
        .sort((a, b) => b.ca - a.ca)
        .slice(0, 7 - ut.substitutes.length)
        .map((c) => c.id);
      ut.substitutes.push(...extraSubs);
    }
    nextTactics[userClubId] = ut;

    const oppClubId = homeClubId === userClubId ? awayClubId : homeClubId;
    const oppPlayers = Object.values(playersById).filter((p) => p.clubId === oppClubId);
    const curOpp = nextTactics[oppClubId];
    nextTactics[oppClubId] = autoPickTactics(
      oppPlayers,
      curOpp?.formationId ?? '4-3-3 DM Wide',
      curOpp?.styleId ?? 'gegenpress'
    );

    const { tacticalFamiliarity, managerSupport, pointsDeductions, pressConferenceBonus, oppositionInstructions } = get();
    const avgFam =
      (tacticalFamiliarity.positionRoleDuty +
        tacticalFamiliarity.mentality +
        tacticalFamiliarity.passingStyle +
        tacticalFamiliarity.creativeFreedom +
        tacticalFamiliarity.closingDown +
        tacticalFamiliarity.marking +
        tacticalFamiliarity.width +
        tacticalFamiliarity.tempo) /
      8;

    const lgClubsForDerby = Object.values(clubsById).filter((c) => c.leagueId === activeLeagueId);
    const curStandings = computeStandings(lgClubsForDerby, fixtures, pointsDeductions);
    const derbyInfo = getDerbyInfo(
      clubsById[homeClubId],
      clubsById[awayClubId],
      matchContext.type === 'league' ? curStandings : undefined,
      currentWeek
    );
    matchContext.derbyInfo = derbyInfo;

    const pressValid = pressConferenceBonus && pressConferenceBonus.week === currentWeek ? pressConferenceBonus : null;
    const oppInstrCount =
      (oppositionInstructions.tightMarkStar ? 1 : 0) +
      (oppositionInstructions.triggerPressMidfield ? 1 : 0) +
      (oppositionInstructions.showOntoWeakerFoot ? 1 : 0);
    const oppInstrUserBoost =
      (oppositionInstructions.triggerPressMidfield ? 0.45 : 0) +
      (oppositionInstructions.showOntoWeakerFoot ? 0.35 : 0);
    const oppInstrDebuff = oppositionInstructions.tightMarkStar ? -0.65 : 0;
    const oppInstrFoulMod = oppInstrCount >= 2 ? 1.12 : oppInstrCount === 1 ? 1.05 : 1.0;

    // Compute user's consecutive league win streak so AI adapts tactically & prevents easy 15-game win streaks
    const playedUserLeague = fixtures
      .filter((f) => f.played && (f.homeClubId === userClubId || f.awayClubId === userClubId))
      .sort((a, b) => b.week - a.week);
    let winStreak = 0;
    for (const fx of playedUserLeague) {
      const gf = fx.homeClubId === userClubId ? (fx.homeGoals ?? 0) : (fx.awayGoals ?? 0);
      const ga = fx.homeClubId === userClubId ? (fx.awayGoals ?? 0) : (fx.homeGoals ?? 0);
      if (gf > ga) winStreak += 1;
      else break;
    }

    const aiAdaptationBoost =
      winStreak >= 5 ? 2.4 : winStreak === 4 ? 1.6 : winStreak === 3 ? 0.9 : 0;
    const complacencyPenalty = winStreak >= 4 ? -0.55 : 0;

    const userIsHome = homeClubId === userClubId;
    const userBonus = Number(
      (
        (avgFam - 62) * 0.05 +
        (managerSupport - 70) * 0.03 +
        (pressValid?.userBonusDelta ?? 0) +
        oppInstrUserBoost +
        complacencyPenalty
      ).toFixed(2)
    );
    // AI opponents have realistic baseline tactical prep + home-crowd edge + anti-win-streak adaptation!
    const oppBaseline = 0.85 + (!userIsHome ? 0.9 : 0) + aiAdaptationBoost;
    const oppBonus = Number(
      (oppBaseline + (pressValid?.oppBonusDelta ?? 0) + oppInstrDebuff).toFixed(2)
    );
    const winStreakNote =
      winStreak >= 3
        ? `Sau chuỗi ${winStreak} trận thắng liên tiếp của bạn, đối thủ đã nghiên cứu kỹ sơ đồ và chủ động đá rát để cắt mạch thắng!`
        : null;

    const session = createLiveMatchSession(
      matchId,
      clubsById[homeClubId],
      clubsById[awayClubId],
      nextTactics[homeClubId],
      nextTactics[awayClubId],
      playersById,
      userIsHome ? userBonus : oppBonus,
      userIsHome ? oppBonus : userBonus,
      {
        derbyInfo,
        foulBoost: Number(((pressValid?.foulBoost ?? 1.0) * oppInstrFoulMod).toFixed(2)),
        winStreakNote,
      }
    );

    set({
      tacticsByClub: nextTactics,
      liveSession: session,
      liveUserSide: userIsHome ? 'home' : 'away',
      liveMatchContext: matchContext,
      activeTab: 'matchday',
    });
  },

  startPvpMatch: (opponent) => {
    const { userClubId, clubsById, playersById, tacticsByClub } = get();
    if (!userClubId) return;
    const homeClub = clubsById[userClubId];
    const awayClub = clubsById[opponent.clubId] ?? Object.values(clubsById)[0];
    if (!homeClub || !awayClub) return;

    const homePlayers = Object.values(playersById).filter((p) => p.clubId === homeClub.id);
    const homeTactics = tacticsByClub[homeClub.id] ?? autoPickTactics(homePlayers, '4-3-3 DM Wide', 'gegenpress');

    const awayPlayers = Object.values(playersById).filter((p) => p.clubId === awayClub.id);
    const validCustomTactics =
      opponent.tactics &&
      Array.isArray(opponent.tactics.startingXI) &&
      opponent.tactics.startingXI.length === 11 &&
      opponent.tactics.startingXI.every((s) => Boolean(playersById[s.playerId]))
        ? opponent.tactics
        : autoPickTactics(awayPlayers, opponent.formationId || '4-3-3 DM Wide', opponent.styleId || 'gegenpress');

    const matchId = `pvp_${Date.now()}`;
    const session = createLiveMatchSession(
      matchId,
      homeClub,
      awayClub,
      homeTactics,
      validCustomTactics,
      playersById,
      0.8,
      0.8
    );

    set({
      liveSession: session,
      liveUserSide: 'home',
      liveMatchContext: {
        type: 'pvp',
        matchId,
        title: `Đấu trường PvP: vs ${opponent.managerName} (${awayClub.name})`,
        isKnockout: false,
        pvpOpponentUserId: opponent.userId,
        pvpOpponentName: opponent.managerName,
      },
      activeTab: 'matchday',
    });
  },

  tickLiveMatch: () => {
    const { liveSession, liveUserSide, playersById } = get();
    if (!liveSession || liveSession.finished) return;
    const cloned = structuredClone(liveSession);
    stepMatchMinute(cloned, playersById, liveUserSide);
    set({ liveSession: cloned });
  },

  tweakLiveTactics: (patch) => {
    const { liveSession, liveUserSide } = get();
    if (!liveSession || !liveUserSide || liveSession.finished) return;
    const cloned = structuredClone(liveSession);
    applyLiveTacticChange(cloned, liveUserSide, patch);
    set({ liveSession: cloned });
  },

  sendLiveShout: (shout) => {
    const { liveSession, liveUserSide } = get();
    if (!liveSession || !liveUserSide || liveSession.finished) return false;
    const cloned = structuredClone(liveSession);
    const ok = applyLiveShout(cloned, liveUserSide, shout);
    if (ok) set({ liveSession: cloned });
    return ok;
  },

  makeLiveSub: (outSlotId, inPlayerId) => {
    const { liveSession, liveUserSide, playersById } = get();
    if (!liveSession || !liveUserSide || liveSession.finished) return false;
    const cloned = structuredClone(liveSession);
    const ok = makeLiveSubstitution(cloned, liveUserSide, outSlotId, inPlayerId, playersById);
    if (ok) set({ liveSession: cloned });
    return ok;
  },

  swapLivePosition: (slotIdA, slotIdB) => {
    const { liveSession, liveUserSide, playersById } = get();
    if (!liveSession || !liveUserSide || liveSession.finished) return false;
    const cloned = structuredClone(liveSession);
    const ok = swapLivePositions(cloned, liveUserSide, slotIdA, slotIdB, playersById);
    if (ok) set({ liveSession: cloned });
    return ok;
  },

  simulateToFullTime: () => {
    const { liveSession, liveUserSide, playersById } = get();
    if (!liveSession || liveSession.finished) return;
    const cloned = structuredClone(liveSession);
    while (!cloned.finished) {
      stepMatchMinute(cloned, playersById, liveUserSide);
    }
    set({ liveSession: cloned });
  },

  finishMatchAndAdvance: () => {
    const {
      liveSession,
      liveMatchContext,
      userClubId,
      activeLeagueId,
      currentWeek,
      maxWeeks,
      seasonYear,
      fixtures,
      clubsById,
      playersById,
      managersById,
      tacticsByClub,
      news,
      transferHistory,
    } = get();
    if (!liveSession || !userClubId || !activeLeagueId) return;

    // PvP Friendly / Arena match does NOT advance career week or injure career players!
    if (liveMatchContext?.type === 'pvp') {
      const hg = liveSession.homeGoals;
      const ag = liveSession.awayGoals;
      const oppName = liveMatchContext.pvpOpponentName ?? liveSession.away.club.name;
      const resultTag = hg > ag ? 'CHIẾN THẮNG' : hg < ag ? 'THẤT BẠI' : 'HÒA';
      const pvpNews: NewsItem = {
        id: `news_pvp_${Date.now()}`,
        week: currentWeek,
        title: `Đấu trường PvP (${resultTag}): ${liveSession.home.club.name} ${hg} - ${ag} ${liveSession.away.club.name}`,
        body: `Trận thách đấu chiến thuật với HLV ${oppName} kết thúc với tỷ số ${hg}–${ag} (xG ${liveSession.homeXg.toFixed(2)} - ${liveSession.awayXg.toFixed(2)}). Không ảnh hưởng thể lực mùa giải chính.`,
        category: 'match',
      };
      if (get().currentAccount?.mode === 'cloud' && liveMatchContext.pvpOpponentUserId) {
        void submitPvpResult({
          opponentUserId: liveMatchContext.pvpOpponentUserId,
          challengerGoals: hg,
          opponentGoals: ag,
        });
      }
      set({
        liveSession: null,
        liveUserSide: null,
        liveMatchContext: null,
        activeTab: 'pvp',
        news: [pvpNews, ...news].slice(0, 60),
      });
      return;
    }

    const nextPlayers = structuredClone(playersById);
    const nextClubs = structuredClone(clubsById);
    const nextFixtures = [...fixtures];
    const nextTactics = { ...tacticsByClub };
    const newNews: NewsItem[] = [];

    const matchType = liveMatchContext?.type ?? 'league';
    const userResult = extractMatchResult(liveSession);

    // 1. Apply user's live 2D match result to players & club
    newNews.push(
      ...applyMatchResultToState(userResult, nextPlayers, nextClubs, currentWeek, userClubId)
    );

    const { staff, facilities, ucl, uel, domesticCup, trophies, seasonRevenueEur, seasonExpenseEur } = get();

    // 2. If this was a LEAGUE match, simulate the rest of the league round first
    if (matchType === 'league') {
      const uIdx = nextFixtures.findIndex((f) => f.id === userResult.fixtureId);
      if (uIdx !== -1) {
        nextFixtures[uIdx] = {
          ...nextFixtures[uIdx],
          played: true,
          homeGoals: userResult.homeGoals,
          awayGoals: userResult.awayGoals,
          result: userResult,
        };
      }

      const aiFixtures = nextFixtures.filter(
        (f) => f.week === currentWeek && !f.played && f.id !== userResult.fixtureId
      );
      for (const f of aiFixtures) {
        for (const cid of [f.homeClubId, f.awayClubId]) {
          const clubPl = Object.values(nextPlayers).filter((p) => p.clubId === cid);
          const cur = nextTactics[cid];
          nextTactics[cid] = autoPickTactics(
            clubPl,
            cur?.formationId ?? '4-3-3 DM Wide',
            cur?.styleId ?? 'gegenpress'
          );
        }
        const res = simulateMatch(
          f.id,
          nextClubs[f.homeClubId],
          nextClubs[f.awayClubId],
          nextTactics[f.homeClubId],
          nextTactics[f.awayClubId],
          nextPlayers
        );
        const idx = nextFixtures.findIndex((x) => x.id === f.id);
        if (idx !== -1) {
          nextFixtures[idx] = {
            ...f,
            played: true,
            homeGoals: res.homeGoals,
            awayGoals: res.awayGoals,
            result: res,
          };
        }
        applyMatchResultToState(res, nextPlayers, nextClubs, currentWeek, userClubId);
      }

      // Check if user ALSO has a Champions League, Europa League or Domestic Cup match in THIS SAME WEEK!
      const pendingUserUcl = ucl?.matches.find(
        (m) =>
          m.week === currentWeek &&
          !m.played &&
          (m.homeClubId === userClubId || m.awayClubId === userClubId)
      );
      const pendingUserUel = uel?.matches.find(
        (m) =>
          m.week === currentWeek &&
          !m.played &&
          (m.homeClubId === userClubId || m.awayClubId === userClubId)
      );
      const pendingUserDom = domesticCup?.matches.find(
        (m) =>
          m.week === currentWeek &&
          !m.played &&
          (m.homeClubId === userClubId || m.awayClubId === userClubId)
      );

      if (pendingUserUcl || pendingUserUel || pendingUserDom) {
        const cupLabel = pendingUserUcl
          ? `UEFA Champions League (${pendingUserUcl.phase === 'league' ? `Lượt ${pendingUserUcl.matchday}/8` : pendingUserUcl.roundName})`
          : pendingUserUel
          ? `UEFA Europa League (${pendingUserUel.phase === 'league' ? `Lượt ${pendingUserUel.matchday}/8` : pendingUserUel.roundName})`
          : `${domesticCup?.name ?? 'Cúp Quốc gia'} (${pendingUserDom?.roundName ?? ''})`;
        newNews.push({
          id: `news_midweek_cup_${currentWeek}`,
          week: currentWeek,
          title: `Lịch giữa tuần: Trận đấu ${cupLabel} đã sẵn sàng!`,
          body: `Bạn vừa hoàn thành Vòng ${currentWeek} giải VĐQG. Hãy kiểm tra thể lực, xoay tua đội hình rồi bấm nút Đá Cúp trên thanh công cụ để trực tiếp cầm quân 2D!`,
          category: 'match',
        });

        const leagueMatchRev = Math.max(
          0,
          (nextClubs[userClubId]?.balanceEur ?? 0) - (clubsById[userClubId]?.balanceEur ?? 0)
        );
        set({
          playersById: nextPlayers,
          clubsById: nextClubs,
          fixtures: nextFixtures,
          tacticsByClub: nextTactics,
          liveSession: null,
          liveUserSide: null,
          liveMatchContext: null,
          seasonRevenueEur: seasonRevenueEur + leagueMatchRev,
          activeTab: 'tactics',
          news: [...newNews, ...news].slice(0, 50),
        });
        void get().saveGame();
        return;
      }
    }

    // 3. Deduct weekly wages (players + loanee remainder + backroom staff + facility upkeep)
    let weekExpense = 0;
    let weekRev = 0;
    const uClub = nextClubs[userClubId];
    if (uClub) {
      const prevBal = clubsById[userClubId]?.balanceEur ?? uClub.balanceEur;
      weekRev = Math.max(0, uClub.balanceEur - prevBal);
      const playerWages = Object.values(nextPlayers)
        .filter((p) => p.clubId === userClubId)
        .reduce((sum, p) => sum + p.weeklyWageEur, 0);
      const loanWageRemainder = Object.values(nextPlayers)
        .filter((p) => p.loanInfo?.parentClubId === userClubId)
        .reduce((sum, p) => sum + Math.round((p.weeklyWageEur * (100 - (p.loanInfo?.wageSharePct ?? 100))) / 100), 0);
      const staffWages = staff.reduce((sum, s) => sum + s.weeklyWageEur, 0);
      const upkeep = (facilities.stadiumLevel + facilities.trainingLevel + facilities.youthLevel) * 25_000;
      weekExpense = playerWages + loanWageRemainder + staffWages + upkeep;
      uClub.balanceEur -= weekExpense;
    }

    // 3b. Advance Champions League, Europa League & Domestic Cup
    let nextUcl = ucl;
    let nextUel = uel;
    let nextDomCup = domesticCup;
    const nextTrophies = [...trophies];
    if (nextUcl) {
      const userUclScore =
        matchType === 'ucl' && liveMatchContext
          ? { matchId: liveMatchContext.matchId, homeGoals: userResult.homeGoals, awayGoals: userResult.awayGoals }
          : undefined;
      const rUcl = advanceCupForWeek(
        nextUcl,
        currentWeek,
        nextClubs,
        nextPlayers,
        nextTactics,
        userClubId,
        userUclScore
      );
      nextUcl = rUcl.updatedCup;
      rUcl.newsTitles.forEach((nt, idx) =>
        newNews.push({ id: `news_ucl_${currentWeek}_${idx}`, week: currentWeek, title: nt.title, body: nt.body, category: 'match' })
      );
      if (nextUcl.championClubId && !trophies.some((t) => t.seasonYear === seasonYear && t.competitionName === nextUcl!.name)) {
        const ch = nextClubs[nextUcl.championClubId];
        if (ch) nextTrophies.push({ seasonYear, competitionName: nextUcl.name, clubId: ch.id, clubName: ch.name });
      }
    }
    if (nextUel) {
      const userUelScore =
        matchType === 'uel' && liveMatchContext
          ? { matchId: liveMatchContext.matchId, homeGoals: userResult.homeGoals, awayGoals: userResult.awayGoals }
          : undefined;
      const rUel = advanceCupForWeek(
        nextUel,
        currentWeek,
        nextClubs,
        nextPlayers,
        nextTactics,
        userClubId,
        userUelScore
      );
      nextUel = rUel.updatedCup;
      rUel.newsTitles.forEach((nt, idx) =>
        newNews.push({ id: `news_uel_${currentWeek}_${idx}`, week: currentWeek, title: nt.title, body: nt.body, category: 'match' })
      );
      if (nextUel.championClubId && !trophies.some((t) => t.seasonYear === seasonYear && t.competitionName === nextUel!.name)) {
        const ch = nextClubs[nextUel.championClubId];
        if (ch) nextTrophies.push({ seasonYear, competitionName: nextUel.name, clubId: ch.id, clubName: ch.name });
      }
    }
    if (nextDomCup) {
      const userDomScore =
        matchType === 'domestic_cup' && liveMatchContext
          ? { matchId: liveMatchContext.matchId, homeGoals: userResult.homeGoals, awayGoals: userResult.awayGoals }
          : undefined;
      const rDom = advanceCupForWeek(
        nextDomCup,
        currentWeek,
        nextClubs,
        nextPlayers,
        nextTactics,
        userClubId,
        userDomScore
      );
      nextDomCup = rDom.updatedCup;
      rDom.newsTitles.forEach((nt, idx) =>
        newNews.push({ id: `news_dom_${currentWeek}_${idx}`, week: currentWeek, title: nt.title, body: nt.body, category: 'match' })
      );
      if (nextDomCup.championClubId && !trophies.some((t) => t.seasonYear === seasonYear && t.competitionName === nextDomCup!.name)) {
        const ch = nextClubs[nextDomCup.championClubId];
        if (ch) nextTrophies.push({ seasonYear, competitionName: nextDomCup.name, clubId: ch.id, clubName: ch.name });
      }
    }

    // 4. Simulate weekly AI Transfers & Incoming AI Bids (if transfer window is open)
    const { incomingBids } = get();
    const aiTransferRes = simulateWeeklyAiTransfers(
      currentWeek,
      seasonYear,
      activeLeagueId,
      userClubId,
      nextClubs,
      nextPlayers,
      managersById
    );
    newNews.push(...aiTransferRes.news);
    const incomingRes = generateIncomingAiBids(
      currentWeek,
      userClubId,
      nextClubs,
      nextPlayers,
      incomingBids
    );
    newNews.push(...incomingRes.news);
    const nextIncomingBids = [...incomingRes.newBids, ...incomingBids].slice(0, 12);

    // 5. Weekly Training, Tactical Familiarity, Skill Development & Loanee Minutes
    const {
      tacticalFamiliarity,
      setPieceFamiliarity,
      trainingFocus,
      individualTraining,
      skillTrainingPlans,
      positionTrainingPlans,
      youthAcademy,
      managerSupport,
    } = get();
    const famGain = trainingFocus === 'match_tactics' ? 5 : 2;
    const nextFam = {
      positionRoleDuty: Math.min(100, tacticalFamiliarity.positionRoleDuty + famGain),
      mentality: Math.min(100, tacticalFamiliarity.mentality + famGain),
      passingStyle: Math.min(100, tacticalFamiliarity.passingStyle + (trainingFocus === 'attacking' ? famGain + 2 : famGain)),
      creativeFreedom: Math.min(100, tacticalFamiliarity.creativeFreedom + famGain),
      closingDown: Math.min(100, tacticalFamiliarity.closingDown + (trainingFocus === 'physical_press' ? famGain + 3 : famGain)),
      marking: Math.min(100, tacticalFamiliarity.marking + (trainingFocus === 'defending' ? famGain + 3 : famGain)),
      width: Math.min(100, tacticalFamiliarity.width + famGain),
      tempo: Math.min(100, tacticalFamiliarity.tempo + famGain),
    };
    const spCoachStars = staff.find((s) => s.role === 'set_piece')?.stars ?? 3;
    const fitCoachStars = staff.find((s) => s.role === 'fitness')?.stars ?? 3;
    const nextSpFam = Math.min(
      100,
      setPieceFamiliarity + (trainingFocus === 'set_pieces' ? 5 + spCoachStars : Math.max(1, spCoachStars - 2))
    );

    // Recovery focus + Fitness Coach gives extra stamina restoration
    const extraStam = (trainingFocus === 'recovery' ? 12 : 0) + Math.max(0, (fitCoachStars - 3) * 3);
    if (extraStam > 0) {
      for (const p of Object.values(nextPlayers)) {
        if (p.clubId === userClubId) p.stamina = Math.min(100, (p.stamina ?? 90) + extraStam);
      }
    }

    // Individual trait training progress
    const remainingInd: IndividualTrainingPlan[] = [];
    for (const plan of individualTraining) {
      const p = nextPlayers[plan.playerId];
      if (!p || p.clubId !== userClubId) continue;
      const updatedWeeks = plan.weeksCompleted + 1;
      if (updatedWeeks >= plan.weeksRequired) {
        if (!p.traits.includes(plan.targetTrait)) p.traits = [...p.traits, plan.targetTrait];
        newNews.push({
          id: `news_trait_${currentWeek}_${p.id}`,
          week: currentWeek,
          title: `Hoàn tất rèn kỹ năng: ${p.name} học thành công "${plan.targetTrait}"`,
          body: `Sau ${plan.weeksRequired} tuần tập luyện cá nhân, ${p.name} đã lĩnh hội đặc điểm thi đấu mới và sẵn sàng áp dụng vào trận đấu.`,
          category: 'tactics',
        });
      } else {
        remainingInd.push({ ...plan, weeksCompleted: updatedWeeks });
      }
    }

    // Weekly Skill Development & Loanee Senior Minutes
    const assistStars = staff.find((s) => s.role === 'assistant')?.stars ?? 3;
    const devRes = processWeeklyDevelopmentAndLoans(
      currentWeek,
      userClubId,
      nextPlayers,
      skillTrainingPlans,
      facilities.trainingLevel,
      assistStars
    );
    newNews.push(...devRes.news);

    const posTrainRes = processWeeklyPositionTraining(
      currentWeek,
      userClubId,
      nextPlayers,
      positionTrainingPlans,
      facilities.trainingLevel
    );
    newNews.push(...posTrainRes.news);

    const academyRes = processWeeklyAcademyTraining(
      currentWeek,
      youthAcademy,
      nextPlayers,
      facilities.youthLevel
    );
    newNews.push(...academyRes.news);

    // 3c. Simulate all other 10 world leagues in parallel for this week!
    const { worldFixturesByLeague, leagues: allLeagues, managerReputation, pressConferenceBonus } = get();
    const baseWorld =
      Object.keys(worldFixturesByLeague).length > 0
        ? { ...worldFixturesByLeague, [activeLeagueId]: nextFixtures }
        : { ...generateAllWorldFixtures(allLeagues, nextClubs), [activeLeagueId]: nextFixtures };
    const nextWorldFixtures = simulateOtherLeaguesForWeek(
      currentWeek,
      activeLeagueId,
      baseWorld,
      nextClubs,
      nextPlayers
    );

    // Update manager support & reputation based on user's match outcome + Derby / Press stakes
    const userIsHome = userResult.homeClubId === userClubId;
    const uGoals = userIsHome ? userResult.homeGoals : userResult.awayGoals;
    const oGoals = userIsHome ? userResult.awayGoals : userResult.homeGoals;
    const derby = liveMatchContext?.derbyInfo;
    const pressUsed =
      pressConferenceBonus && pressConferenceBonus.week === currentWeek ? pressConferenceBonus : null;

    let supportDelta = uGoals > oGoals ? 2 : uGoals < oGoals ? -3 : 0;
    let repDelta = 0;
    if (derby) {
      if (uGoals > oGoals) {
        supportDelta += derby.supportReward;
        repDelta += derby.repReward;
        newNews.push({
          id: `news_derby_win_${currentWeek}`,
          week: currentWeek,
          title: `🔥 CHIẾN THẮNG ${derby.name}! Uy tín HLV bứt phá (+${derby.repReward})`,
          body: `Thắng lợi rực rỡ trong trận đại chiến khiến phòng thay đồ và khán đài bùng nổ (+${derby.supportReward} ủng hộ HLV).`,
          category: 'match',
        });
      } else if (uGoals < oGoals) {
        supportDelta -= Math.max(2, derby.supportReward - 1);
      }
    }
    if (pressUsed) {
      if (uGoals > oGoals && pressUsed.repDeltaOnWin > 0) {
        repDelta += pressUsed.repDeltaOnWin;
      } else if (uGoals < oGoals && (pressUsed.stance === 'confident' || pressUsed.stance === 'mind_games')) {
        repDelta -= 1;
      }
    }
    const nextSupport = Math.max(20, Math.min(100, managerSupport + supportDelta));
    const nextRep = Math.max(50, Math.min(99, managerReputation + repDelta));

    set({
      playersById: nextPlayers,
      clubsById: nextClubs,
      fixtures: nextFixtures,
      worldFixturesByLeague: nextWorldFixtures,
      tacticsByClub: nextTactics,
      pressConferenceBonus: null,
      liveSession: null,
      liveUserSide: null,
      liveMatchContext: null,
      currentWeek: Math.min(maxWeeks + 1, currentWeek + 1),
      activeTab: matchType === 'league' ? 'league' : 'cups',
      tacticalFamiliarity: nextFam,
      setPieceFamiliarity: nextSpFam,
      individualTraining: remainingInd,
      skillTrainingPlans: devRes.updatedPlans,
      positionTrainingPlans: posTrainRes.remainingPlans,
      youthAcademy: academyRes.updatedAcademy,
      managerSupport: nextSupport,
      managerReputation: nextRep,
      scoutsUsedThisWeek: 0,
      ucl: nextUcl,
      uel: nextUel,
      domesticCup: nextDomCup,
      trophies: nextTrophies,
      seasonRevenueEur: seasonRevenueEur + weekRev,
      seasonExpenseEur: seasonExpenseEur + weekExpense,
      news: [...newNews, ...news].slice(0, 60),
      transferHistory: [...aiTransferRes.transfers, ...transferHistory].slice(0, 80),
      incomingBids: nextIncomingBids,
    });

    void get().saveGame();
  },

  startNextSeason: () => {
    const {
      activeLeagueId,
      userClubId,
      leagues,
      clubsById,
      playersById,
      fixtures,
      seasonYear,
      news,
      trophies,
      seasonAwards,
      managerReputation,
      managerSupport,
      ffpNetHistory,
      pointsDeductions,
      facilities,
      seasonRevenueEur,
      seasonExpenseEur,
    } = get();
    if (!activeLeagueId || !userClubId) return;
    const league = leagues.find((l) => l.id === activeLeagueId);
    if (!league) return;

    const nextClubs = structuredClone(clubsById);
    const nextPlayers = structuredClone(playersById);
    const leagueClubs = Object.values(nextClubs).filter((c) => c.leagueId === activeLeagueId);
    const standings = computeStandings(leagueClubs, fixtures, pointsDeductions);

    const { summaryNews, awards, relegationNews } = processEndOfSeason(
      league,
      standings,
      nextClubs,
      nextPlayers,
      seasonYear + 1,
      userClubId,
      facilities.youthLevel
    );

    const userRank = standings.findIndex((r) => r.clubId === userClubId) + 1;
    const wonLeague = userRank === 1;
    const repDelta = wonLeague ? 4 : userRank <= 4 ? 2 : userRank > standings.length - 3 ? -4 : 0;
    const nextMgrRep = Math.max(55, Math.min(99, managerReputation + repDelta));

    // Check if Board sacks the manager (finished Bottom 3 OR managerSupport <= 25)!
    const sackedReason =
      userRank > standings.length - 3
        ? `Ban lãnh đạo ${nextClubs[userClubId]?.name} quyết định chấm dứt hợp đồng sau khi đội xếp hạng #${userRank}/${standings.length} (nhóm xuống hạng). Hãy chọn bến đỗ mới để phục hận!`
        : managerSupport <= 25
        ? `Phòng thay đồ mất hoàn toàn niềm tin (${managerSupport}%). Ban lãnh đạo quyết định sa thải bạn — hãy chọn CLB mới trên Thị trường HLV!`
        : null;

    const awardNews: NewsItem = {
      id: `news_awards_${seasonYear}`,
      week: 1,
      title: `QUẢ BÓNG VÀNG ${seasonYear}/${String(seasonYear + 1).slice(-2)}: ${awards.ballonDor.playerName} (${awards.ballonDor.clubName})!`,
      body: `Quả Bóng Vàng: ${awards.ballonDor.playerName} (${awards.ballonDor.goals}B, ${awards.ballonDor.assists}KT, TB ${awards.ballonDor.avgRating}) • Chiếc Giày Vàng: ${awards.goldenBoot.playerName} (${awards.goldenBoot.goals} bàn) • Vua Kiến tạo: ${awards.topPlaymaker.playerName} (${awards.topPlaymaker.assists} KT) • Cậu Bé Vàng U21: ${awards.goldenBoy.playerName} (${awards.goldenBoy.age}t).`,
      category: 'season',
    };

    // Automatically return all loaned-out players at end of season!
    const returnedNames: string[] = [];
    for (const p of Object.values(nextPlayers)) {
      if (p.loanInfo) {
        const parent = nextClubs[p.loanInfo.parentClubId];
        if (parent) {
          if (parent.id === userClubId) {
            returnedNames.push(
              `${p.name} (${p.loanInfo.matchesPlayed} trận tại ${p.loanInfo.loanClubName}, TB ${p.loanInfo.avgRating}${p.loanInfo.caGainedOnLoan > 0 ? `, +${p.loanInfo.caGainedOnLoan} CA` : ''})`
            );
          }
          p.clubId = parent.id;
          p.clubName = parent.name;
          p.leagueId = parent.leagueId;
        }
        p.loanInfo = null;
      }
      p.recentGrowth = {};
    }
    const loanReturnNews: NewsItem[] =
      returnedNames.length > 0
        ? [
            {
              id: `news_loan_ret_${seasonYear + 1}`,
              week: 1,
              title: `Các cầu thủ cho mượn trở về hội quân (${returnedNames.length} cầu thủ)`,
              body: returnedNames.join(' • '),
              category: 'tactics',
            },
          ]
        : [];

    const nextTrophies = [...trophies];
    if (standings[0]) {
      nextTrophies.push({
        seasonYear,
        competitionName: league.name,
        clubId: standings[0].clubId,
        clubName: standings[0].clubName,
      });
    }
    const otherWorldChamps = collectWorldLeagueChampions(
      seasonYear,
      activeLeagueId,
      leagues,
      nextClubs,
      get().worldFixturesByLeague
    );
    nextTrophies.push(...otherWorldChamps);

    const nextWorldFixtures = generateAllWorldFixtures(leagues, nextClubs);
    const newFixtures =
      nextWorldFixtures[activeLeagueId] ??
      generateLeagueFixtures(
        activeLeagueId,
        leagueClubs.map((c) => c.id)
      );
    nextWorldFixtures[activeLeagueId] = newFixtures;
    const { ucl, uel, domesticCup } = generateSeasonCups(
      seasonYear + 1,
      activeLeagueId,
      league.name,
      userClubId,
      nextClubs
    );
    const seasonNet = seasonRevenueEur - seasonExpenseEur;
    const nextFfpHistory = [...ffpNetHistory.slice(-2), seasonNet];
    const rolling3YearNet = nextFfpHistory.reduce((a, b) => a + b, 0);
    const ffpBreached = rolling3YearNet < -30_000_000;
    const nextPointsDeductions: Record<string, number> = ffpBreached ? { [userClubId]: 6 } : {};
    const ffpNews: NewsItem[] = ffpBreached
      ? [
          {
            id: `news_ffp_ban_${seasonYear + 1}`,
            week: 1,
            title: `ÁN PHẠT FFP / PSR: Trừ 6 điểm & Cấm chuyển nhượng Hè!`,
            body: `Tổng lỗ 3 mùa liên tiếp đạt €${(rolling3YearNet / 1_000_000).toFixed(1)}M (vượt ngưỡng -€30.0M). BTC áp phạt trừ 6 điểm khởi đầu mùa giải ${seasonYear + 1}/${String(seasonYear + 2).slice(-2)} và cấm mua cầu thủ trong kỳ chuyển nhượng Hè (Tuần 1–4).`,
            category: 'finance',
          },
        ]
      : [];

    set({
      clubsById: nextClubs,
      playersById: nextPlayers,
      youthAcademy: get().youthAcademy.map((y) => ({
        ...y,
        age: Math.min(19, y.age + 1),
      })),
      seasonYear: seasonYear + 1,
      currentWeek: 1,
      maxWeeks: Math.max(...newFixtures.map((f) => f.week)),
      fixtures: newFixtures,
      worldFixturesByLeague: nextWorldFixtures,
      ucl,
      uel,
      domesticCup,
      trophies: nextTrophies,
      seasonAwards: [awards, ...seasonAwards],
      managerReputation: nextMgrRep,
      sackedReason,
      pressConferenceBonus: null,
      scoutsUsedThisWeek: 0,
      ffpNetHistory: nextFfpHistory,
      pointsDeductions: nextPointsDeductions,
      ffpTransferBanActive: ffpBreached,
      seasonRevenueEur: Math.round((nextClubs[userClubId]?.reputation ?? 75) * 280_000),
      seasonExpenseEur: 0,
      liveSession: null,
      liveUserSide: null,
      liveMatchContext: null,
      activeTab: sackedReason ? 'staff' : 'overview',
      news: [
        ...(relegationNews ? [relegationNews] : []),
        awardNews,
        ...ffpNews,
        ...loanReturnNews,
        summaryNews,
        ...news,
      ].slice(0, 60),
    });
    void get().saveGame();
  },
});
