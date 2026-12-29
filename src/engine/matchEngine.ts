import type {
  Club,
  MatchResult,
  Player,
  Tactics,
} from '../types/game';
import { ROLES } from './formations';
import type { DerbyInfo } from './rivalryEngine';
import {
  clamp,
  computeLineRatings,
  pickOne,
  pickRolePlayer,
  pickWeighted,
  sigmoid,
  type LiveMatchSession,
  type TeamRuntime,
} from './match/matchMath';
import {
  applyLiveShout,
  applyLiveTacticChange,
  extractMatchResult,
  makeLiveSubstitution,
  swapLivePositions,
} from './match/matchActions';

export type { LiveMatchSession, TeamRuntime };
export {
  applyLiveShout,
  applyLiveTacticChange,
  extractMatchResult,
  makeLiveSubstitution,
  swapLivePositions,
};

export function createLiveMatchSession(
  fixtureId: string,
  homeClub: Club,
  awayClub: Club,
  homeTactics: Tactics,
  awayTactics: Tactics,
  allPlayersById: Record<string, Player>,
  homeFamBonus = 0,
  awayFamBonus = 0,
  opts?: { derbyInfo?: DerbyInfo | null; foulBoost?: number; winStreakNote?: string | null }
): LiveMatchSession {
  // Matchday unpredictability (triangular distribution -2.8..+2.8 OVR) + Giant-Killing underdog spark!
  const homeMatchdayRoll = (Math.random() - Math.random()) * 2.8;
  const awayMatchdayRoll = (Math.random() - Math.random()) * 2.8;
  const ovrGap = homeClub.avgOvrTop11 - awayClub.avgOvrTop11;
  const awayUnderdogSpark = ovrGap >= 3 && Math.random() < 0.28 ? 2.2 : 0;
  const homeUnderdogSpark = ovrGap <= -3 && Math.random() < 0.28 ? 2.2 : 0;

  const finalHomeBonus = Number((homeFamBonus + homeMatchdayRoll + homeUnderdogSpark).toFixed(2));
  const finalAwayBonus = Number((awayFamBonus + awayMatchdayRoll + awayUnderdogSpark).toFixed(2));
  const upsetSparkClub =
    homeUnderdogSpark > 0 ? homeClub.name : awayUnderdogSpark > 0 ? awayClub.name : null;

  const initRuntime = (club: Club, tactics: Tactics, familiarityBonus: number): TeamRuntime => {
    const stamina: Record<string, number> = {};
    const mentalFatigue: Record<string, number> = {};
    const ratings: Record<string, number> = {};
    for (const s of tactics.startingXI) {
      const p = allPlayersById[s.playerId];
      if (!p) continue;
      stamina[p.id] = p.stamina ?? 96;
      mentalFatigue[p.id] = 5;
      ratings[p.id] = 6.5;
    }
    return {
      club,
      tactics: structuredClone(tactics),
      stamina,
      mentalFatigue,
      ratings,
      yellowCards: [],
      redCardIds: [],
      retaliationWindow: {},
      subsUsed: 0,
      wasteTime: false,
      lastShoutMinute: -20,
      familiarityBonus,
    };
  };

  const kickoffBase = opts?.derbyInfo
    ? `🔥 ${opts.derbyInfo.name}! Khán đài ${homeClub.stadiumName} rực lửa — ${homeClub.name} giao bóng trước!`
    : `Trận đấu bắt đầu tại ${homeClub.stadiumName}! ${homeClub.name} giao bóng trước.`;
  const kickoffExtra = upsetSparkClub
    ? ` ${upsetSparkClub} nhập cuộc cực kỳ hưng phấn với tinh thần cửa dưới quyết tạo địa chấn!`
    : opts?.winStreakNote
    ? ` ${opts.winStreakNote}`
    : '';

  return {
    fixtureId,
    minute: 0,
    finished: false,
    home: initRuntime(homeClub, homeTactics, finalHomeBonus),
    away: initRuntime(awayClub, awayTactics, finalAwayBonus),
    homeGoals: 0,
    awayGoals: 0,
    homePossTicks: 0,
    awayPossTicks: 0,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homeXg: 0,
    awayXg: 0,
    homeCorners: 0,
    awayCorners: 0,
    homeFouls: 0,
    awayFouls: 0,
    momentum: 5,
    momentumHistory: [{ minute: 0, value: 5 }],
    derbyInfo: opts?.derbyInfo ?? null,
    foulBoost: opts?.foulBoost ?? 1.0,
    events: [
      {
        minute: 1,
        teamId: homeClub.id,
        type: 'kickoff',
        text: kickoffBase + kickoffExtra,
        ballX: 50,
        ballY: 50,
      },
    ],
    redCards: [],
    injuries: [],
    goalScorers: [],
  };
}

/**
 * Advances the live match by 1 minute.
 * Pass `userSide` ('home' | 'away' | null) so AI auto-subs only run on AI-controlled sides.
 */
export function stepMatchMinute(
  session: LiveMatchSession,
  allPlayersById: Record<string, Player>,
  userSide: 'home' | 'away' | null = null
): LiveMatchSession {
  if (session.finished) return session;
  session.minute += 1;
  const minute = session.minute;

  const { home, away } = session;
  const inMomentumWindow = minute <= 10 || (minute >= 40 && minute <= 55) || minute >= 80;
  const momAmp = inMomentumWindow ? 1.45 : 1.0;

  // 1. Stamina & Mental Fatigue tick
  for (const side of [home, away]) {
    const pressMul = side.tactics.instructions.inTransition.whenLost === 'counter_press' ? 1.32 : 1.0;
    const tempoMul = side.tactics.instructions.inPossession.tempo === 'higher' ? 1.15 : 0.95;

    for (const s of side.tactics.startingXI) {
      if (side.redCardIds.includes(s.playerId)) continue;
      const p = allPlayersById[s.playerId];
      if (!p) continue;
      const roleCost = ROLES[s.roleId]?.staminaCost ?? 1.0;
      const staAttr = p.attributes.physical.stamina;
      const drain = 0.28 * roleCost * pressMul * tempoMul * (1.25 - staAttr / 240);
      side.stamina[p.id] = clamp((side.stamina[p.id] ?? 95) - drain, 18, 100);

      const mentGain = s.positionGroup === 'GK' || s.positionGroup === 'DEF' ? 0.65 : 0.4;
      side.mentalFatigue[p.id] = clamp((side.mentalFatigue[p.id] ?? 0) + mentGain, 0, 100);

      if (side.retaliationWindow[p.id] && side.retaliationWindow[p.id] > 0) {
        side.retaliationWindow[p.id] -= 1;
      }

      // In-Match Injury Check driven by hidden injuryProneness + low stamina
      const proneness = p.hiddenAttributes?.injuryProneness ?? 9;
      const curStam = side.stamina[p.id] ?? 95;
      const injProb =
        (curStam < 55 ? 0.00055 : 0.00012) * (proneness / 10) * (pressMul > 1.1 ? 1.3 : 1.0);
      if (
        s.positionGroup !== 'GK' &&
        !session.injuries.some((inj) => inj.playerId === p.id) &&
        Math.random() < injProb
      ) {
        const severe = proneness >= 15 && Math.random() < 0.25;
        const type = severe
          ? 'Rách cơ gân kheo nặng (Hamstring Tear)'
          : curStam < 55
          ? 'Căng cơ đùi do quá tải (Muscle Strain)'
          : 'Lật cổ chân (Ankle Sprain)';
        const weeksOut = severe ? 4 + Math.floor(Math.random() * 3) : 1 + Math.floor(Math.random() * 3);
        session.injuries.push({ playerId: p.id, type, weeksOut });
        session.events.push({
          minute,
          teamId: side.club.id,
          type: 'injury',
          playerId: p.id,
          text: `${minute}' CHẤN THƯƠNG! ${p.name} (${side.club.name}) dính ${type} — dự kiến nghỉ ${weeksOut} tuần!`,
          ballX: 50,
          ballY: 40 + Math.random() * 20,
        });
        // Auto-forced substitution if bench has a player
        const sideKey = side === home ? 'home' : 'away';
        const benchSub = side.tactics.substitutes[0];
        if (benchSub && side.subsUsed < 5) {
          makeLiveSubstitution(session, sideKey, s.slotId, benchSub, allPlayersById);
        }
      }
    }
  }

  // 2. AI Manager Auto-Substitutions & Dynamic Live Tactical Adjustments
  if (minute === 60 || minute === 70 || minute === 78 || minute === 84) {
    (['home', 'away'] as const).forEach((sideKey) => {
      if (sideKey === userSide) return;
      const side = session[sideKey];
      const goalDiff = sideKey === 'home' ? session.homeGoals - session.awayGoals : session.awayGoals - session.homeGoals;

      // Dynamic late tactical adaptation with visible broadcast commentary
      if (minute === 70 && goalDiff < 0 && side.tactics.instructions.mentality !== 'attacking') {
        side.tactics.instructions.mentality = 'attacking';
        side.tactics.instructions.outOfPossession.lineOfEngagement = 'high_press';
        side.tactics.instructions.inPossession.tempo = 'higher';
        session.events.push({
          minute,
          teamId: side.club.id,
          type: 'shout',
          text: `${minute}' ⚡ Điều chỉnh từ cabin (${side.club.name}): HLV đẩy cao đội hình, chuyển sang pressing tầm cao tấn công tổng lực tìm bàn gỡ!`,
          ballX: 50,
          ballY: 96,
        });
      } else if (minute === 78 && goalDiff === 1 && !side.wasteTime) {
        side.tactics.instructions.mentality = 'defensive';
        side.tactics.instructions.outOfPossession.lineOfEngagement = 'low_block';
        side.wasteTime = true;
        session.events.push({
          minute,
          teamId: side.club.id,
          type: 'shout',
          text: `${minute}' 🛡️ Điều chỉnh từ cabin (${side.club.name}): HLV kéo thấp đội hình dựng khối Low Block và giảm nhịp độ để bảo toàn lợi thế!`,
          ballX: 50,
          ballY: 96,
        });
      }

      if (side.subsUsed >= 4 || side.tactics.substitutes.length === 0) return;
      // Pick either most fatigued or lowest-rated outfield starter
      const tiredSlot = side.tactics.startingXI
        .filter((s) => s.positionGroup !== 'GK' && !side.redCardIds.includes(s.playerId))
        .sort((a, b) => {
          const scoreA = (side.stamina[a.playerId] ?? 100) + ((side.ratings[a.playerId] ?? 6.5) - 6.5) * 18;
          const scoreB = (side.stamina[b.playerId] ?? 100) + ((side.ratings[b.playerId] ?? 6.5) - 6.5) * 18;
          return scoreA - scoreB;
        })[0];
      if (!tiredSlot) return;
      const subId =
        side.tactics.substitutes.find(
          (id) => allPlayersById[id] && allPlayersById[id].positionGroup === tiredSlot.positionGroup
        ) ??
        side.tactics.substitutes.find(
          (id) => allPlayersById[id] && allPlayersById[id].positionGroup !== 'GK'
        );
      if (subId) {
        makeLiveSubstitution(session, sideKey, tiredSlot.slotId, subId, allPlayersById);
      }
    });
  }

  const hLine = computeLineRatings(home, allPlayersById, true, session.momentum);
  const aLine = computeLineRatings(away, allPlayersById, false, session.momentum);

  // 3. Midfield Possession Battle (steeper skill slope so stronger midfields genuinely dominate!)
  const possProbHome = sigmoid(0.095 * (hLine.mid - aLine.mid + 2.5));
  const homeHasBall = Math.random() < possProbHome;
  if (homeHasBall) session.homePossTicks++;
  else session.awayPossTicks++;

  const att = homeHasBall ? home : away;
  const def = homeHasBall ? away : home;
  const attLine = homeHasBall ? hLine : aLine;
  const defLine = homeHasBall ? aLine : hLine;

  // Waste Time slows down match tempo (fewer open-play events)
  const eventRate = att.wasteTime || def.wasteTime ? 0.30 : 0.44;
  const eventsBeforeTick = session.events.length;

  if (Math.random() <= eventRate) {
    // Phase 1: Build-up vs High Press (balanced risk-reward!)
    let pressBroken = false;
    let turnover = false;
    if (def.tactics.instructions.outOfPossession.lineOfEngagement === 'high_press') {
      const escapeProb = sigmoid(0.075 * (attLine.buildUp - defLine.press));
      if (Math.random() < escapeProb) {
        if (att.tactics.instructions.inPossession.playOutOfDefence && Math.random() < 0.45) {
          pressBroken = true;
        }
        if (pressBroken && Math.random() < 0.42) {
          const passer = pickRolePlayer(attLine.activeSlots, allPlayersById, ['DEF', 'DM', 'GK']);
          const receiver = pickRolePlayer(attLine.activeSlots, allPlayersById, ['CM', 'AM', 'ST']);
          const lines = [
            `${minute}' ${att.club.name} dẫn dụ pressing mẫu mực! ${passer?.name ?? 'Hàng thủ'} tung đường chuyền xuyên tuyến cho ${receiver?.name ?? 'tuyến giữa'} mở toang khoảng trống!`,
            `${minute}' Thoát pressing cực mượt! ${passer?.name ?? 'Trung vệ'} phối hợp người thứ 3 đưa bóng tới chân ${receiver?.name ?? 'tiền vệ'} giữa hai tuyến của ${def.club.name}.`,
            `${minute}' ${att.club.name} bẻ gãy lớp pressing tầm cao bằng pha ban bật một chạm từ ${passer?.name ?? 'tuyến dưới'} tới ${receiver?.name ?? 'đồng đội'}!`,
          ];
          session.events.push({
            minute,
            teamId: att.club.id,
            type: 'press_broken',
            playerId: receiver?.id,
            fromPlayerId: passer?.id,
            text: pickOne(lines),
            passFromX: homeHasBall ? 24 : 76,
            passFromY: 30 + Math.random() * 40,
            ballX: homeHasBall ? 52 : 48,
            ballY: 25 + Math.random() * 50,
          });
        }
      } else {
        // High press wins the ball back cleanly!
        session.momentum = clamp(session.momentum + (homeHasBall ? -7 : 7) * momAmp, -100, 100);
        turnover = true;
        if (Math.random() < 0.55) {
          const presser = pickRolePlayer(defLine.activeSlots, allPlayersById, ['ST', 'W', 'AM', 'CM']);
          const victim = pickRolePlayer(attLine.activeSlots, allPlayersById, ['DEF', 'DM']);
          const pressLines = [
            `${minute}' PRESSING TẦM CAO! ${presser?.name ?? 'Cầu thủ'} (${def.club.name}) ập vào dùng bóng che khóa hướng chuyền, cướp bóng ngay trong chân ${victim?.name ?? 'hậu vệ đối phương'}!`,
            `${minute}' ${def.club.name} giăng bẫy biên thành công — ${presser?.name ?? 'tuyến đầu'} đoạt lại quyền kiểm soát ở 1/3 sân đối phương!`,
            `${minute}' Áp lực nghẹt thở từ ${def.club.name}! ${victim?.name ?? 'Hậu vệ'} xử lý lúng túng để ${presser?.name ?? 'đối thủ'} cắt bóng nguy hiểm.`,
          ];
          session.events.push({
            minute,
            teamId: def.club.id,
            type: 'interception',
            playerId: presser?.id,
            text: pickOne(pressLines),
            ballX: homeHasBall ? 32 : 68,
            ballY: 22 + Math.random() * 56,
          });
        }
      }
    }

    // Phase 2: Fouls / 3-Second Tactical Foul / Cards (scaled by Derby & Press intensity)
    let foulOccurred = false;
    if (!turnover) {
      const foulBoost = (session.foulBoost ?? 1.0) * (session.derbyInfo?.foulBoost ?? 1.0);
      const tackleRisk =
        (def.tactics.instructions.outOfPossession.tackling === 'get_stuck_in' ? 0.14 : 0.085) *
        foulBoost;
      if (Math.random() < tackleRisk) {
        foulOccurred = true;
        if (homeHasBall) session.awayFouls++;
        else session.homeFouls++;

        const defCandidates = defLine.activeSlots
          .filter((s) => s.positionGroup === 'DM' || s.positionGroup === 'CM' || s.positionGroup === 'DEF')
          .map((s) => allPlayersById[s.playerId])
          .filter(Boolean);

        const fouler = pickWeighted(
          defCandidates,
          defCandidates.map((p) => {
            const hasYellow = def.yellowCards.includes(p.id);
            const retal = (def.retaliationWindow[p.id] ?? 0) > 0 ? 2.5 : 1.0;
            return (hasYellow ? 0.35 : 1.2) * (p.attributes.mental.aggression / 50) * retal;
          })
        );
        const victim = pickRolePlayer(attLine.activeSlots, allPlayersById, ['AM', 'W', 'ST', 'CM']);

        if (fouler) {
          // Activate 3-minute retaliation adrenaline window on fouled player (counterable via Calm Down!)
          if (victim) {
            const harshFoul =
              def.tactics.instructions.outOfPossession.tackling === 'get_stuck_in' ||
              fouler.attributes.mental.aggression >= 75 ||
              Math.random() < 0.35;
            if (harshFoul) {
              att.retaliationWindow[victim.id] = 3;
            }
          }
          const staysOnFeetMod = fouler.traits.includes('does_not_dive_into_tackles') ? 0.65 : 1.0;
          const divesMod = fouler.traits.includes('dives_into_tackles') ? 1.2 : 1.0;
          const isRetaliation =
            (def.retaliationWindow[fouler.id] ?? 0) > 0 && fouler.attributes.mental.composure < 62;
          const isLateSpa = Math.random() < 0.28 * staysOnFeetMod * divesMod;
          const directRedProb =
            (isRetaliation
              ? 0.22
              : def.tactics.instructions.outOfPossession.tackling === 'get_stuck_in'
              ? 0.018
              : 0.008) * staysOnFeetMod;

          if (Math.random() < directRedProb) {
            def.redCardIds.push(fouler.id);
            def.ratings[fouler.id] = clamp((def.ratings[fouler.id] ?? 6.5) - 1.5, 3.0, 10.0);
            const banMatches = isRetaliation ? 3 : 2;
            const reason = isRetaliation
              ? 'Thẻ đỏ trực tiếp (Lỗi trả đũa thô bạo — treo giò 3 trận)'
              : 'Thẻ đỏ trực tiếp (Xoạc bóng ác ý — treo giò 2 trận)';
            session.redCards.push({ playerId: fouler.id, banMatches, reason });
            session.events.push({
              minute,
              teamId: def.club.id,
              type: 'red',
              playerId: fouler.id,
              banMatches,
              text: `${minute}' THẺ ĐỎ! ${fouler.name} (${def.club.name}) bị truất quyền thi đấu sau pha vào bóng với ${victim?.name ?? 'đối thủ'} — ${reason}.`,
              ballX: homeHasBall ? 60 : 40,
              ballY: 20 + Math.random() * 60,
            });
            session.momentum = clamp(session.momentum + (homeHasBall ? 18 : -18), -100, 100);
          } else if (isLateSpa || Math.random() < 0.22) {
            if (def.yellowCards.includes(fouler.id)) {
              def.redCardIds.push(fouler.id);
              def.ratings[fouler.id] = clamp((def.ratings[fouler.id] ?? 6.5) - 1.2, 3.0, 10.0);
              session.redCards.push({
                playerId: fouler.id,
                banMatches: 1,
                reason: 'Thẻ vàng thứ 2 (Treo giò 1 trận)',
              });
              session.events.push({
                minute,
                teamId: def.club.id,
                type: 'red',
                playerId: fouler.id,
                banMatches: 1,
                text: `${minute}' THẺ ĐỎ (2 thẻ vàng)! ${fouler.name} (${def.club.name}) kéo ngã ${victim?.name ?? 'đối phương'} và phải rời sân — treo giò 1 trận.`,
                ballX: homeHasBall ? 62 : 38,
                ballY: 30 + Math.random() * 40,
              });
              session.momentum = clamp(session.momentum + (homeHasBall ? 15 : -15), -100, 100);
            } else {
              def.yellowCards.push(fouler.id);
              def.ratings[fouler.id] = clamp((def.ratings[fouler.id] ?? 6.5) - 0.25, 3.0, 10.0);
              session.events.push({
                minute,
                teamId: def.club.id,
                type: 'yellow',
                playerId: fouler.id,
                text: `${minute}' Thẻ vàng cho ${fouler.name} (${def.club.name}) sau pha phạm lỗi ngăn ${victim?.name ?? 'đối phương'} tăng tốc!`,
                ballX: homeHasBall ? 58 : 42,
                ballY: 25 + Math.random() * 50,
              });
            }
          } else {
            const foulLines = [
              `${minute}' ${fouler.name} (${def.club.name}) phạm lỗi chiến thuật khôn ngoan trong 3 giây vàng với ${victim?.name ?? 'đối thủ'}, cắt đứt nhịp phản công mà không dính thẻ.`,
              `${minute}' Trọng tài cắt còi thổi phạt ${fouler.name} sau tình huống tranh chấp quyết liệt ở khu vực giữa sân. Đá phạt cho ${att.club.name}.`,
              `${minute}' ${victim?.name ?? 'Cầu thủ'} (${att.club.name}) bị ${fouler.name} kéo áo sát hành lang trong — quả đá phạt ở vị trí khá thuận lợi.`,
            ];
            session.events.push({
              minute,
              teamId: def.club.id,
              type: 'tactical_foul',
              playerId: fouler.id,
              text: pickOne(foulLines),
              ballX: homeHasBall ? 54 + Math.random() * 14 : 46 - Math.random() * 14,
              ballY: 22 + Math.random() * 56,
            });
          }
        }
      }
    }

    // Phase 3 & 4: Penetration & Shot Resolution
    if (!turnover && !foulOccurred) {
      const defEffective = pressBroken ? defLine.def * 0.92 : defLine.def;
      const restDefBonus = defLine.audit.restDefenceCount < 4 ? 0.06 : 0;
      const chanceProb = clamp(
        0.38 + 0.015 * (attLine.atk - defEffective) + restDefBonus,
        0.14,
        0.70
      );

      if (Math.random() < chanceProb) {
        const shooters = attLine.activeSlots
          .filter((s) => s.positionGroup !== 'GK')
          .map((s) => ({ slot: s, p: allPlayersById[s.playerId] }))
          .filter((x) => Boolean(x.p));

        const shooter = pickWeighted(
          shooters,
          shooters.map((x) =>
            x.slot.positionGroup === 'ST'
              ? 5.0
              : x.slot.positionGroup === 'W' || x.slot.positionGroup === 'AM'
              ? 3.2
              : x.slot.positionGroup === 'CM'
              ? 1.5
              : 0.4
          )
        ).p;

        const creators = shooters.filter((x) => x.p.id !== shooter.id);
        const creator =
          creators.length > 0
            ? pickWeighted(
                creators,
                creators.map(
                  (x) =>
                    (x.p.attributes.mental.vision + x.p.attributes.technical.shortPassing) *
                    (x.slot.positionGroup === 'AM' || x.slot.positionGroup === 'W' || x.slot.positionGroup === 'CM' ? 1.8 : 0.8)
                )
              ).p
            : undefined;

        const isLaPausa =
          creator &&
          creator.attributes.mental.composure >= 78 &&
          creator.attributes.mental.vision >= 78 &&
          Math.random() < 0.25;

        const rollQuality = Math.random() + (isLaPausa ? 0.16 : 0) + (pressBroken ? 0.08 : 0) + clamp((attLine.atk - defEffective) * 0.008, -0.08, 0.12);
        let baseXg = 0.08;
        let shotDesc = 'cú sút xa uy lực từ rìa vòng cấm (Zone 14)';
        if (rollQuality > 0.84) {
          baseXg = 0.40;
          shotDesc = isLaPausa
            ? `pha chọc khe La Pausa xé toang hàng thủ của ${creator?.name}`
            : 'tình huống đối mặt thủ môn cận thành';
        } else if (rollQuality > 0.42) {
          baseXg = 0.19;
          shotDesc = pickOne([
            'pha dứt điểm chéo góc trong vòng cấm',
            'cú bắt vô-lê một chạm từ đường căng ngang Cut-back',
            'pha xâm nhập Half-Space rồi cứa lòng góc xa',
          ]);
        }

        const goalProb = clamp(
          baseXg * (1 + 0.018 * (shooter.attributes.technical.finishing - defLine.gk)),
          0.03,
          0.85
        );

        if (homeHasBall) {
          session.homeShots++;
          session.homeXg += baseXg;
        } else {
          session.awayShots++;
          session.awayXg += baseXg;
        }

        const passFromX = homeHasBall ? 62 + Math.random() * 14 : 24 + Math.random() * 14;
        const passFromY = 18 + Math.random() * 64;
        const shotX = homeHasBall ? 85 + Math.random() * 10 : 5 + Math.random() * 10;
        const shotY = 30 + Math.random() * 40;

        if (Math.random() < goalProb) {
          if (homeHasBall) {
            session.homeGoals++;
            session.homeShotsOnTarget++;
            session.momentum = clamp(session.momentum + 22 * momAmp, -100, 100);
          } else {
            session.awayGoals++;
            session.awayShotsOnTarget++;
            session.momentum = clamp(session.momentum - 22 * momAmp, -100, 100);
          }
          att.ratings[shooter.id] = clamp((att.ratings[shooter.id] ?? 6.5) + 1.0, 4.0, 10.0);
          if (creator) att.ratings[creator.id] = clamp((att.ratings[creator.id] ?? 6.5) + 0.6, 4.0, 10.0);
          session.goalScorers.push({
            playerId: shooter.id,
            assistPlayerId: creator?.id,
            minute,
            teamId: att.club.id,
          });
          const goalExclaim = baseXg <= 0.1 ? 'SIÊU PHẨM VÀOOO!' : 'VÀOOOOO!';
          const buildX = homeHasBall ? 36 + Math.random() * 14 : 50 + Math.random() * 14;
          const buildY = 26 + Math.random() * 48;
          const goalX = homeHasBall ? 99 : 1;
          const goalY = 46 + Math.random() * 8;
          session.events.push({
            minute,
            teamId: att.club.id,
            type: 'goal',
            playerId: shooter.id,
            assistPlayerId: creator?.id,
            fromPlayerId: creator?.id,
            xg: Number(baseXg.toFixed(2)),
            text: `${minute}' ${goalExclaim} ${shooter.name} (${att.club.name}) tung lưới đối phương từ ${shotDesc}!${creator ? ` (Kiến tạo: ${creator.name})` : ''} [${session.homeGoals}-${session.awayGoals}]`,
            passFromX,
            passFromY,
            ballX: goalX,
            ballY: goalY,
            waypoints: [
              { x: buildX, y: buildY },
              { x: passFromX, y: passFromY, playerId: creator?.id },
              { x: shotX, y: shotY, playerId: shooter.id },
              { x: goalX, y: goalY, isShot: true, lofted: baseXg <= 0.1 },
            ],
          });
        } else if (Math.random() < 0.48) {
          if (homeHasBall) session.homeShotsOnTarget++;
          else session.awayShotsOnTarget++;
          const gkSlot = defLine.activeSlots.find((s) => s.positionGroup === 'GK');
          const gkPlayer = gkSlot ? allPlayersById[gkSlot.playerId] : undefined;
          if (gkPlayer) {
            def.ratings[gkPlayer.id] = clamp(
              (def.ratings[gkPlayer.id] ?? 6.5) + (baseXg > 0.25 ? 0.35 : 0.15),
              4.0,
              10.0
            );
          }
          if (Math.random() < 0.42) {
            if (homeHasBall) session.homeCorners++;
            else session.awayCorners++;
            // Set Piece Sub-Engine (uses user's custom SetPieceConfig if configured!)
            const spCfg = att.tactics.setPieces;
            const inSwingBonus = spCfg?.attackingCorner.delivery === 'in_swinging' ? 0.015 : 0;
            const nearPostBonus = spCfg?.attackingCorner.target === 'near_post' ? 0.015 : 0;
            const aerialBonus = spCfg ? Math.max(0, (spCfg.attackingCorner.aerialThreats - 3) * 0.008) : 0;
            const cornerXg = clamp(0.085 + inSwingBonus + nearPostBonus + aerialBonus, 0.06, 0.16);
            if (Math.random() < cornerXg) {
              const headerCandidates = attLine.activeSlots
                .filter((s) => s.positionGroup === 'DEF' || s.positionGroup === 'ST')
                .map((s) => allPlayersById[s.playerId])
                .filter(Boolean)
                .sort(
                  (a, b) =>
                    b.attributes.physical.jumpingReach +
                    b.attributes.technical.heading -
                    (a.attributes.physical.jumpingReach + a.attributes.technical.heading)
                );
              const scorer = headerCandidates[0] ?? shooter;
              if (homeHasBall) {
                session.homeGoals++;
                session.homeShots++;
                session.homeShotsOnTarget++;
                session.homeXg += cornerXg;
                session.momentum = clamp(session.momentum + 20, -100, 100);
              } else {
                session.awayGoals++;
                session.awayShots++;
                session.awayShotsOnTarget++;
                session.awayXg += cornerXg;
                session.momentum = clamp(session.momentum - 20, -100, 100);
              }
              att.ratings[scorer.id] = clamp((att.ratings[scorer.id] ?? 6.5) + 1.0, 4.0, 10.0);
              session.goalScorers.push({ playerId: scorer.id, minute, teamId: att.club.id });
              const targetLabel =
                spCfg?.attackingCorner.target === 'far_post'
                  ? 'băng vào cột xa'
                  : spCfg?.attackingCorner.target === 'short'
                  ? 'phối hợp góc ngắn'
                  : 'cắt mặt cột gần';
              session.events.push({
                minute,
                teamId: att.club.id,
                type: 'goal',
                playerId: scorer.id,
                xg: Number(cornerXg.toFixed(2)),
                text: `${minute}' VÀOOO TỪ PHẠT GÓC! ${scorer.name} (${att.club.name}) ${targetLabel} đánh đầu dũng mãnh tung lưới! [${session.homeGoals}-${session.awayGoals}]`,
                passFromX: homeHasBall ? 98 : 2,
                passFromY: Math.random() < 0.5 ? 4 : 96,
                ballX: homeHasBall ? 97 : 3,
                ballY: 48,
              });
            } else if (spCfg && spCfg.attackingCorner.stayBack < 2 && Math.random() < 0.14) {
              // Punish leaving < 2 players Stay Back on corners with a dangerous counter!
              const runner = pickRolePlayer(defLine.activeSlots, allPlayersById, ['W', 'ST']);
              session.events.push({
                minute,
                teamId: def.club.id,
                type: 'counter',
                playerId: runner?.id,
                text: `${minute}' PHẢN CÔNG NGUY HIỂM! ${att.club.name} để quá ít người Stay Back khi đá phạt góc — ${runner?.name ?? def.club.name} bứt tốc dọc biên phản đòn chớp nhoáng!`,
                passFromX: homeHasBall ? 82 : 18,
                passFromY: 50,
                ballX: homeHasBall ? 28 : 72,
                ballY: 40 + Math.random() * 20,
              });
              session.momentum = clamp(session.momentum + (homeHasBall ? -12 : 12), -100, 100);
            } else {
              const saveLines = [
                `${minute}' CỨU THUA XUẤT THẦN! ${gkPlayer?.name ?? 'Thủ môn'} bay người đẩy cú đá của ${shooter.name} đi hết biên ngang — phạt góc cho ${att.club.name}.`,
                `${minute}' Phản xạ tuyệt vời của ${gkPlayer?.name ?? 'Thủ môn'} trước ${shotDesc} của ${shooter.name}! Phạt góc cho ${att.club.name}.`,
              ];
              session.events.push({
                minute,
                teamId: att.club.id,
                type: 'save',
                playerId: shooter.id,
                fromPlayerId: creator?.id,
                xg: Number(baseXg.toFixed(2)),
                text: pickOne(saveLines),
                passFromX,
                passFromY,
                ballX: shotX,
                ballY: shotY,
                waypoints: [
                  { x: passFromX, y: passFromY, playerId: creator?.id },
                  { x: shotX, y: shotY, playerId: shooter.id },
                  { x: homeHasBall ? 96 : 4, y: 46 + Math.random() * 8, isShot: true, lofted: true },
                ],
              });
            }
          } else {
            // Shot on target caught cleanly by GK
            const catchLines = [
              `${minute}' ${shooter.name} (${att.club.name}) tung ${shotDesc}, nhưng ${gkPlayer?.name ?? 'thủ môn'} đổ người ôm gọn bóng.`,
              `${minute}' Thủ môn ${gkPlayer?.name ?? def.club.name} chọn vị trí chuẩn xác, bắt dính cú sút của ${shooter.name}.`,
            ];
            const midLink = pickRolePlayer(attLine.activeSlots, allPlayersById, ['DM', 'CM']);
            const gkX = homeHasBall ? 94 : 6;
            const gkY = 45 + Math.random() * 10;
            session.events.push({
              minute,
              teamId: att.club.id,
              type: 'save',
              playerId: shooter.id,
              fromPlayerId: creator?.id,
              xg: Number(baseXg.toFixed(2)),
              text: pickOne(catchLines),
              passFromX,
              passFromY,
              ballX: gkX,
              ballY: gkY,
              waypoints: [
                { x: homeHasBall ? 44 : 56, y: 40 + Math.random() * 20, playerId: midLink?.id },
                { x: passFromX, y: passFromY, playerId: creator?.id },
                { x: shotX, y: shotY, playerId: shooter.id },
                { x: gkX, y: gkY, isShot: true, playerId: gkPlayer?.id },
              ],
            });
          }
        } else {
          // Off-target / blocked / woodwork — ALL shots generate multi-pass sequences & lively commentary!
          const blocker = pickRolePlayer(defLine.activeSlots, allPlayersById, ['DEF', 'DM']);
          const midLink = pickRolePlayer(attLine.activeSlots, allPlayersById, ['DM', 'CM']);
          if (baseXg >= 0.3) {
            att.ratings[shooter.id] = clamp((att.ratings[shooter.id] ?? 6.5) - 0.3, 4.0, 10.0);
            const bigMissLines = [
              `${minute}' KHÔNG VÀO! BÓNG DỘI XÀ NGANG! ${shooter.name} (${att.club.name}) dứt điểm cực căng từ ${shotDesc} khiến khung thành rung chuyển!`,
              `${minute}' ĐÁNG TIẾC! ${shooter.name} (${att.club.name}) bỏ lỡ cơ hội mười mươi từ ${shotDesc} (xG ${baseXg.toFixed(2)}) — bóng đi sạt cột dọc trong gang tấc!`,
            ];
            session.events.push({
              minute,
              teamId: att.club.id,
              type: 'shot',
              playerId: shooter.id,
              fromPlayerId: creator?.id,
              xg: Number(baseXg.toFixed(2)),
              text: pickOne(bigMissLines),
              passFromX,
              passFromY,
              ballX: shotX,
              ballY: shotY,
              waypoints: [
                { x: homeHasBall ? 46 : 54, y: 38 + Math.random() * 24, playerId: midLink?.id },
                { x: passFromX, y: passFromY, playerId: creator?.id },
                { x: shotX, y: shotY, playerId: shooter.id },
                { x: homeHasBall ? 98 : 2, y: 42 + Math.random() * 16, isShot: true, lofted: true },
              ],
            });
          } else if (Math.random() < 0.38 && blocker) {
            def.ratings[blocker.id] = clamp((def.ratings[blocker.id] ?? 6.5) + 0.12, 4.0, 10.0);
            session.events.push({
              minute,
              teamId: def.club.id,
              type: 'block',
              playerId: blocker.id,
              fromPlayerId: shooter.id,
              xg: Number(baseXg.toFixed(2)),
              text: `${minute}' LĂN XẢ CẢN PHÁ! ${blocker.name} (${def.club.name}) kịp thời giơ chân chắn đứng cú đá của ${shooter.name} ngay trước vòng cấm!`,
              passFromX,
              passFromY,
              ballX: shotX,
              ballY: shotY,
              waypoints: [
                { x: passFromX, y: passFromY, playerId: creator?.id },
                { x: shotX, y: shotY, playerId: shooter.id },
                { x: homeHasBall ? Math.min(92, shotX + 4) : Math.max(8, shotX - 4), y: shotY, isShot: true, playerId: blocker.id },
              ],
            });
          } else {
            const missLines = [
              `${minute}' ${shooter.name} (${att.club.name}) thử vận may với ${shotDesc} nhưng bóng đi vọt xà ngang.`,
              `${minute}' Cú dứt điểm của ${shooter.name} (${att.club.name}) sau đường chuyền của ${creator?.name ?? 'đồng đội'} đi chệch khung thành khá đáng tiếc.`,
              `${minute}' ${shooter.name} xoay người sút nhanh trong tư thế bị áp sát — bóng bay ra ngoài đường biên ngang.`,
            ];
            session.events.push({
              minute,
              teamId: att.club.id,
              type: 'shot',
              playerId: shooter.id,
              fromPlayerId: creator?.id,
              xg: Number(baseXg.toFixed(2)),
              text: pickOne(missLines),
              passFromX,
              passFromY,
              ballX: shotX,
              ballY: shotY,
              waypoints: [
                { x: passFromX, y: passFromY, playerId: creator?.id },
                { x: shotX, y: shotY, playerId: shooter.id },
                { x: homeHasBall ? 98 : 2, y: Math.random() < 0.5 ? 32 : 68, isShot: true, lofted: true },
              ],
            });
          }
        }
      }
    }
  }

  // Phase 5: Rich Multi-Touch Live Play-by-Play Commentary (almost every minute feels tactical & alive!)
  if (session.events.length === eventsBeforeTick && minute !== 45 && minute < 90 && Math.random() < 0.74) {
    const roll = Math.random();
    const cb = pickRolePlayer(attLine.activeSlots, allPlayersById, ['DEF', 'GK']);
    const passer = pickRolePlayer(attLine.activeSlots, allPlayersById, ['DM', 'CM', 'DEF']);
    const playmaker = pickRolePlayer(attLine.activeSlots, allPlayersById, ['CM', 'AM', 'W']);
    const winger = pickRolePlayer(attLine.activeSlots, allPlayersById, ['W', 'DEF', 'AM']);
    const striker = pickRolePlayer(attLine.activeSlots, allPlayersById, ['ST', 'AM', 'W']);
    const defender = pickRolePlayer(defLine.activeSlots, allPlayersById, ['DEF', 'DM', 'CM']);

    if (roll < 0.32) {
      // Multi-pass Build-up / Progression / Switch of play (3-pass chain!)
      const p1X = homeHasBall ? 20 + Math.random() * 14 : 66 + Math.random() * 14;
      const p1Y = 26 + Math.random() * 48;
      const p2X = homeHasBall ? 40 + Math.random() * 14 : 46 + Math.random() * 14;
      const p2Y = 30 + Math.random() * 40;
      const toX = homeHasBall ? 58 + Math.random() * 16 : 26 + Math.random() * 16;
      const toY = p1Y > 50 ? 14 + Math.random() * 24 : 62 + Math.random() * 24;
      const isSwitch = Math.abs(toY - p2Y) > 28;
      const lines = [
        `${minute}' ${att.club.name} triển khai tuần tự từ tuyến dưới: ${cb?.name ?? 'Trung vệ'} → ${passer?.name ?? 'tiền vệ trụ'} mở bóng đổi cánh cực thoáng cho ${playmaker?.name ?? 'đồng đội'}.`,
        `${minute}' ${cb?.name ?? 'Trung vệ'} cầm bóng tịnh tiến hút người, phối hợp tam giác qua ${passer?.name ?? 'tiền vệ'} rồi chuyền xuyên tuyến tới ${playmaker?.name ?? 'nhạc trưởng'} ở Half-Space.`,
        `${minute}' Nhịp chơi được kiểm soát chậm rãi bởi ${att.club.name}: ${passer?.name ?? 'Tiền vệ trụ'} giữ bóng La Pausa kéo giãn đội hình ${def.club.name} trước khi đẩy lên cho ${playmaker?.name ?? 'đồng đội'}.`,
        `${minute}' ${att.club.name} kiên nhẫn ban bật 3 chạm ở giữa sân tìm khe hở trước khối ${def.tactics.instructions.outOfPossession.lineOfEngagement === 'low_block' ? 'Low Block' : 'Mid Block'} của ${def.club.name}.`,
      ];
      session.events.push({
        minute,
        teamId: att.club.id,
        type: 'buildup',
        playerId: playmaker?.id,
        fromPlayerId: passer?.id,
        text: pickOne(lines),
        passFromX: p2X,
        passFromY: p2Y,
        ballX: toX,
        ballY: toY,
        waypoints: [
          { x: p1X, y: p1Y, playerId: cb?.id },
          { x: p2X, y: p2Y, playerId: passer?.id },
          { x: toX, y: toY, playerId: playmaker?.id, lofted: isSwitch },
        ],
      });
    } else if (roll < 0.56) {
      // 1v1 Dribble / Carry into Half-Space (pass + carry sequence!)
      const startX = homeHasBall ? 44 + Math.random() * 10 : 46 + Math.random() * 10;
      const fromX = homeHasBall ? 58 + Math.random() * 10 : 32 + Math.random() * 10;
      const toX = homeHasBall ? 76 + Math.random() * 10 : 14 + Math.random() * 10;
      const y = Math.random() < 0.5 ? 16 + Math.random() * 18 : 66 + Math.random() * 18;
      const carrier = winger ?? playmaker;
      const lines = [
        `${minute}' Pha đi bóng lắt léo! ${carrier?.name ?? 'Cầu thủ cánh'} (${att.club.name}) nhận bóng từ ${passer?.name ?? 'tuyến giữa'}, ngoặt bóng loại bỏ ${defender?.name ?? 'hậu vệ'} rồi xộc thẳng vào nách trung lộ.`,
        `${minute}' ${carrier?.name ?? 'Tiền đạo cánh'} tăng tốc bứt phá dọc hành lang biên, buộc ${defender?.name ?? 'hậu vệ biên'} của ${def.club.name} phải lùi sâu che chắn.`,
        `${minute}' ${playmaker?.name ?? 'Nhạc trưởng'} xoay người thoát áp lực cực mượt ở Zone 14, kéo bóng mở ra tình huống 3 đánh 3 cho ${att.club.name}!`,
      ];
      session.events.push({
        minute,
        teamId: att.club.id,
        type: 'dribble',
        playerId: carrier?.id,
        fromPlayerId: passer?.id,
        text: pickOne(lines),
        passFromX: fromX,
        passFromY: y,
        ballX: toX,
        ballY: y + (y < 50 ? 11 : -11),
        waypoints: [
          { x: startX, y: 45, playerId: passer?.id },
          { x: fromX, y, playerId: carrier?.id },
          { x: toX, y: y + (y < 50 ? 11 : -11), playerId: carrier?.id },
        ],
      });
    } else if (roll < 0.72) {
      // Cross / Cut-back cleared
      const wideY = Math.random() < 0.5 ? 8 : 92;
      const lines = [
        `${minute}' ${winger?.name ?? 'Cầu thủ biên'} (${att.club.name}) chồng biên tạt bóng xoáy vào cột gần, nhưng ${defender?.name ?? 'trung vệ'} bật cao đánh đầu giải nguy.`,
        `${minute}' Đường căng ngang Cut-back nguy hiểm của ${winger?.name ?? 'cầu thủ cánh'} hướng tới ${striker?.name ?? 'tiền đạo'}, rất may ${defender?.name ?? 'hậu vệ'} kịp phá bóng sát vạch 5m50!`,
        `${minute}' ${att.club.name} đưa bóng xuống đáy biên phải rồi treo bổng vào vòng cấm — hàng thủ ${def.club.name} bọc lót kín kẽ.`,
      ];
      session.events.push({
        minute,
        teamId: att.club.id,
        type: 'cross',
        playerId: defender?.id,
        fromPlayerId: winger?.id,
        text: pickOne(lines),
        passFromX: homeHasBall ? 86 : 14,
        passFromY: wideY,
        ballX: homeHasBall ? 89 : 11,
        ballY: 42 + Math.random() * 16,
        waypoints: [
          { x: homeHasBall ? 60 : 40, y: 45, playerId: playmaker?.id },
          { x: homeHasBall ? 86 : 14, y: wideY, playerId: winger?.id },
          { x: homeHasBall ? 89 : 11, y: 42 + Math.random() * 16, lofted: true, playerId: defender?.id },
        ],
      });
    } else if (roll < 0.90) {
      // Defensive interception / clean tackle
      const x = homeHasBall ? 60 + Math.random() * 18 : 22 + Math.random() * 18;
      const y = 24 + Math.random() * 52;
      const lines = [
        `${minute}' ĐỌC BÀI XUẤT SẮC! ${defender?.name ?? 'Tiền vệ trụ'} (${def.club.name}) cắt gọn đường chọc khe của ${playmaker?.name ?? 'đối phương'} ngay trước Zone 14.`,
        `${minute}' ${defender?.name ?? 'Hậu vệ'} (${def.club.name}) vào bóng chuẩn xác đoạt bóng trong chân ${striker?.name ?? 'tiền đạo'} và lập tức phát động phản công!`,
        `${minute}' Khối phòng ngự ${def.club.name} dịch chuyển cực kín kẽ, buộc ${att.club.name} phải chuyền ngược về tuyến dưới tái tổ chức.`,
      ];
      session.events.push({
        minute,
        teamId: def.club.id,
        type: 'interception',
        playerId: defender?.id,
        text: pickOne(lines),
        ballX: x,
        ballY: y,
      });
    } else {
      // Offside trap
      session.events.push({
        minute,
        teamId: def.club.id,
        type: 'offside',
        playerId: striker?.id,
        fromPlayerId: playmaker?.id,
        text: `${minute}' BẪY VIỆT VỊ! ${striker?.name ?? 'Tiền đạo'} (${att.club.name}) băng xuống đón đường chọc khe của ${playmaker?.name ?? 'đồng đội'} nhưng trọng tài biên đã phất cờ!`,
        passFromX: homeHasBall ? 60 : 40,
        passFromY: 45,
        ballX: homeHasBall ? 84 : 16,
        ballY: 38 + Math.random() * 24,
      });
    }
  }

  // Half-time whistle commentary
  if (minute === 45) {
    const totalP = Math.max(1, session.homePossTicks + session.awayPossTicks);
    const hPct = Math.round((session.homePossTicks / totalP) * 100);
    session.events.push({
      minute: 45,
      teamId: home.club.id,
      type: 'halftime',
      text: `45' HẾT HIỆP 1! ${home.club.name} ${session.homeGoals} - ${session.awayGoals} ${away.club.name} (Kiểm soát bóng ${hPct}% - ${100 - hPct}%, xG ${session.homeXg.toFixed(2)} - ${session.awayXg.toFixed(2)}).`,
      ballX: 50,
      ballY: 50,
    });
  }

  session.momentum *= 0.96;
  session.momentumHistory.push({ minute, value: Math.round(session.momentum) });

  if (minute >= 90) {
    session.finished = true;
    session.events.push({
      minute: 90,
      teamId: home.club.id,
      type: 'fulltime',
      text: `90' HẾT GIỜ! ${home.club.name} ${session.homeGoals} - ${session.awayGoals} ${away.club.name} (xG: ${session.homeXg.toFixed(2)} - ${session.awayXg.toFixed(2)}).`,
      ballX: 50,
      ballY: 50,
    });
  }

  return session;
}

export function simulateMatch(
  fixtureId: string,
  homeClub: Club,
  awayClub: Club,
  homeTactics: Tactics,
  awayTactics: Tactics,
  allPlayersById: Record<string, Player>
): MatchResult {
  const session = createLiveMatchSession(
    fixtureId,
    homeClub,
    awayClub,
    homeTactics,
    awayTactics,
    allPlayersById
  );
  while (!session.finished) {
    stepMatchMinute(session, allPlayersById, null);
  }
  return extractMatchResult(session);
}
