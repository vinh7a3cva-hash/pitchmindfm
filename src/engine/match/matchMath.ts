import type {
  Club,
  MatchEvent,
  Player,
  Tactics,
} from '../../types/game';
import { getPositionFit, runSpatialAudit } from '../formations';
import type { DerbyInfo } from '../rivalryEngine';

export interface TeamRuntime {
  club: Club;
  tactics: Tactics;
  stamina: Record<string, number>;
  mentalFatigue: Record<string, number>;
  ratings: Record<string, number>;
  yellowCards: string[];
  redCardIds: string[];
  retaliationWindow: Record<string, number>;
  subsUsed: number;
  wasteTime: boolean;
  lastShoutMinute: number;
  familiarityBonus: number; // -2.5 (Awkward) to +3.5 (Fluid + high morale)
}

export interface LiveMatchSession {
  fixtureId: string;
  minute: number;
  finished: boolean;
  home: TeamRuntime;
  away: TeamRuntime;
  homeGoals: number;
  awayGoals: number;
  homePossTicks: number;
  awayPossTicks: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeXg: number;
  awayXg: number;
  homeCorners: number;
  awayCorners: number;
  homeFouls: number;
  awayFouls: number;
  momentum: number; // -100 (away) to +100 (home)
  momentumHistory: { minute: number; value: number }[];
  derbyInfo?: DerbyInfo | null;
  foulBoost?: number;
  events: MatchEvent[];
  redCards: { playerId: string; banMatches: number; reason: string }[];
  injuries: { playerId: string; type: string; weeksOut: number }[];
  goalScorers: { playerId: string; assistPlayerId?: string; minute: number; teamId: string }[];
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

export function pickWeighted<T>(items: T[], weights: number[]): T {
  const total = weights.reduce((a, b) => a + Math.max(0.01, b), 0);
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= Math.max(0.01, weights[i]);
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function pickOne<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function pickRolePlayer(
  activeSlots: TeamRuntime['tactics']['startingXI'],
  allPlayersById: Record<string, Player>,
  groups: string[]
): Player | undefined {
  const matches = activeSlots
    .filter((s) => groups.includes(s.positionGroup))
    .map((s) => allPlayersById[s.playerId])
    .filter(Boolean);
  if (matches.length > 0) return pickOne(matches);
  const outfield = activeSlots
    .filter((s) => s.positionGroup !== 'GK')
    .map((s) => allPlayersById[s.playerId])
    .filter(Boolean);
  return outfield.length > 0 ? pickOne(outfield) : undefined;
}

export interface PlayerFormInfo {
  tier: 'superb' | 'good' | 'steady' | 'poor' | 'slump';
  arrow: string;
  label: string;
  avgRating: number;
  multiplier: number;
  textClass: string;
  badgeClass: string;
}

/**
 * Computes a player's live Match Form (5 tiers, like FM / eFootball form arrows)
 * from recent match ratings (last 5 games) with preseason morale fallback.
 */
export function getPlayerForm(p: Player): PlayerFormInfo {
  const ratings = p.recentRatings && p.recentRatings.length > 0 ? p.recentRatings.slice(-5) : null;
  let avg: number;
  if (ratings) {
    avg = ratings.reduce((a, b) => a + b, 0) / ratings.length;
  } else {
    // Preseason sharpness derived from morale + deterministic minor variance
    const m = p.morale ?? 78;
    avg = clamp(6.2 + (m - 60) * 0.025, 5.8, 7.6);
  }
  const avgRounded = Number(avg.toFixed(1));

  if (avg >= 7.45) {
    return {
      tier: 'superb',
      arrow: '↑↑',
      label: 'Đỉnh cao',
      avgRating: avgRounded,
      multiplier: 1.07,
      textClass: 'text-emerald-400',
      badgeClass: 'bg-emerald-500/20 border-emerald-500/45 text-emerald-300',
    };
  }
  if (avg >= 6.95) {
    return {
      tier: 'good',
      arrow: '↑',
      label: 'Tốt',
      avgRating: avgRounded,
      multiplier: 1.03,
      textClass: 'text-sky-400',
      badgeClass: 'bg-sky-500/20 border-sky-500/40 text-sky-300',
    };
  }
  if (avg >= 6.35) {
    return {
      tier: 'steady',
      arrow: '→',
      label: 'Ổn định',
      avgRating: avgRounded,
      multiplier: 1.0,
      textClass: 'text-slate-300',
      badgeClass: 'bg-slate-800 border-slate-700 text-slate-300',
    };
  }
  if (avg >= 5.95) {
    return {
      tier: 'poor',
      arrow: '↓',
      label: 'Giảm sút',
      avgRating: avgRounded,
      multiplier: 0.95,
      textClass: 'text-amber-400',
      badgeClass: 'bg-amber-500/20 border-amber-500/40 text-amber-300',
    };
  }
  return {
    tier: 'slump',
    arrow: '↓↓',
    label: 'Sa sút',
    avgRating: avgRounded,
    multiplier: 0.91,
    textClass: 'text-rose-400',
    badgeClass: 'bg-rose-500/20 border-rose-500/45 text-rose-300',
  };
}

export function getEffectiveRating(
  p: Player,
  fit: number,
  stamina: number,
  mentalFatigue: number,
  momentumFactor: number
): number {
  const formMod = getPlayerForm(p).multiplier;
  const moraleMod = clamp(0.93 + ((p.morale ?? 75) / 100) * 0.14, 0.92, 1.08);
  const physMod = stamina >= 60 ? 1.0 : clamp(1.0 - 0.0075 * (60 - stamina), 0.68, 1.0);
  const mentMod = mentalFatigue <= 65 ? 1.0 : clamp(1.0 - 0.005 * (mentalFatigue - 65), 0.78, 1.0);
  const attBonus = 1.0 + ((p.hiddenAttributes?.matchAttitude ?? 12) - 12) * 0.004;
  const obedBonus = 1.0 + ((p.hiddenAttributes?.tacticalObedience ?? 12) - 12) * 0.003;
  return p.ca * fit * formMod * moraleMod * physMod * mentMod * momentumFactor * attBonus * obedBonus;
}

export function computeLineRatings(
  team: TeamRuntime,
  allPlayersById: Record<string, Player>,
  isHome: boolean,
  momentum: number
) {
  const redSet = new Set(team.redCardIds);
  const activeSlots = team.tactics.startingXI.filter((s) => !redSet.has(s.playerId));
  const audit = runSpatialAudit(team.tactics);
  const momSide = isHome ? momentum : -momentum;
  const momMod = clamp(1.0 + momSide * 0.0008, 0.93, 1.07);

  let defSum = 0, defCnt = 0;
  let midSum = 0, midCnt = 0;
  let atkSum = 0, atkCnt = 0;
  let gkRating = 65;
  let pressSum = 0;
  let buildUpSum = 0;

  for (const s of activeSlots) {
    const p = allPlayersById[s.playerId];
    if (!p) continue;
    const fit = getPositionFit(p, s.positionGroup, s.label);
    const stam = team.stamina[p.id] ?? 100;
    const ment = team.mentalFatigue[p.id] ?? 0;
    const eff = getEffectiveRating(p, fit, stam, ment, momMod);
    const tunnelPenalty = momSide < -50 && p.attributes.mental.composure < 65 ? 0.88 : 1.0;

    if (s.positionGroup === 'GK') {
      const gkTraitBonus = p.traits.includes('rushes_out_of_goal') ? 2.2 : 0;
      gkRating = eff + gkTraitBonus;
      buildUpSum += p.attributes.goalkeeping.kicking * 0.65 + (p.traits.includes('long_flat_kicks') ? 4 : 0);
    } else if (s.positionGroup === 'DEF') {
      const defTraitBonus =
        (p.traits.includes('marks_opponent_tightly') ? 1.8 : 0) +
        (p.traits.includes('stays_back_at_all_times') ? 1.6 : 0) +
        (p.traits.includes('anticipates_interceptions') ? 1.8 : 0) +
        (p.traits.includes('aerial_dominance') ? 1.5 : 0) +
        (p.traits.includes('does_not_dive_into_tackles') ? 1.2 : 0);
      defSum += eff + defTraitBonus;
      defCnt++;
      buildUpSum +=
        (p.attributes.technical.shortPassing + p.attributes.mental.composure) * 0.5 * tunnelPenalty +
        (p.traits.includes('brings_ball_out_of_defence') ? 5 : 0);
    } else if (s.positionGroup === 'DM' || s.positionGroup === 'CM') {
      const midDefBonus =
        (p.traits.includes('anticipates_interceptions') ? 1.5 : 0) +
        (p.traits.includes('stays_back_at_all_times') ? 1.5 : 0);
      midSum += eff * tunnelPenalty + midDefBonus;
      midCnt++;
      pressSum +=
        (p.attributes.mental.workRate + p.attributes.physical.stamina) * 0.52 +
        (p.traits.includes('uses_cover_shadow') ? 4.5 : 0) +
        (p.traits.includes('dives_into_tackles') ? 3.5 : 0);
    } else {
      atkSum += eff * tunnelPenalty;
      atkCnt++;
      pressSum +=
        (p.attributes.mental.workRate + p.attributes.physical.pace) * 0.52 +
        (p.traits.includes('uses_cover_shadow') ? 4 : 0);
    }
  }

  const ins = team.tactics.instructions;
  const dmCount = activeSlots.filter((s) => s.positionGroup === 'DM').length;
  const amCount = activeSlots.filter((s) => s.positionGroup === 'AM').length;

  let atk = (atkCnt > 0 ? atkSum / atkCnt : 50) + team.familiarityBonus;
  let mid = (midCnt > 0 ? midSum / midCnt : 50) + Math.min(3.0, amCount * 1.8) + team.familiarityBonus;
  let def = (defCnt > 0 ? defSum / defCnt : 50) + Math.min(4.0, dmCount * 2.2) + team.familiarityBonus * 0.8;

  const missingPlayers = 11 - activeSlots.length;
  if (missingPlayers > 0) {
    def -= missingPlayers * 5.5;
    mid -= missingPlayers * 6.0;
    atk -= missingPlayers * 4.0;
  }

  if (ins.mentality === 'attacking') { atk += 5.5; def -= 3.5; }
  else if (ins.mentality === 'positive') { atk += 3.2; def -= 1.4; }
  else if (ins.mentality === 'defensive') { def += 3.8; atk -= 2.5; }
  else if (ins.mentality === 'very_defensive') { def += 6.0; atk -= 5.0; }

  if (ins.inPossession.passingDirectness === 'shorter') mid += 2.5;
  if (ins.inPossession.workBallIntoBox) atk += 1.5;
  if (ins.inTransition.whenLost === 'counter_press') { mid += 2.5; atk += 1.2; }
  if (audit.hasDmZone14) def += 2.0;
  if (audit.congestedZones.length > 0) atk -= Math.min(3.0, audit.congestedZones.length * 1.2);

  // Player Playstyle -> Team Tactical Execution Impact (shapes how the XI actually plays!)
  let psAtk = 0;
  let psMid = 0;
  let psDef = 0;
  let psPress = 0;
  let psBuildUp = 0;
  let ballPlayersCount = 0;
  let playmakersCount = 0;
  let wideRunnersCount = 0;

  for (const s of activeSlots) {
    const p = allPlayersById[s.playerId];
    const ps = (p?.playstyle?.name ?? '').toLowerCase();
    if (!ps) continue;

    if (ps.includes('ball-playing') || ps.includes('chơi chân') || ps.includes('sweeper keeper') || ps.includes('thủ môn quét')) {
      ballPlayersCount++;
      psBuildUp += ins.inPossession.playOutOfDefence ? 2.6 : 1.0;
      psMid += 0.7;
    }
    if (ps.includes('stopper') || ps.includes('đánh chặn') || ps.includes('full-back') || ps.includes('biên phòng ngự')) {
      psDef += ins.outOfPossession.lineOfEngagement !== 'high_press' ? 1.4 : 0.6;
    }
    if (ps.includes('anchor') || ps.includes('mỏ neo') || ps.includes('ball-winning') || ps.includes('máy quét')) {
      psDef += 1.6;
      psPress += ins.inTransition.whenLost === 'counter_press' ? 2.2 : 0.9;
    }
    if (ps.includes('deep-lying') || ps.includes('dlp') || ps.includes('playmaker') || ps.includes('nhạc trưởng') || ps.includes('số 10')) {
      playmakersCount++;
      psMid += ins.inPossession.passingDirectness === 'shorter' ? 2.0 : 1.1;
      psBuildUp += 1.4;
      if (ins.inPossession.workBallIntoBox) psAtk += 1.0;
    }
    if (ps.includes('box-to-box') || ps.includes('con thoi') || ps.includes('mezzala') || ps.includes('hành lang trong')) {
      psMid += 1.1;
      psAtk += 0.8;
      psPress += 1.8;
    }
    if (ps.includes('inside forward') || ps.includes('inverted winger') || ps.includes('bó trong') || ps.includes('cắt trong')) {
      psAtk += ins.inPossession.passIntoSpace || ins.inTransition.whenWon === 'counter' ? 1.9 : 1.2;
      if (ins.inPossession.width === 'wide' && !ins.inPossession.overlap) psAtk -= 0.7;
    }
    if (ps.includes('classic winger') || ps.includes('bám biên') || ps.includes('wing-back') || ps.includes('biên tấn công')) {
      wideRunnersCount++;
      psAtk += ins.inPossession.width === 'wide' || ins.inPossession.overlap ? 1.8 : 0.7;
    }
    if (ps.includes('poacher') || ps.includes('sát thủ') || ps.includes('advanced forward') || ps.includes('phá bẫy')) {
      psAtk += ins.inPossession.passIntoSpace || ins.inPossession.workBallIntoBox ? 2.1 : 1.2;
    }
    if (ps.includes('target forward') || ps.includes('mục tiêu')) {
      psAtk += ins.inPossession.passingDirectness === 'direct' || wideRunnersCount > 0 ? 2.2 : 0.6;
    }
    if (ps.includes('false 9') || ps.includes('lùi làm tường') || ps.includes('shadow striker')) {
      psMid += 1.5;
      psAtk += 1.3;
    }
    if (ps.includes('pressing forward')) {
      psPress += 3.2;
      psAtk += 1.0;
    }
  }

  // Tactical friction when team instructions clash with the XI's playstyles
  if (ins.inPossession.playOutOfDefence && ballPlayersCount === 0) {
    psBuildUp -= 3.2;
  }
  if (ins.inPossession.passingDirectness === 'shorter' && playmakersCount === 0) {
    psMid -= 2.2;
  }
  if (ins.inPossession.width === 'wide' && wideRunnersCount === 0) {
    psAtk -= 2.0;
  }

  atk += clamp(psAtk, -4.5, 6.0);
  mid += clamp(psMid, -4.0, 5.5);
  def += clamp(psDef, -3.0, 5.0);

  return {
    atk,
    mid,
    def,
    gk: gkRating,
    press:
      pressSum / Math.max(1, activeSlots.length - 4) +
      (ins.outOfPossession.triggerPress === 'more' ? 4 : 0) +
      clamp(psPress, 0, 6.5),
    buildUp: buildUpSum / Math.max(1, defCnt + 1) + clamp(psBuildUp, -4.0, 6.5),
    activeSlots,
    audit,
  };
}
