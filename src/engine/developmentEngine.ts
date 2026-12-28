import type {
  Club,
  NewsItem,
  Player,
  PlayerSkillPlan,
  PositionTrainingPlan,
  SkillTrackId,
} from '../types/game';

export const TRAINABLE_POSITIONS: { pos: string; label: string; group: string }[] = [
  { pos: 'CB', label: 'Trung vệ (CB)', group: 'Hàng thủ' },
  { pos: 'LB', label: 'Hậu vệ trái (LB)', group: 'Hàng thủ' },
  { pos: 'RB', label: 'Hậu vệ phải (RB)', group: 'Hàng thủ' },
  { pos: 'CDM', label: 'Tiền vệ phòng ngự (CDM)', group: 'Tuyến giữa' },
  { pos: 'CM', label: 'Tiền vệ trung tâm (CM)', group: 'Tuyến giữa' },
  { pos: 'CAM', label: 'Tiền vệ công (CAM)', group: 'Tuyến giữa' },
  { pos: 'LW', label: 'Tiền đạo cánh trái (LW)', group: 'Hàng công' },
  { pos: 'RW', label: 'Tiền đạo cánh phải (RW)', group: 'Hàng công' },
  { pos: 'ST', label: 'Trung phong cắm (ST)', group: 'Hàng công' },
];

export interface SkillTrackDef {
  id: SkillTrackId;
  title: string;
  shortLabel: string;
  desc: string;
  targets: {
    group: 'technical' | 'mental' | 'physical' | 'goalkeeping';
    key: string;
    label: string;
  }[];
}

export const SKILL_TRACKS: Record<SkillTrackId, SkillTrackDef> = {
  finishing_attack: {
    id: 'finishing_attack',
    title: 'Dứt điểm & Săn bàn',
    shortLabel: 'Dứt điểm',
    desc: 'Phát triển khả năng kết thúc 1 chạm, di chuyển phá bẫy việt vị và bình tĩnh đối mặt.',
    targets: [
      { group: 'technical', key: 'finishing', label: 'Dứt điểm' },
      { group: 'mental', key: 'offTheBall', label: 'Chạy chỗ' },
      { group: 'mental', key: 'composure', label: 'Bình tĩnh' },
      { group: 'technical', key: 'shotPower', label: 'Lực sút' },
    ],
  },
  playmaking_passing: {
    id: 'playmaking_passing',
    title: 'Kiến thiết & Chuyền xuyên tuyến',
    shortLabel: 'Kiến thiết',
    desc: 'Rèn chuyền ngắn, chuyền dài đổi cánh, tầm nhìn chiến thuật và khống chế bước 1.',
    targets: [
      { group: 'technical', key: 'shortPassing', label: 'Chuyền ngắn' },
      { group: 'mental', key: 'vision', label: 'Tầm nhìn' },
      { group: 'technical', key: 'longPassing', label: 'Chuyền dài' },
      { group: 'technical', key: 'firstTouch', label: 'Bước một' },
    ],
  },
  dribbling_wing: {
    id: 'dribbling_wing',
    title: 'Rê dắt 1v1 & Đánh biên',
    shortLabel: 'Rê bóng & Tạt',
    desc: 'Phát triển kỹ thuật qua người trong không gian hẹp, tạt bóng xoáy và độ linh hoạt.',
    targets: [
      { group: 'technical', key: 'dribbling', label: 'Rê bóng' },
      { group: 'technical', key: 'crossing', label: 'Tạt bóng' },
      { group: 'physical', key: 'agility', label: 'Linh hoạt' },
      { group: 'technical', key: 'curve', label: 'Độ xoáy' },
    ],
  },
  defending_positioning: {
    id: 'defending_positioning',
    title: 'Phòng ngự & Đọc tình huống',
    shortLabel: 'Phòng ngự',
    desc: 'Nâng cao khả năng tắc bóng, cắt đường chuyền Zone 14, chọn vị trí và không chiến.',
    targets: [
      { group: 'technical', key: 'standingTackle', label: 'Tắc bóng' },
      { group: 'mental', key: 'interceptions', label: 'Cắt bóng' },
      { group: 'mental', key: 'positioning', label: 'Chọn vị trí' },
      { group: 'technical', key: 'heading', label: 'Đánh đầu' },
    ],
  },
  physical_athleticism: {
    id: 'physical_athleticism',
    title: 'Thể chất & Tốc độ bứt phá',
    shortLabel: 'Thể chất',
    desc: 'Tăng tốc độ nước rút, sức bền pressing 90 phút, sức mạnh tì đè và sức bật.',
    targets: [
      { group: 'physical', key: 'pace', label: 'Tốc độ' },
      { group: 'physical', key: 'stamina', label: 'Thể lực' },
      { group: 'physical', key: 'strength', label: 'Sức mạnh' },
      { group: 'physical', key: 'jumpingReach', label: 'Bật nhảy' },
    ],
  },
  goalkeeping: {
    id: 'goalkeeping',
    title: 'Phản xạ & Thủ môn quét',
    shortLabel: 'Thủ môn',
    desc: 'Hoàn thiện phản xạ khung gỗ, bắt dính bóng, đổ người và phát bóng chân.',
    targets: [
      { group: 'goalkeeping', key: 'reflexes', label: 'Phản xạ' },
      { group: 'goalkeeping', key: 'diving', label: 'Đổ người' },
      { group: 'goalkeeping', key: 'handling', label: 'Bắt dính' },
      { group: 'goalkeeping', key: 'kicking', label: 'Phát bóng chân' },
    ],
  },
};

export interface LearnableTraitDef {
  id: string;
  label: string;
  category: 'attack' | 'defense' | 'gk';
}

export const LEARNABLE_TRAITS: LearnableTraitDef[] = [
  // Tấn công & Kiến thiết
  { id: 'tries_killer_balls', label: 'Tries Killer Balls Often (Chọc khe xuyên tuyến)', category: 'attack' },
  { id: 'dictates_tempo', label: 'Dictates Tempo (La Pausa — Điều tiết nhịp)', category: 'attack' },
  { id: 'first_touch', label: 'First Touch (Khống chế bước 1 hoàn hảo)', category: 'attack' },
  { id: 'finesse_shot', label: 'Finesse Shot (Cứa lòng kỹ thuật)', category: 'attack' },
  { id: 'whipped_pass', label: 'Whipped Pass (Tạt bóng xoáy tầm trung)', category: 'attack' },
  { id: 'long_throw', label: 'Long Flat Throw (Ném biên xa vào vòng cấm)', category: 'attack' },
  { id: 'cuts_inside', label: 'Cuts Inside From Wing (Cắt vào Half-Space dứt điểm)', category: 'attack' },
  { id: 'gets_forward', label: 'Gets Forward Whenever Possible (Băng lên tuyến hai)', category: 'attack' },
  { id: 'shoots_with_power', label: 'Shoots With Power (Sút xa sấm sét)', category: 'attack' },
  { id: 'plays_short_simple', label: 'Plays Short Simple Passes (Chuyền ngắn giữ trục)', category: 'attack' },
  // Phòng ngự & Tranh chấp
  { id: 'marks_opponent_tightly', label: 'Marks Opponent Tightly (Kèm người sát rạt, khóa số 10)', category: 'defense' },
  { id: 'stays_back_at_all_times', label: 'Stays Back At All Times (Bám trục giữ Rest Defence)', category: 'defense' },
  { id: 'does_not_dive_into_tackles', label: 'Stays On Feet (Giữ trụ bọc lót, hạn chế ăn thẻ)', category: 'defense' },
  { id: 'dives_into_tackles', label: 'Dives Into Tackles (Xoạc bóng quyết liệt tranh chấp 1v1)', category: 'defense' },
  { id: 'anticipates_interceptions', label: 'Reads Game & Intercepts (Đọc bài cắt đường chuyền Zone 14)', category: 'defense' },
  { id: 'aerial_dominance', label: 'Dominates Aerial Duels (Làm chủ không chiến & chống tạt)', category: 'defense' },
  { id: 'uses_cover_shadow', label: 'Presses With Cover Shadow (Áp sát dùng bóng che góc chuyền)', category: 'defense' },
  { id: 'brings_ball_out_of_defence', label: 'Brings Ball Out Of Defence (Dẫn bóng thoát pressing tuyến dưới)', category: 'defense' },
  // Thủ môn
  { id: 'rushes_out_of_goal', label: 'Sweeper Rush Out (Băng ra ngoài vòng cấm cắt bóng dài)', category: 'gk' },
  { id: 'long_flat_kicks', label: 'Long Flat Kicks (Phát bóng phản công nhanh chuẩn xác)', category: 'gk' },
];

export function getDefaultTrackForPlayer(p: Player): SkillTrackId {
  if (p.positionGroup === 'GK') return 'goalkeeping';
  if (p.positionGroup === 'DEF') return 'defending_positioning';
  if (p.positionGroup === 'DM' || p.positionGroup === 'CM' || p.positionGroup === 'AM') return 'playmaking_passing';
  if (p.positionGroup === 'W') return 'dribbling_wing';
  return 'finishing_attack';
}

export interface LoanOfferOption {
  clubId: string;
  clubName: string;
  leagueName: string;
  reputation: number;
  wageSharePct: number;
  playingTimeLabel: string;
  growthLabel: string;
}

/**
 * Generates 4 realistic borrowing clubs for a young or rotation player so they earn
 * guaranteed senior minutes and accelerated skill development.
 */
export function getLoanOffersForPlayer(
  player: Player,
  clubsById: Record<string, Club>,
  userClubId: string
): LoanOfferOption[] {
  const candidates = Object.values(clubsById)
    .filter((c) => c.id !== userClubId)
    .map((c) => {
      // Ideal loan club has avgOvrTop11 near or slightly below player's CA so youngster starts!
      const idealGap = Math.abs(c.avgOvrTop11 - (player.ca - 2));
      return { club: c, score: idealGap };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 12);

  // Pick 4 varied clubs across leagues
  const picked: Club[] = [];
  const usedLeagues = new Set<string>();
  for (const item of candidates) {
    if (picked.length >= 4) break;
    if (!usedLeagues.has(item.club.leagueId) || picked.length >= 2) {
      picked.push(item.club);
      usedLeagues.add(item.club.leagueId);
    }
  }

  return picked.map((c, idx) => {
    const isKeyStarter = player.ca >= c.avgOvrTop11 - 2;
    const wageSharePct = c.reputation >= 75 ? 100 : idx % 2 === 0 ? 75 : 60;
    return {
      clubId: c.id,
      clubName: c.name,
      leagueName: c.leagueName,
      reputation: c.reputation,
      wageSharePct,
      playingTimeLabel: isKeyStarter ? 'Đá chính thường xuyên (Key Starter)' : 'Đội một xoay tua (Regular)',
      growthLabel: isKeyStarter ? 'Phát triển Rất nhanh (1.6x XP)' : 'Phát triển Nhanh (1.35x XP)',
    };
  });
}

function applySkillLevelUp(
  player: Player,
  trackId: SkillTrackId
): { bumpedLabels: string[]; caIncreased: boolean } {
  const track = SKILL_TRACKS[trackId];
  const bumpedLabels: string[] = [];

  // Pick 2 attributes from this skill track (preferring lower ones first for balanced growth)
  const sortedTargets = [...track.targets].sort((a, b) => {
    const av = (player.attributes[a.group] as Record<string, number>)[a.key] ?? 60;
    const bv = (player.attributes[b.group] as Record<string, number>)[b.key] ?? 60;
    return av - bv;
  });

  const growthMap = { ...(player.recentGrowth ?? {}) };

  for (const t of sortedTargets.slice(0, 2)) {
    const grp = player.attributes[t.group] as Record<string, number>;
    const cur = grp[t.key] ?? 60;
    if (cur < 99) {
      grp[t.key] = cur + 1;
      growthMap[t.key] = (growthMap[t.key] ?? 0) + 1;
      bumpedLabels.push(t.label);
    }
  }

  let caIncreased = false;
  if (player.ca < player.pa) {
    player.ca = Math.min(player.pa, player.ca + 1);
    growthMap.ca = (growthMap.ca ?? 0) + 1;
    player.marketValueEur = Math.round(player.marketValueEur * 1.045);
    caIncreased = true;
  }

  player.recentGrowth = growthMap;
  return { bumpedLabels, caIncreased };
}

/**
 * Runs weekly Skill Development for user squad players with assigned plans
 * AND simulates weekly senior minutes + accelerated growth for loaned-out youngsters!
 */
export function processWeeklyDevelopmentAndLoans(
  week: number,
  userClubId: string,
  playersById: Record<string, Player>,
  skillPlans: PlayerSkillPlan[],
  trainingLevel: number,
  coachStars: number
): { updatedPlans: PlayerSkillPlan[]; news: NewsItem[] } {
  const news: NewsItem[] = [];
  const planMap = new Map<string, PlayerSkillPlan>();
  for (const pl of skillPlans) planMap.set(pl.playerId, { ...pl });

  // 1. Simulate weekly match minutes & accelerated XP for all players loaned OUT by user club
  for (const p of Object.values(playersById)) {
    if (!p.loanInfo || p.loanInfo.parentClubId !== userClubId) continue;

    // 82% chance the loanee plays this week at borrowing club
    if (Math.random() < 0.82) {
      p.loanInfo.matchesPlayed += 1;
      const rating = Number((6.2 + Math.random() * 1.6 + (p.ca >= 72 ? 0.25 : 0)).toFixed(2));
      const prevN = p.loanInfo.matchesPlayed - 1;
      p.loanInfo.avgRating = Number(
        ((p.loanInfo.avgRating * prevN + rating) / p.loanInfo.matchesPlayed).toFixed(2)
      );

      if (p.positionGroup === 'ST' && Math.random() < 0.34) p.loanInfo.goals += 1;
      else if ((p.positionGroup === 'W' || p.positionGroup === 'AM') && Math.random() < 0.22) p.loanInfo.goals += 1;
      if ((p.positionGroup === 'AM' || p.positionGroup === 'W' || p.positionGroup === 'CM') && Math.random() < 0.24) {
        p.loanInfo.assists += 1;
      }

      // Auto-create or accelerate skill plan for loaned youngster
      const existing = planMap.get(p.id) ?? {
        playerId: p.id,
        trackId: getDefaultTrackForPlayer(p),
        xp: 0,
        levelsGained: 0,
      };
      const headroom = Math.max(0, p.pa - p.ca);
      if (headroom > 0 || p.age <= 24) {
        const trainAtt = p.hiddenAttributes?.trainingAttitude ?? 12;
        const loanXp = Math.round((16 + trainAtt * 0.75 + (rating >= 7.2 ? 7 : 0)) * (p.age <= 21 ? 1.35 : 1.15));
        existing.xp += loanXp;
        if (existing.xp >= 100) {
          existing.xp -= 100;
          existing.levelsGained += 1;
          const { bumpedLabels, caIncreased } = applySkillLevelUp(p, existing.trackId);
          if (caIncreased) p.loanInfo.caGainedOnLoan += 1;
          existing.lastLeveledAttr = bumpedLabels.join(', ');
          news.push({
            id: `news_loan_lvl_${week}_${p.id}`,
            week,
            title: `Cầu thủ cho mượn bứt phá: ${p.name} tại ${p.loanInfo.loanClubName}`,
            body: `Nhờ thi đấu thường xuyên (${p.loanInfo.matchesPlayed} trận, điểm TB ${p.loanInfo.avgRating}), ${p.name} tăng +1 ${bumpedLabels.join(' & ')}${caIncreased ? ` (CA → ${p.ca})` : ''}!`,
            category: 'tactics',
          });
        }
      }
      planMap.set(p.id, existing);
    }
  }

  // 2. Weekly Skill Training XP for user's own squad players with assigned Skill Plans
  const updatedPlans: PlayerSkillPlan[] = [];
  for (const plan of planMap.values()) {
    const p = playersById[plan.playerId];
    if (!p) continue;

    // Keep loanee plans in map without double-processing
    if (p.loanInfo?.parentClubId === userClubId) {
      updatedPlans.push(plan);
      continue;
    }

    if (p.clubId !== userClubId) continue;

    const trainAtt = p.hiddenAttributes?.trainingAttitude ?? 12;
    const ageMul =
      p.age <= 20 ? 1.35 : p.age <= 24 ? 1.15 : p.age <= 28 ? 0.95 : p.age <= 31 ? 0.78 : 0.6;
    const headroomMul = p.ca < p.pa ? 1.25 : 0.65;
    const facBonus = trainingLevel * 1.8 + coachStars * 1.5;
    const gainedXp = Math.max(6, Math.round((11 + trainAtt * 0.65 + facBonus) * ageMul * headroomMul));

    plan.xp += gainedXp;
    if (plan.xp >= 100) {
      plan.xp -= 100;
      plan.levelsGained += 1;
      const { bumpedLabels, caIncreased } = applySkillLevelUp(p, plan.trackId);
      plan.lastLeveledAttr = bumpedLabels.join(', ');
      if (bumpedLabels.length > 0) {
        news.push({
          id: `news_skill_${week}_${p.id}`,
          week,
          title: `Phát triển kỹ năng: ${p.name} tiến bộ rõ rệt!`,
          body: `Qua giáo án "${SKILL_TRACKS[plan.trackId].title}", ${p.name} đã tăng +1 ${bumpedLabels.join(' & ')}${caIncreased ? ` (CA → ${p.ca}/${p.pa})` : ''}!`,
          category: 'tactics',
        });
      }
    }

    updatedPlans.push(plan);
  }

  return { updatedPlans, news };
}

/**
 * Advances weekly Position Training plans so players can permanently learn
 * additional positions (`player.secondaryPositions`) and play multiple roles naturally.
 */
export function processWeeklyPositionTraining(
  week: number,
  userClubId: string,
  playersById: Record<string, Player>,
  plans: PositionTrainingPlan[],
  trainingLevel: number
): { remainingPlans: PositionTrainingPlan[]; news: NewsItem[] } {
  const remainingPlans: PositionTrainingPlan[] = [];
  const news: NewsItem[] = [];

  for (const plan of plans) {
    const p = playersById[plan.playerId];
    if (!p || p.clubId !== userClubId || p.positionGroup === 'GK') continue;

    const target = plan.targetPosition.toUpperCase();
    const existingSecondary = Array.isArray(p.secondaryPositions) ? p.secondaryPositions : [];
    if (p.position.toUpperCase() === target || existingSecondary.map((s) => s.toUpperCase()).includes(target)) {
      continue;
    }

    const attBonus = (p.hiddenAttributes?.trainingAttitude ?? 12) >= 16 || trainingLevel >= 4 ? 1 : 0;
    const step = p.age <= 22 && attBonus > 0 && plan.weeksCompleted % 2 === 1 ? 2 : 1;
    const nextWeeks = plan.weeksCompleted + step;

    if (nextWeeks >= plan.weeksRequired) {
      p.secondaryPositions = Array.from(new Set([...existingSecondary, target]));
      news.push({
        id: `news_pos_${week}_${p.id}_${target}`,
        week,
        title: `Đa năng hóa đội hình: ${p.name} thông thạo vị trí ${target}!`,
        body: `Sau giáo án tập vị trí mới, ${p.name} (sở trường ${p.position}) nay có thể thi đấu tự nhiên ở vị trí ${target} mà không bị giảm hiệu suất chiến thuật.`,
        category: 'tactics',
      });
    } else {
      remainingPlans.push({ ...plan, weeksCompleted: nextWeeks });
    }
  }

  return { remainingPlans, news };
}
