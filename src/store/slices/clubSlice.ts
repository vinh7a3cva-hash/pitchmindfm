import type { NewsItem, Player, StaffSlot, Tactics } from '../../types/game';

/** Copy-on-write helper: clones ONLY the 1 target player instead of deep-cloning all 6,296 players (~99.9% less RAM!). */
function cloneOnePlayer(playersById: Record<string, Player>, playerId: string): Record<string, Player> {
  const target = playersById[playerId];
  if (!target) return playersById;
  return { ...playersById, [playerId]: structuredClone(target) };
}

/** Copy-on-write helper: clones ONLY players belonging to a single club (~25 players instead of 6,296). */
function cloneClubSquad(playersById: Record<string, Player>, clubId: string): Record<string, Player> {
  const next = { ...playersById };
  for (const [pid, p] of Object.entries(playersById)) {
    if (p.clubId === clubId) next[pid] = structuredClone(p);
  }
  return next;
}
import { generateSeasonCups } from '../../engine/cupEngine';
import { getDefaultTrackForPlayer } from '../../engine/developmentEngine';
import {
  convertAcademyToSeniorPlayer,
  generateYouthIntakeBatch,
} from '../../engine/youthAcademyEngine';
import { autoPickTactics, FORMATIONS } from '../../engine/formations';
import { generateLeagueFixtures } from '../../engine/seasonEngine';
import { getLoanAvailability, type TransferRecord } from '../../engine/transferEngine';
import { generateAllWorldFixtures } from '../../engine/worldLeagueEngine';
import type { PressConferenceBonus } from '../../engine/rivalryEngine';
import { sanitizeNumber } from '../../security/saveSecurity';
import type { GameStore, StoreSlice } from './types';

export type ClubSlice = Pick<
  GameStore,
  | 'submitPressConference'
  | 'setTrainingFocus'
  | 'assignIndividualTraitTraining'
  | 'assignSkillTraining'
  | 'assignPositionTraining'
  | 'runYouthIntake'
  | 'setYouthAcademyMentor'
  | 'setYouthAcademyFocus'
  | 'promoteYouthPlayer'
  | 'releaseYouthPlayer'
  | 'loanOutPlayer'
  | 'recallLoanedPlayer'
  | 'loanInPlayer'
  | 'renewPlayerContract'
  | 'respondToIncomingBid'
  | 'holdTeamMeeting'
  | 'applyTeamTalk'
  | 'upgradeStaffRole'
  | 'upgradeFacility'
  | 'scoutPlayer'
  | 'switchUserClub'
  | 'completeUserPurchase'
  | 'sellUserPlayer'
  | 'adjustBudgetSlider'
>;

export const createClubSlice: StoreSlice<ClubSlice> = (set, get) => ({
  submitPressConference: (option, fixtureKey) => {
    const { userClubId, currentWeek, playersById, managerSupport, news } = get();
    if (!userClubId) return;
    const nextPlayers = cloneClubSquad(playersById, userClubId);
    for (const p of Object.values(nextPlayers)) {
      if (p.clubId === userClubId) {
        p.morale = Math.max(25, Math.min(100, (p.morale ?? 78) + option.moraleDelta));
      }
    }
    const bonus: PressConferenceBonus = {
      week: currentWeek,
      fixtureKey,
      stance: option.id,
      headline: option.label,
      userBonusDelta: option.userBonusDelta,
      oppBonusDelta: option.oppBonusDelta,
      moraleDelta: option.moraleDelta,
      foulBoost: option.foulBoost,
      repDeltaOnWin: option.repDeltaOnWin,
    };
    const pressNews: NewsItem = {
      id: `news_press_${currentWeek}_${Date.now()}`,
      week: currentWeek,
      title: `Họp báo trước trận: "${option.label}"`,
      body: `${option.quote} — Hiệu ứng trận đấu: ${option.effectSummary}.`,
      category: 'tactics',
    };
    set({
      playersById: nextPlayers,
      pressConferenceBonus: bonus,
      managerSupport: Math.min(100, managerSupport + (option.id === 'rally_fans' ? 2 : 1)),
      news: [pressNews, ...news].slice(0, 60),
    });
    void get().saveGame();
  },

  setTrainingFocus: (focus) => set({ trainingFocus: focus }),

  assignIndividualTraitTraining: (playerId, targetTrait) => {
    const { individualTraining } = get();
    const filtered = individualTraining.filter((t) => t.playerId !== playerId);
    if (!targetTrait) {
      set({ individualTraining: filtered });
      return;
    }
    set({
      individualTraining: [
        ...filtered,
        { playerId, targetTrait, weeksCompleted: 0, weeksRequired: 4 },
      ],
    });
  },

  assignSkillTraining: (playerId, trackId) => {
    const { skillTrainingPlans } = get();
    const filtered = skillTrainingPlans.filter((p) => p.playerId !== playerId);
    if (!trackId) {
      set({ skillTrainingPlans: filtered });
      return;
    }
    const existing = skillTrainingPlans.find((p) => p.playerId === playerId);
    set({
      skillTrainingPlans: [
        ...filtered,
        {
          playerId,
          trackId,
          xp: existing && existing.trackId === trackId ? existing.xp : 0,
          levelsGained: existing?.levelsGained ?? 0,
          lastLeveledAttr: existing?.lastLeveledAttr,
        },
      ],
    });
    void get().saveGame();
  },

  assignPositionTraining: (playerId, targetPosition) => {
    const { positionTrainingPlans, playersById, facilities } = get();
    const filtered = positionTrainingPlans.filter((p) => p.playerId !== playerId);
    if (!targetPosition) {
      set({ positionTrainingPlans: filtered });
      void get().saveGame();
      return;
    }
    const p = playersById[playerId];
    if (!p || p.positionGroup === 'GK') return;
    const normalized = targetPosition.toUpperCase();
    const known = [p.position, ...(p.secondaryPositions ?? [])].map((x) => x.toUpperCase());
    if (known.includes(normalized)) return;
    const weeksRequired = facilities.trainingLevel >= 4 ? 4 : 5;
    set({
      positionTrainingPlans: [
        ...filtered,
        {
          playerId,
          targetPosition: normalized,
          weeksCompleted: 0,
          weeksRequired,
        },
      ],
    });
    void get().saveGame();
  },

  runYouthIntake: () => {
    const { userClubId, clubsById, facilities, currentWeek, lastYouthIntakeWeek, youthAcademy, news } = get();
    if (!userClubId) return { ok: false, message: 'Chưa chọn CLB.' };
    const club = clubsById[userClubId];
    if (!club) return { ok: false, message: 'Không tìm thấy CLB.' };

    const cooldown = 10;
    if (youthAcademy.length > 0 && currentWeek - lastYouthIntakeWeek < cooldown) {
      const wait = cooldown - (currentWeek - lastYouthIntakeWeek);
      return {
        ok: false,
        message: `Đợt tuyển sinh Học viện tiếp theo sẽ mở sau ${wait} tuần nữa.`,
      };
    }

    const maxSlots = 14;
    const freeSlots = maxSlots - youthAcademy.length;
    if (freeSlots <= 0) {
      return {
        ok: false,
        message: `Học viện đã kín ${maxSlots}/${maxSlots} suất! Hãy đôn cầu thủ lên đội một hoặc thanh lý bớt.`,
      };
    }

    const batchSize = Math.min(freeSlots, facilities.youthLevel >= 4 ? 6 : 5);
    const intake = generateYouthIntakeBatch(club, facilities.youthLevel, currentWeek, batchSize);
    const best = intake[0];
    const newsItem: NewsItem = {
      id: `news_ya_intake_${currentWeek}_${Date.now()}`,
      week: currentWeek,
      title: `Tuyển sinh Học viện Trẻ: ${intake.length} tài năng U18 gia nhập lò ${club.name}!`,
      body: `Nổi bật nhất khóa này là ${best.name} (${best.age} tuổi, ${best.position}, tiềm năng ${best.potentialStars}★ — CA ${best.ca}/PA ${best.pa}). Hãy vào Học viện Trẻ để gán Đàn anh kèm cặp!`,
      category: 'tactics',
    };

    set({
      youthAcademy: [...intake, ...youthAcademy],
      lastYouthIntakeWeek: currentWeek,
      news: [newsItem, ...news].slice(0, 60),
    });
    void get().saveGame();
    return {
      ok: true,
      message: `Tuyển sinh thành công ${intake.length} cầu thủ trẻ! Nổi bật: ${best.name} (${best.potentialStars}★, PA ${best.pa}).`,
    };
  },

  setYouthAcademyMentor: (youthId, seniorPlayerId) => {
    const { youthAcademy } = get();
    set({
      youthAcademy: youthAcademy.map((y) =>
        y.id === youthId ? { ...y, mentorPlayerId: seniorPlayerId } : y
      ),
    });
    void get().saveGame();
  },

  setYouthAcademyFocus: (youthId, focus) => {
    const { youthAcademy } = get();
    set({
      youthAcademy: youthAcademy.map((y) =>
        y.id === youthId ? { ...y, trainingFocus: focus } : y
      ),
    });
    void get().saveGame();
  },

  promoteYouthPlayer: (youthId) => {
    const { userClubId, clubsById, playersById, youthAcademy, seasonYear, currentWeek, news } = get();
    if (!userClubId) return { ok: false, message: 'Chưa chọn CLB.' };
    const club = clubsById[userClubId];
    const yp = youthAcademy.find((y) => y.id === youthId);
    if (!club || !yp) return { ok: false, message: 'Không tìm thấy học viên.' };

    const mentor = yp.mentorPlayerId ? playersById[yp.mentorPlayerId] : undefined;
    const promoted = convertAcademyToSeniorPlayer(yp, club, seasonYear, mentor);
    const nextPlayers = { ...playersById, [promoted.id]: promoted };

    const newsItem: NewsItem = {
      id: `news_ya_promote_${currentWeek}_${promoted.id}`,
      week: currentWeek,
      title: `Đôn lên Đội một: ${promoted.name} (${promoted.age}t, ${promoted.position}) ký hợp đồng chuyên nghiệp!`,
      body: `Sản phẩm từ lò đào tạo ${club.name} chính thức lên đội một (CA ${promoted.ca} / PA ${promoted.pa}, lương €${Math.round(promoted.weeklyWageEur / 1000)}K/tuần)${mentor && promoted.traits.length > 0 ? ` và kế thừa kỹ năng "${promoted.traits[0]}" từ đàn anh ${mentor.name}!` : '.'}`,
      category: 'tactics',
    };

    set({
      playersById: nextPlayers,
      youthAcademy: youthAcademy.filter((y) => y.id !== youthId),
      news: [newsItem, ...news].slice(0, 60),
    });
    void get().saveGame();
    return {
      ok: true,
      message: `Đã đôn ${promoted.name} (${promoted.position}, CA ${promoted.ca}/PA ${promoted.pa}) lên đội một thành công!`,
    };
  },

  releaseYouthPlayer: (youthId) => {
    const { youthAcademy } = get();
    set({ youthAcademy: youthAcademy.filter((y) => y.id !== youthId) });
    void get().saveGame();
  },

  loanOutPlayer: (playerId, targetClubId, wageSharePct) => {
    const {
      userClubId,
      currentWeek,
      seasonYear,
      clubsById,
      playersById,
      tacticsByClub,
      skillTrainingPlans,
      news,
    } = get();
    if (!userClubId) return;
    const nextPlayers = cloneOnePlayer(playersById, playerId);
    const player = nextPlayers[playerId];
    const parentClub = clubsById[userClubId];
    const destClub = clubsById[targetClubId];
    if (!player || !parentClub || !destClub || player.clubId !== userClubId) return;

    player.clubId = destClub.id;
    player.clubName = destClub.name;
    player.leagueId = destClub.leagueId;
    player.morale = Math.min(100, (player.morale ?? 75) + 8);
    player.loanInfo = {
      parentClubId: parentClub.id,
      parentClubName: parentClub.name,
      loanClubId: destClub.id,
      loanClubName: destClub.name,
      wageSharePct,
      startWeek: currentWeek,
      endSeasonYear: seasonYear,
      matchesPlayed: 0,
      goals: 0,
      assists: 0,
      avgRating: 6.7,
      caGainedOnLoan: 0,
    };

    // Ensure a skill plan exists so loanee accelerates development visibly
    const nextSkillPlans = [...skillTrainingPlans];
    if (!nextSkillPlans.some((sp) => sp.playerId === player.id)) {
      nextSkillPlans.push({
        playerId: player.id,
        trackId: getDefaultTrackForPlayer(player),
        xp: 0,
        levelsGained: 0,
      });
    }

    // Refresh user lineup if loaned player was in startingXI or bench
    const curTac = tacticsByClub[userClubId];
    let nextTactics = tacticsByClub;
    if (
      curTac &&
      (curTac.startingXI.some((s) => s.playerId === playerId) || curTac.substitutes.includes(playerId))
    ) {
      const remainingSquad = Object.values(nextPlayers).filter((p) => p.clubId === userClubId);
      const rebuilt = autoPickTactics(remainingSquad, curTac.formationId, curTac.styleId);
      rebuilt.instructions = structuredClone(curTac.instructions);
      rebuilt.setPieces = curTac.setPieces;
      nextTactics = { ...tacticsByClub, [userClubId]: rebuilt };
    }

    const newsItem: NewsItem = {
      id: `news_loan_out_${currentWeek}_${player.id}`,
      week: currentWeek,
      title: `Cho mượn tài năng trẻ: ${player.name} gia nhập ${destClub.name}`,
      body: `${player.name} (${player.age} tuổi, CA ${player.ca}/${player.pa}) chuyển sang ${destClub.name} theo dạng cho mượn đến hết mùa (đối tác trả ${wageSharePct}% lương) để tích lũy kinh nghiệm và tăng tốc phát triển kỹ năng.`,
      category: 'finance',
    };

    set({
      playersById: nextPlayers,
      tacticsByClub: nextTactics,
      skillTrainingPlans: nextSkillPlans,
      news: [newsItem, ...news].slice(0, 50),
    });
    void get().saveGame();
  },

  recallLoanedPlayer: (playerId) => {
    const { userClubId, currentWeek, clubsById, playersById, news } = get();
    if (!userClubId) return;
    const nextPlayers = cloneOnePlayer(playersById, playerId);
    const player = nextPlayers[playerId];
    const parentClub = clubsById[userClubId];
    if (!player || !parentClub || player.loanInfo?.parentClubId !== userClubId) return;

    const fromName = player.loanInfo.loanClubName;
    const gained = player.loanInfo.caGainedOnLoan;
    const apps = player.loanInfo.matchesPlayed;
    player.clubId = parentClub.id;
    player.clubName = parentClub.name;
    player.leagueId = parentClub.leagueId;
    player.loanInfo = null;

    const newsItem: NewsItem = {
      id: `news_recall_${currentWeek}_${player.id}`,
      week: currentWeek,
      title: `Gọi về sớm: ${player.name} trở lại ${parentClub.name}`,
      body: `${player.name} đã kết thúc sớm thời gian cho mượn tại ${fromName} (${apps} trận${gained > 0 ? `, tăng +${gained} CA` : ''}) và sẵn sàng ra sân cho đội một.`,
      category: 'tactics',
    };

    set({
      playersById: nextPlayers,
      news: [newsItem, ...news].slice(0, 50),
    });
    void get().saveGame();
  },

  loanInPlayer: (playerId) => {
    const {
      userClubId,
      currentWeek,
      seasonYear,
      ffpTransferBanActive,
      clubsById,
      playersById,
      news,
    } = get();
    if (!userClubId) return { ok: false, message: 'Chưa chọn CLB.' };
    if (ffpTransferBanActive && currentWeek <= 4) {
      return { ok: false, message: 'CLB đang chịu án cấm chuyển nhượng Hè do vi phạm FFP!' };
    }
    const nextClubs = structuredClone(clubsById);
    const nextPlayers = cloneOnePlayer(playersById, playerId);
    const buyer = nextClubs[userClubId];
    const player = nextPlayers[playerId];
    if (!buyer || !player || !player.clubId || player.clubId === userClubId) {
      return { ok: false, message: 'Cầu thủ không thuộc diện có thể mượn.' };
    }
    if (player.loanInfo) {
      return { ok: false, message: 'Cầu thủ này đang trong hợp đồng cho mượn.' };
    }
    const parentClub = nextClubs[player.clubId];
    if (!parentClub) return { ok: false, message: 'Không tìm thấy CLB chủ quản.' };

    const parentSquad = Object.values(nextPlayers).filter((p) => p.clubId === parentClub.id);
    const loanCheck = getLoanAvailability(player, parentClub, parentSquad);
    if (!loanCheck.available) {
      return { ok: false, message: loanCheck.reason };
    }

    if (player.ca > buyer.avgOvrTop11 + 5) {
      return { ok: false, message: `${player.clubName} từ chối cho mượn cầu thủ quá đẳng cấp so với vị thế hiện tại.` };
    }

    const loanFee =
      player.marketValueEur < 3_000_000
        ? 0
        : Math.min(3_000_000, Math.round((player.marketValueEur * 0.06) / 100_000) * 100_000);
    if (buyer.transferBudgetEur < loanFee) {
      return {
        ok: false,
        message: `Không đủ ngân sách chuyển nhượng (cần phí mượn €${(loanFee / 1_000_000).toFixed(1)}M).`,
      };
    }

    buyer.transferBudgetEur -= loanFee;
    buyer.balanceEur -= loanFee;
    parentClub.balanceEur += loanFee;

    player.loanInfo = {
      parentClubId: parentClub.id,
      parentClubName: parentClub.name,
      loanClubId: buyer.id,
      loanClubName: buyer.name,
      wageSharePct: 75,
      startWeek: currentWeek,
      endSeasonYear: seasonYear,
      matchesPlayed: 0,
      goals: 0,
      assists: 0,
      avgRating: 6.7,
      caGainedOnLoan: 0,
    };
    player.clubId = buyer.id;
    player.clubName = buyer.name;
    player.leagueId = buyer.leagueId;
    player.morale = 86;

    const newsItem: NewsItem = {
      id: `news_loan_in_${currentWeek}_${player.id}`,
      week: currentWeek,
      title: `Mượn cầu thủ thành công: ${player.name} gia nhập ${buyer.name}!`,
      body: `${buyer.name} mượn ${player.name} (${player.position}, CA ${player.ca}) từ ${parentClub.name} đến hết mùa với phí €${(loanFee / 1_000_000).toFixed(1)}M (gánh 75% lương).`,
      category: 'finance',
    };

    set({
      clubsById: nextClubs,
      playersById: nextPlayers,
      news: [newsItem, ...news].slice(0, 50),
    });
    void get().saveGame();
    return { ok: true, message: `Đã mượn thành công ${player.name} đến hết mùa!` };
  },

  renewPlayerContract: (playerId, newWeeklyWageEur, years) => {
    const { userClubId, currentWeek, seasonYear, playersById, news } = get();
    if (!userClubId) return { ok: false, message: 'Chưa chọn CLB.' };
    const nextPlayers = cloneOnePlayer(playersById, playerId);
    const player = nextPlayers[playerId];
    if (!player || player.clubId !== userClubId) {
      return { ok: false, message: 'Cầu thủ không thuộc đội hình của bạn.' };
    }
    if (player.loanInfo) {
      return { ok: false, message: 'Không thể gia hạn với cầu thủ đang đi mượn từ CLB khác.' };
    }
    const loyalty = player.hiddenAttributes?.loyalty ?? 12;
    const loyaltyDisc = loyalty >= 15 ? 0.92 : loyalty <= 8 ? 1.12 : 1.0;
    const minWage = Math.round((Math.max(player.weeklyWageEur * 1.04, 8_000) * loyaltyDisc) / 500) * 500;
    if (newWeeklyWageEur < minWage) {
      return {
        ok: false,
        message: `${player.name} từ chối gia hạn — người đại diện yêu cầu tối thiểu €${Math.round(minWage / 1000)}K/tuần.`,
      };
    }

    const newUntil = Math.max(seasonYear + years, player.contractUntilYear + 1);
    player.weeklyWageEur = newWeeklyWageEur;
    player.contractUntilYear = newUntil;
    player.releaseClauseEur = Math.max(player.releaseClauseEur, Math.round(player.marketValueEur * 1.65));
    player.morale = Math.min(100, (player.morale ?? 78) + 10);

    const newsItem: NewsItem = {
      id: `news_renew_${currentWeek}_${player.id}`,
      week: currentWeek,
      title: `Gia hạn hợp đồng: ${player.name} gắn bó đến năm ${newUntil}`,
      body: `${player.name} đã ký hợp đồng mới với mức lương €${Math.round(newWeeklyWageEur / 1000)}K/tuần, tinh thần tăng lên ${player.morale}%.`,
      category: 'finance',
    };

    set({
      playersById: nextPlayers,
      news: [newsItem, ...news].slice(0, 50),
    });
    void get().saveGame();
    return { ok: true, message: `Gia hạn thành công với ${player.name} đến năm ${newUntil}!` };
  },

  respondToIncomingBid: (bidId, action) => {
    const {
      userClubId,
      currentWeek,
      seasonYear,
      incomingBids,
      clubsById,
      playersById,
      tacticsByClub,
      transferHistory,
      news,
    } = get();
    if (!userClubId) return { ok: false, message: 'Chưa chọn CLB.' };
    const bid = incomingBids.find((b) => b.id === bidId && b.status === 'pending');
    if (!bid) return { ok: false, message: 'Lời hỏi mua không còn hiệu lực.' };

    if (action === 'reject') {
      set({
        incomingBids: incomingBids.map((b) => (b.id === bidId ? { ...b, status: 'rejected' } : b)),
      });
      void get().saveGame();
      return { ok: true, message: `Đã từ chối đề nghị của ${bid.buyerClubName} dành cho ${bid.playerName}.` };
    }

    if (action === 'counter') {
      if (bid.countered) {
        return { ok: false, message: 'Bạn đã mặc cả đề nghị này rồi — hãy Chấp nhận hoặc Từ chối.' };
      }
      const higherFee = Math.round((bid.offerFeeEur * 1.15) / 100_000) * 100_000;
      const buyerClub = clubsById[bid.buyerClubId];
      const acceptedCounter = buyerClub && buyerClub.transferBudgetEur >= higherFee && Math.random() < 0.6;
      if (acceptedCounter) {
        set({
          incomingBids: incomingBids.map((b) =>
            b.id === bidId ? { ...b, offerFeeEur: higherFee, countered: true } : b
          ),
        });
        void get().saveGame();
        return {
          ok: true,
          message: `${bid.buyerClubName} ĐỒNG Ý nâng giá lên €${(higherFee / 1_000_000).toFixed(1)}M! Bấm Chấp nhận để chốt bán.`,
        };
      }
      set({
        incomingBids: incomingBids.map((b) => (b.id === bidId ? { ...b, status: 'rejected' } : b)),
      });
      void get().saveGame();
      return {
        ok: false,
        message: `${bid.buyerClubName} cho rằng mức €${(higherFee / 1_000_000).toFixed(1)}M quá cao và đã rút lui!`,
      };
    }

    const nextClubs = structuredClone(clubsById);
    const nextPlayers = cloneOnePlayer(playersById, bid.playerId);
    const seller = nextClubs[userClubId];
    const buyer = nextClubs[bid.buyerClubId];
    const player = nextPlayers[bid.playerId];
    if (!seller || !buyer || !player || player.clubId !== userClubId) {
      set({
        incomingBids: incomingBids.map((b) => (b.id === bidId ? { ...b, status: 'rejected' } : b)),
      });
      return { ok: false, message: 'Cầu thủ không còn thuộc đội hình.' };
    }

    const fee = bid.offerFeeEur;
    seller.balanceEur += fee;
    seller.transferBudgetEur += Math.round(fee * 0.85);
    buyer.balanceEur -= fee;
    buyer.transferBudgetEur = Math.max(0, buyer.transferBudgetEur - fee);

    player.clubId = buyer.id;
    player.clubName = buyer.name;
    player.leagueId = buyer.leagueId;
    player.contractUntilYear = seasonYear + 4;

    const cPlayers = Object.values(nextPlayers).filter((p) => p.clubId === userClubId);
    const curTac = tacticsByClub[userClubId];
    const refreshedTac = autoPickTactics(
      cPlayers,
      curTac?.formationId ?? '4-3-3 DM Wide',
      curTac?.styleId ?? 'gegenpress'
    );
    if (curTac) {
      refreshedTac.instructions = structuredClone(curTac.instructions);
      refreshedTac.setPieces = curTac.setPieces;
    }

    const rec: TransferRecord = {
      id: `tr_bid_${seasonYear}_w${currentWeek}_${player.id}`,
      week: currentWeek,
      seasonYear,
      playerId: player.id,
      playerName: player.name,
      fromClubId: seller.id,
      fromClubName: seller.name,
      toClubId: buyer.id,
      toClubName: buyer.name,
      feeEur: fee,
      weeklyWageEur: player.weeklyWageEur,
    };

    const newsItem: NewsItem = {
      id: `news_sold_${rec.id}`,
      week: currentWeek,
      title: `Chốt bán ngôi sao: ${player.name} → ${buyer.name} (€${(fee / 1_000_000).toFixed(1)}M)`,
      body: `${seller.name} chấp nhận lời hỏi mua từ ${buyer.name}, thu về €${(fee / 1_000_000).toFixed(1)}M (85% bổ sung thẳng vào ngân sách chuyển nhượng).`,
      category: 'finance',
    };

    set({
      clubsById: nextClubs,
      playersById: nextPlayers,
      tacticsByClub: { ...tacticsByClub, [userClubId]: refreshedTac },
      incomingBids: incomingBids.map((b) =>
        b.id === bidId
          ? { ...b, status: 'accepted' }
          : b.playerId === player.id && b.status === 'pending'
          ? { ...b, status: 'rejected' }
          : b
      ),
      transferHistory: [rec, ...transferHistory].slice(0, 80),
      news: [newsItem, ...news].slice(0, 50),
    });
    void get().saveGame();
    return { ok: true, message: `Đã bán ${player.name} sang ${buyer.name} với giá €${(fee / 1_000_000).toFixed(1)}M!` };
  },

  holdTeamMeeting: (tone) => {
    const { userClubId, playersById, currentWeek, lastTeamMeetingWeek, managerSupport } = get();
    if (!userClubId) return 'Không tìm thấy CLB.';
    if (currentWeek - lastTeamMeetingWeek < 4) {
      return `Đội vừa họp gần đây. Hãy chờ thêm ${4 - (currentWeek - lastTeamMeetingWeek)} tuần nữa.`;
    }
    const nextPlayers = cloneClubSquad(playersById, userClubId);
    const squad = Object.values(nextPlayers).filter((p) => p.clubId === userClubId);
    // Dressing room leaders amplify morale ripple!
    const leaders = squad.filter((p) => p.hierarchyTier === 'team_leader');
    const avgLeaderTemp =
      leaders.length > 0
        ? leaders.reduce((s, p) => s + (p.hiddenAttributes?.dressingRoomTemperament ?? 13), 0) /
          leaders.length
        : 13;
    const leaderBonus = avgLeaderTemp >= 14 ? 4 : avgLeaderTemp <= 9 ? -4 : 0;
    const baseDelta = tone === 'praise' ? 7 : tone === 'encourage' ? 6 : 5;
    const delta = baseDelta + leaderBonus;

    for (const p of squad) {
      p.morale = Math.max(30, Math.min(100, (p.morale ?? 75) + delta));
    }
    set({
      playersById: nextPlayers,
      lastTeamMeetingWeek: currentWeek,
      managerSupport: Math.max(20, Math.min(100, managerSupport + (delta > 0 ? 4 : -3))),
    });
    return delta >= 6
      ? `Nhóm Team Leaders hưởng ứng nhiệt liệt! Tinh thần toàn đội tăng +${delta}%.`
      : `Buổi họp kết thúc ổn thỏa, tinh thần toàn đội thay đổi ${delta >= 0 ? '+' : ''}${delta}%.`;
  },

  applyTeamTalk: (phase, tone) => {
    const { liveSession, liveUserSide } = get();
    if (!liveSession || !liveUserSide) return;
    const cloned = structuredClone(liveSession);
    const dir = liveUserSide === 'home' ? 1 : -1;
    const team = cloned[liveUserSide];
    const labels = {
      inspire: 'Tin tưởng tuyệt đối vào chiến thắng',
      demand: 'Đòi hỏi sự tập trung và quyết liệt tối đa',
      calm: 'Giữ cái đầu lạnh, không chịu áp lực',
      focus: 'Tuyệt đối không được chủ quan!',
    };

    if (tone === 'inspire' || tone === 'demand') {
      cloned.momentum = Math.max(-100, Math.min(100, cloned.momentum + dir * 10));
    } else if (tone === 'focus') {
      for (const pid of Object.keys(team.mentalFatigue)) {
        team.mentalFatigue[pid] = Math.max(0, team.mentalFatigue[pid] - 12);
      }
      cloned.momentum = Math.max(-100, Math.min(100, cloned.momentum + dir * 6));
    } else if (tone === 'calm') {
      team.retaliationWindow = {};
      cloned.momentum = Math.max(-100, Math.min(100, cloned.momentum + dir * 5));
    }

    cloned.events.push({
      minute: phase === 'prematch' ? 0 : 45,
      teamId: team.club.id,
      type: 'shout',
      text: `${phase === 'prematch' ? '[Họp trước trận]' : '[Nghỉ giữa hiệp 45\']'} HLV ${team.club.name}: "${labels[tone]}"`,
      ballX: 50,
      ballY: 96,
    });
    set({ liveSession: cloned });
  },

  upgradeStaffRole: (role) => {
    const { userClubId, clubsById, staff, seasonExpenseEur } = get();
    if (!userClubId) return 'Chưa chọn CLB.';
    const club = clubsById[userClubId];
    const slot = staff.find((s) => s.role === role);
    if (!club || !slot) return 'Không tìm thấy vị trí.';
    if (slot.stars >= 5) return 'Vị trí này đã đạt đẳng cấp tối đa 5 sao!';
    const cost = slot.stars * 2_500_000;
    if (club.balanceEur < cost) return `Không đủ quỹ CLB (cần €${(cost / 1_000_000).toFixed(1)}M).`;

    const nextClubs = structuredClone(clubsById);
    nextClubs[userClubId].balanceEur -= cost;
    const eliteNames: Record<StaffSlot['role'], string[]> = {
      assistant: ['Pepijn Lijnders', 'Juanma Lillo', 'Davide Ancelotti'],
      fitness: ['Antonio Pintus', 'Andreas Kornmayer', 'Lorenzo Buenaventura'],
      set_piece: ['Nicolas Jover', 'Austin MacPhee', 'Bernardo Cueva'],
      scout: ['Juni Calafat', 'Luis Campos', 'Monchi'],
      physio: ['Dr. Hans-Wilhelm Müller', 'Dr. Gary O\'Driscoll', 'Dr. Ricard Pruna'],
    };
    const nextStars = slot.stars + 1;
    const nextStaff = staff.map((s) =>
      s.role === role
        ? {
            ...s,
            stars: nextStars,
            name: eliteNames[role][Math.min(2, nextStars - 3)] ?? s.name,
            weeklyWageEur: Math.round(s.weeklyWageEur * 1.45),
          }
        : s
    );
    set({
      clubsById: nextClubs,
      staff: nextStaff,
      seasonExpenseEur: seasonExpenseEur + cost,
    });
    void get().saveGame();
    return `Đã chiêu mộ ${nextStaff.find((s) => s.role === role)?.name} (${nextStars}★) với phí €${(cost / 1_000_000).toFixed(1)}M!`;
  },

  upgradeFacility: (kind) => {
    const { userClubId, clubsById, facilities, seasonExpenseEur } = get();
    if (!userClubId) return 'Chưa chọn CLB.';
    const club = clubsById[userClubId];
    const curLevel = facilities[kind];
    if (!club || curLevel >= 5) return 'Cơ sở vật chất đã đạt cấp tối đa (Cấp 5)!';
    const cost = curLevel * 12_000_000;
    if (club.balanceEur < cost) return `Không đủ quỹ CLB (cần €${(cost / 1_000_000).toFixed(1)}M).`;

    const nextClubs = structuredClone(clubsById);
    nextClubs[userClubId].balanceEur -= cost;
    if (kind === 'stadiumLevel') {
      nextClubs[userClubId].stadiumSeats += 8000;
    }
    const nextFac = { ...facilities, [kind]: curLevel + 1 };
    set({
      clubsById: nextClubs,
      facilities: nextFac,
      seasonExpenseEur: seasonExpenseEur + cost,
    });
    void get().saveGame();
    return kind === 'stadiumLevel'
      ? `Đã mở rộng sân vận động lên Cấp ${curLevel + 1} (+8.000 chỗ ngồi)!`
      : `Đã nâng cấp thành công lên Cấp ${curLevel + 1}!`;
  },

  scoutPlayer: (playerId) => {
    const { staff, scoutedPlayerIds, scoutsUsedThisWeek, playersById } = get();
    const p = playersById[playerId];
    if (!p) return { ok: false, message: 'Không tìm thấy cầu thủ.' };
    if (scoutedPlayerIds.includes(playerId)) {
      return { ok: true, message: `Đã Check đầy đủ chỉ số của ${p.name}.` };
    }
    const scoutStars = staff.find((s) => s.role === 'scout')?.stars ?? 3;
    const weeklyQuota = scoutStars * 2 + 1; // 3★=7, 4★=9, 5★=11 checks/week
    if (scoutsUsedThisWeek >= weeklyQuota) {
      return {
        ok: false,
        message: `Đã hết ${weeklyQuota} lượt Check tuần này (Nâng cấp Chief Scout để tăng số lượt Check/tuần!).`,
      };
    }
    set({
      scoutedPlayerIds: [...scoutedPlayerIds, playerId],
      scoutsUsedThisWeek: scoutsUsedThisWeek + 1,
    });
    void get().saveGame();
    return {
      ok: true,
      message: `Đã Check xong ${p.name} — CA ${p.ca} / PA ${p.pa} (Mở khóa toàn bộ chỉ số ẩn!).`,
    };
  },

  switchUserClub: (newClubId) => {
    const {
      leagues,
      clubsById,
      playersById,
      managersById,
      seasonYear,
      trophies,
      seasonAwards,
      managerReputation,
      scoutedPlayerIds,
      fogOfWarEnabled,
      news,
    } = get();
    const newClub = clubsById[newClubId];
    if (!newClub) return;

    const worldFixturesByLeague = generateAllWorldFixtures(leagues, clubsById);
    const leagueClubs = Object.values(clubsById).filter((c) => c.leagueId === newClub.leagueId);
    const fixtures =
      worldFixturesByLeague[newClub.leagueId] ??
      generateLeagueFixtures(
        newClub.leagueId,
        leagueClubs.map((c) => c.id)
      );
    worldFixturesByLeague[newClub.leagueId] = fixtures;
    const maxWeeks = Math.max(...fixtures.map((f) => f.week));

    const tacticsByClub: Record<string, Tactics> = {};
    for (const c of leagueClubs) {
      const cPlayers = Object.values(playersById).filter((p) => p.clubId === c.id);
      const mgr = c.coachId ? managersById[c.coachId] : undefined;
      const prefForm = mgr?.tacticalProfile.preferredFormation ?? '4-3-3 DM Wide';
      const validForm = FORMATIONS.some((f) => f.id === prefForm) ? prefForm : '4-3-3 DM Wide';
      const prefStyle = mgr?.tacticalProfile.preferredStyle ?? 'gegenpress';
      tacticsByClub[c.id] = autoPickTactics(cPlayers, validForm, prefStyle);
    }

    const { ucl, uel, domesticCup } = generateSeasonCups(
      seasonYear,
      newClub.leagueId,
      newClub.leagueName,
      newClubId,
      clubsById
    );

    const welcome: NewsItem = {
      id: `news_job_${seasonYear}_${newClubId}`,
      week: 1,
      title: `Bến đỗ mới: Bạn chính thức nhậm chức HLV trưởng ${newClub.name}!`,
      body: `Ban lãnh đạo ${newClub.name} (${newClub.leagueName}) chào đón bạn tiếp quản đội bóng với uy tín cá nhân ${managerReputation}/99. Toàn bộ danh hiệu sự nghiệp và báo cáo trinh sát cũ của bạn vẫn được giữ nguyên!`,
      category: 'season',
    };

    set({
      userClubId: newClubId,
      activeLeagueId: newClub.leagueId,
      currentWeek: 1,
      maxWeeks,
      fixtures,
      worldFixturesByLeague,
      tacticsByClub,
      ucl,
      uel,
      domesticCup,
      incomingBids: [],
      pointsDeductions: {},
      ffpTransferBanActive: false,
      sackedReason: null,
      pressConferenceBonus: null,
      managerSupport: 78,
      scoutsUsedThisWeek: 0,
      trophies,
      seasonAwards,
      managerReputation,
      scoutedPlayerIds,
      fogOfWarEnabled,
      facilities: {
        stadiumLevel: newClub.stadiumSeats >= 55000 ? 4 : newClub.stadiumSeats >= 35000 ? 3 : 2,
        trainingLevel: newClub.reputation >= 85 ? 4 : newClub.reputation >= 72 ? 3 : 2,
        youthLevel: newClub.reputation >= 85 ? 4 : 2,
      },
      seasonRevenueEur: Math.round(newClub.reputation * 280_000),
      seasonExpenseEur: 0,
      liveSession: null,
      liveUserSide: null,
      liveMatchContext: null,
      activeTab: 'overview',
      news: [welcome, ...news].slice(0, 50),
    });
    void get().saveGame();
  },

  completeUserPurchase: (playerId, feeEur, weeklyWageEur, contractYears) => {
    const {
      userClubId,
      currentWeek,
      seasonYear,
      clubsById,
      playersById,
      news,
      transferHistory,
    } = get();
    if (!userClubId) return;
    const nextClubs = structuredClone(clubsById);
    const nextPlayers = cloneOnePlayer(playersById, playerId);
    const buyer = nextClubs[userClubId];
    const player = nextPlayers[playerId];
    if (!buyer || !player) return;
    const seller = player.clubId ? nextClubs[player.clubId] : undefined;
    const prevClubName = player.clubName;

    buyer.transferBudgetEur = Math.max(0, buyer.transferBudgetEur - feeEur);
    buyer.balanceEur -= feeEur;
    if (seller) {
      seller.balanceEur += feeEur;
      seller.transferBudgetEur += Math.round(feeEur * 0.7);
    }

    player.clubId = buyer.id;
    player.clubName = buyer.name;
    player.leagueId = buyer.leagueId;
    player.weeklyWageEur = weeklyWageEur;
    player.contractUntilYear = seasonYear + contractYears;
    player.morale = 90;

    const rec: TransferRecord = {
      id: `tr_usr_${seasonYear}_w${currentWeek}_${player.id}`,
      week: currentWeek,
      seasonYear,
      playerId: player.id,
      playerName: player.name,
      fromClubId: seller?.id ?? 'free',
      fromClubName: prevClubName,
      toClubId: buyer.id,
      toClubName: buyer.name,
      feeEur,
      weeklyWageEur,
    };

    const newsItem: NewsItem = {
      id: `news_buy_${rec.id}`,
      week: currentWeek,
      title: `Tân binh cập bến: ${player.name} gia nhập ${buyer.name}!`,
      body: `Hoàn tất thương vụ ${player.name} (${player.position}, CA ${player.ca}) từ ${prevClubName} với phí €${(feeEur / 1_000_000).toFixed(1)}M, lương €${Math.round(weeklyWageEur / 1000)}K/tuần (${contractYears} năm).`,
      category: 'finance',
    };

    set({
      clubsById: nextClubs,
      playersById: nextPlayers,
      transferHistory: [rec, ...transferHistory],
      news: [newsItem, ...news].slice(0, 50),
    });
    void get().saveGame();
  },

  sellUserPlayer: (playerId) => {
    const {
      userClubId,
      currentWeek,
      seasonYear,
      clubsById,
      playersById,
      tacticsByClub,
      news,
      transferHistory,
    } = get();
    if (!userClubId) return;
    const nextClubs = structuredClone(clubsById);
    const nextPlayers = cloneOnePlayer(playersById, playerId);
    const seller = nextClubs[userClubId];
    const player = nextPlayers[playerId];
    if (!seller || !player || player.clubId !== userClubId) return;

    // Pick a realistic AI buyer randomly from matching-tier clubs that can afford the player
    const estFee = Math.round((player.marketValueEur * (0.88 + Math.random() * 0.16)) / 100_000) * 100_000;
    const allOthers = Object.values(nextClubs).filter((c) => c.id !== userClubId);
    let candidates = allOthers.filter(
      (c) =>
        c.reputation >= Math.max(45, player.ca - 10) &&
        c.reputation <= Math.min(99, player.ca + 12) &&
        (c.transferBudgetEur >= estFee * 0.45 || c.balanceEur >= estFee * 0.7)
    );
    if (candidates.length === 0) {
      candidates = allOthers.filter((c) => c.reputation >= Math.max(40, player.ca - 15));
    }
    if (candidates.length === 0) candidates = allOthers;
    const buyer = candidates[Math.floor(Math.random() * candidates.length)];
    if (!buyer) return;

    const fee = Math.max(200_000, estFee);
    seller.balanceEur += fee;
    seller.transferBudgetEur += Math.round(fee * 0.85);
    buyer.balanceEur -= fee;

    player.clubId = buyer.id;
    player.clubName = buyer.name;
    player.leagueId = buyer.leagueId;

    // Refresh user lineup if sold starter
    const cPlayers = Object.values(nextPlayers).filter((p) => p.clubId === userClubId);
    const curTac = tacticsByClub[userClubId];
    const refreshedTac = autoPickTactics(
      cPlayers,
      curTac?.formationId ?? '4-3-3 DM Wide',
      curTac?.styleId ?? 'gegenpress'
    );

    const rec: TransferRecord = {
      id: `tr_sell_${seasonYear}_w${currentWeek}_${player.id}`,
      week: currentWeek,
      seasonYear,
      playerId: player.id,
      playerName: player.name,
      fromClubId: seller.id,
      fromClubName: seller.name,
      toClubId: buyer.id,
      toClubName: buyer.name,
      feeEur: fee,
      weeklyWageEur: player.weeklyWageEur,
    };

    set({
      clubsById: nextClubs,
      playersById: nextPlayers,
      tacticsByClub: { ...tacticsByClub, [userClubId]: refreshedTac },
      transferHistory: [rec, ...transferHistory],
      news: [
        {
          id: `news_sell_${rec.id}`,
          week: currentWeek,
          title: `Bán cầu thủ: ${player.name} chuyển tới ${buyer.name}`,
          body: `${seller.name} thu về €${(fee / 1_000_000).toFixed(1)}M từ thương vụ bán ${player.name} (85% được cộng thẳng vào ngân sách chuyển nhượng).`,
          category: 'finance' as const,
        },
        ...news,
      ].slice(0, 50),
    });
    void get().saveGame();
  },

  adjustBudgetSlider: (transferDeltaEur) => {
    const { userClubId, clubsById } = get();
    if (!userClubId) return;
    const nextClubs = structuredClone(clubsById);
    const club = nextClubs[userClubId];
    if (!club) return;
    // 1M TransferBudget <-> 20K/week WageBudget
    const wageDelta = Math.round((-transferDeltaEur / 1_000_000) * 20_000);
    if (club.transferBudgetEur + transferDeltaEur < 0) return;
    if (club.wageBudgetWeeklyEur + wageDelta < 50_000) return;
    club.transferBudgetEur += transferDeltaEur;
    club.wageBudgetWeeklyEur += wageDelta;
    set({ clubsById: nextClubs });
  },

});
