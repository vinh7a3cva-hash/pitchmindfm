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

export function getEffectiveRating(
  p: Player,
  fit: number,
  stamina: number,
  mentalFatigue: number,
  momentumFactor: number
): number {
  const formArr = p.recentRatings && p.recentRatings.length > 0 ? p.recentRatings : [6.7];
  const avgForm = formArr.reduce((a, b) => a + b, 0) / formArr.length;
  const formMod = clamp(0.92 + (avgForm - 6.0) * 0.08, 0.9, 1.1);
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

  return {
    atk,
    mid,
    def,
    gk: gkRating,
    press: (pressSum / Math.max(1, activeSlots.length - 4)) + (ins.outOfPossession.triggerPress === 'more' ? 4 : 0),
    buildUp: buildUpSum / Math.max(1, defCnt + 1),
    activeSlots,
    audit,
  };
}
