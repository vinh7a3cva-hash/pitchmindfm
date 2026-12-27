import type {
  MatchResult,
  MatchStats,
  Player,
  TeamInstructions,
} from '../../types/game';
import { clamp, type LiveMatchSession } from './matchMath';

/**
 * Applies a live tactical tweak from the user during the match.
 */
export function applyLiveTacticChange(
  session: LiveMatchSession,
  side: 'home' | 'away',
  patch: Partial<TeamInstructions> & {
    whenLost?: 'counter_press' | 'regroup';
    whenWon?: 'counter' | 'hold_shape';
    lineOfEngagement?: 'low_block' | 'mid_block' | 'high_press';
    tackling?: 'stay_on_feet' | 'standard' | 'get_stuck_in';
    wasteTime?: boolean;
  }
): LiveMatchSession {
  const team = session[side];
  const ins = team.tactics.instructions;
  if (patch.mentality) ins.mentality = patch.mentality;
  if (patch.whenLost) ins.inTransition.whenLost = patch.whenLost;
  if (patch.whenWon) ins.inTransition.whenWon = patch.whenWon;
  if (patch.lineOfEngagement) ins.outOfPossession.lineOfEngagement = patch.lineOfEngagement;
  if (patch.tackling) ins.outOfPossession.tackling = patch.tackling;
  if (patch.wasteTime !== undefined) team.wasteTime = patch.wasteTime;
  return session;
}

/**
 * Applies a live Touchline Shout with real momentum/retaliation impact (8-min cooldown).
 */
export function applyLiveShout(
  session: LiveMatchSession,
  side: 'home' | 'away',
  shoutType: 'encourage' | 'demand_more' | 'focus' | 'calm_down' | 'praise'
): boolean {
  const team = session[side];
  if (session.minute - team.lastShoutMinute < 8) return false;
  team.lastShoutMinute = session.minute;
  const dir = side === 'home' ? 1 : -1;

  const labels: Record<typeof shoutType, string> = {
    encourage: 'Encourage (Động viên toàn đội)',
    demand_more: 'Demand More (Đòi hỏi quyết tâm hơn)',
    focus: 'Focus (Tập trung giữ cự ly)',
    calm_down: 'Calm Down (Hạ nhiệt, tránh thẻ đỏ)',
    praise: 'Praise (Khen ngợi tinh thần)',
  };

  if (shoutType === 'encourage' || shoutType === 'demand_more') {
    session.momentum = clamp(session.momentum + dir * 12, -100, 100);
  } else if (shoutType === 'praise') {
    session.momentum = clamp(session.momentum + dir * 8, -100, 100);
  } else if (shoutType === 'calm_down') {
    team.retaliationWindow = {};
    session.momentum = clamp(session.momentum + dir * 5, -100, 100);
  } else if (shoutType === 'focus') {
    for (const pid of Object.keys(team.mentalFatigue)) {
      team.mentalFatigue[pid] = Math.max(0, team.mentalFatigue[pid] - 10);
    }
    session.momentum = clamp(session.momentum + dir * 6, -100, 100);
  }

  session.events.push({
    minute: Math.max(1, session.minute),
    teamId: team.club.id,
    type: 'shout',
    text: `${Math.max(1, session.minute)}' [Chỉ đạo đường biên] HLV ${team.club.name} hô: "${labels[shoutType]}"!`,
    ballX: 50,
    ballY: 96,
  });
  return true;
}

/**
 * Performs a live substitution (max 5 per match).
 */
export function makeLiveSubstitution(
  session: LiveMatchSession,
  side: 'home' | 'away',
  outSlotId: string,
  inPlayerId: string,
  allPlayersById: Record<string, Player>
): boolean {
  const team = session[side];
  if (team.subsUsed >= 5) return false;
  const slot = team.tactics.startingXI.find((s) => s.slotId === outSlotId);
  if (!slot || team.redCardIds.includes(slot.playerId)) return false;
  if (!team.tactics.substitutes.includes(inPlayerId)) return false;

  const outP = allPlayersById[slot.playerId];
  const inP = allPlayersById[inPlayerId];
  if (!inP || (inP.injuredWeeks ?? 0) > 0 || (inP.suspendedMatches ?? 0) > 0) return false;

  slot.playerId = inPlayerId;
  team.tactics.substitutes = team.tactics.substitutes.filter((id) => id !== inPlayerId);
  team.stamina[inPlayerId] = 100;
  team.mentalFatigue[inPlayerId] = 0;
  team.ratings[inPlayerId] = 6.5;
  team.subsUsed += 1;

  session.events.push({
    minute: Math.max(1, session.minute),
    teamId: team.club.id,
    type: 'sub',
    playerId: inPlayerId,
    text: `${Math.max(1, session.minute)}' Thay người (${team.club.name}): ${inP.name} vào thay ${outP?.name ?? ''} (Fresh Legs).`,
    ballX: 50,
    ballY: 96,
  });
  return true;
}

/**
 * Swaps two active players' positions on the pitch during a live match.
 */
export function swapLivePositions(
  session: LiveMatchSession,
  side: 'home' | 'away',
  slotIdA: string,
  slotIdB: string,
  allPlayersById: Record<string, Player>
): boolean {
  if (!slotIdA || !slotIdB || slotIdA === slotIdB) return false;
  const team = session[side];
  const slotA = team.tactics.startingXI.find((s) => s.slotId === slotIdA);
  const slotB = team.tactics.startingXI.find((s) => s.slotId === slotIdB);
  if (!slotA || !slotB) return false;
  if (team.redCardIds.includes(slotA.playerId) || team.redCardIds.includes(slotB.playerId)) {
    return false;
  }

  const pA = allPlayersById[slotA.playerId];
  const pB = allPlayersById[slotB.playerId];
  const tmp = slotA.playerId;
  slotA.playerId = slotB.playerId;
  slotB.playerId = tmp;

  session.events.push({
    minute: Math.max(1, session.minute),
    teamId: team.club.id,
    type: 'shout',
    text: `${Math.max(1, session.minute)}' [Đảo vị trí] HLV ${team.club.name} đổi chỗ ${pA?.name ?? ''} (${slotB.label}) ↔ ${pB?.name ?? ''} (${slotA.label})!`,
    ballX: 50,
    ballY: 50,
  });
  return true;
}

export function extractMatchResult(session: LiveMatchSession): MatchResult {
  const totalPoss = Math.max(1, session.homePossTicks + session.awayPossTicks);
  const homePossPct = Math.round((session.homePossTicks / totalPoss) * 100);

  const playerRatings: Record<string, number> = {};
  const staminaEnd: Record<string, number> = {};
  for (const side of [session.home, session.away]) {
    for (const [pid, rat] of Object.entries(side.ratings)) {
      playerRatings[pid] = Number(clamp(rat, 4.0, 10.0).toFixed(1));
    }
    for (const [pid, st] of Object.entries(side.stamina)) {
      staminaEnd[pid] = Math.round(st);
    }
  }

  const stats: MatchStats = {
    homePossession: homePossPct,
    awayPossession: 100 - homePossPct,
    homeShots: session.homeShots,
    awayShots: session.awayShots,
    homeShotsOnTarget: session.homeShotsOnTarget,
    awayShotsOnTarget: session.awayShotsOnTarget,
    homeXg: Number(session.homeXg.toFixed(2)),
    awayXg: Number(session.awayXg.toFixed(2)),
    homeCorners: session.homeCorners,
    awayCorners: session.awayCorners,
    homeFouls: session.homeFouls,
    awayFouls: session.awayFouls,
    momentum: Math.round(session.momentum),
  };

  return {
    fixtureId: session.fixtureId,
    homeClubId: session.home.club.id,
    awayClubId: session.away.club.id,
    homeGoals: session.homeGoals,
    awayGoals: session.awayGoals,
    stats,
    events: session.events,
    playerRatings,
    yellowCardPlayerIds: [...session.home.yellowCards, ...session.away.yellowCards],
    redCards: session.redCards,
    injuries: session.injuries,
    goalScorers: session.goalScorers,
    staminaEnd,
  };
}
