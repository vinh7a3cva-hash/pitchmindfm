import type { Club, Fixture, League, Player, TrophyRecord } from '../types/game';
import { computeStandings, generateLeagueFixtures } from './seasonEngine';

/**
 * Generates double-round-robin league fixtures for all 11 world leagues so
 * every league runs a living table, top scorers, and champions in parallel.
 */
export function generateAllWorldFixtures(
  leagues: League[],
  clubsById: Record<string, Club>
): Record<string, Fixture[]> {
  const byLeague: Record<string, Fixture[]> = {};
  for (const lg of leagues) {
    const clubIds = Object.values(clubsById)
      .filter((c) => c.leagueId === lg.id)
      .map((c) => c.id);
    if (clubIds.length >= 2) {
      byLeague[lg.id] = generateLeagueFixtures(lg.id, clubIds);
    }
  }
  return byLeague;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function samplePoisson(lambda: number): number {
  const L = Math.exp(-clamp(lambda, 0.12, 4.5));
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= Math.random();
  } while (p > L && k < 8);
  return k - 1;
}

/**
 * Fast, statistically calibrated weekly match simulator for the 10 non-active world leagues.
 * Updates league fixtures, goals, assists, appearances, and ratings so world standings,
 * Golden Boot, and Ballon d'Or reflect all 11 leagues authentically.
 */
export function simulateOtherLeaguesForWeek(
  week: number,
  activeLeagueId: string,
  worldFixturesByLeague: Record<string, Fixture[]>,
  clubsById: Record<string, Club>,
  playersById: Record<string, Player>
): Record<string, Fixture[]> {
  const nextWorld: Record<string, Fixture[]> = {};

  // Index club players once for O(1) lookup during the week's ~85 background matches
  const squadByClub: Record<string, Player[]> = {};
  for (const p of Object.values(playersById)) {
    if (!p.clubId || p.leagueId === activeLeagueId) continue;
    if (!squadByClub[p.clubId]) squadByClub[p.clubId] = [];
    squadByClub[p.clubId].push(p);
  }
  for (const arr of Object.values(squadByClub)) {
    arr.sort((a, b) => b.ca - a.ca);
  }

  for (const [leagueId, list] of Object.entries(worldFixturesByLeague)) {
    if (leagueId === activeLeagueId) {
      nextWorld[leagueId] = list;
      continue;
    }

    let changed = false;
    const updatedList = list.map((fx) => {
      if (fx.week !== week || fx.played) return fx;
      const home = clubsById[fx.homeClubId];
      const away = clubsById[fx.awayClubId];
      if (!home || !away) return fx;
      changed = true;

      const diff = home.avgOvrTop11 - away.avgOvrTop11;
      // Home advantage ~ +0.28 expected goals; OVR diff scales sensibly
      const homeLambda = clamp(1.45 + diff * 0.065 + (Math.random() - 0.5) * 0.35, 0.3, 3.6);
      const awayLambda = clamp(1.12 - diff * 0.065 + (Math.random() - 0.5) * 0.35, 0.25, 3.3);

      const hg = samplePoisson(homeLambda);
      const ag = samplePoisson(awayLambda);

      attributeBackgroundMatchStats(squadByClub[home.id] ?? [], hg, hg > ag ? 1 : hg === ag ? 0 : -1);
      attributeBackgroundMatchStats(squadByClub[away.id] ?? [], ag, ag > hg ? 1 : ag === hg ? 0 : -1);

      return {
        ...fx,
        played: true,
        homeGoals: hg,
        awayGoals: ag,
      };
    });

    nextWorld[leagueId] = changed ? updatedList : list;
  }

  return nextWorld;
}

function attributeBackgroundMatchStats(squad: Player[], goals: number, outcome: 1 | 0 | -1): void {
  if (squad.length === 0) return;
  const starters = squad.slice(0, 11);

  for (const p of starters) {
    p.appearances = (p.appearances ?? 0) + 1;
    const baseRat = 6.55 + outcome * 0.35 + (p.ca - 74) * 0.014 + (Math.random() - 0.5) * 0.7;
    const rat = Number(clamp(baseRat, 5.2, 9.4).toFixed(1));
    const recent = [...(p.recentRatings ?? []), rat].slice(-8);
    p.recentRatings = recent;
    p.avgRating = Number((recent.reduce((a, b) => a + b, 0) / recent.length).toFixed(2));
  }

  if (goals <= 0) return;

  const attackers = starters.filter((p) => ['ST', 'W', 'AM'].includes(p.positionGroup));
  const creators = starters.filter((p) => ['AM', 'W', 'CM', 'ST', 'DEF'].includes(p.positionGroup));
  const goalPool = attackers.length > 0 ? attackers : starters.slice(1);
  const assistPool = creators.length > 0 ? creators : starters.slice(1);

  for (let g = 0; g < goals; g++) {
    // Weighted toward higher CA strikers/wingers
    const scorer = pickWeightedByAttack(goalPool);
    if (scorer) {
      scorer.goals = (scorer.goals ?? 0) + 1;
      const bumped = Number(clamp((scorer.avgRating ?? 6.8) + 0.35, 5.5, 9.6).toFixed(2));
      scorer.avgRating = bumped;
    }
    if (Math.random() < 0.76) {
      const candidates = assistPool.filter((p) => p.id !== scorer?.id);
      const assister = pickWeightedByAttack(candidates.length > 0 ? candidates : assistPool);
      if (assister && assister.id !== scorer?.id) {
        assister.assists = (assister.assists ?? 0) + 1;
      }
    }
  }
}

function pickWeightedByAttack(players: Player[]): Player | undefined {
  if (players.length === 0) return undefined;
  let total = 0;
  const weights = players.map((p) => {
    const posMult =
      p.positionGroup === 'ST' ? 2.6 : p.positionGroup === 'W' ? 1.8 : p.positionGroup === 'AM' ? 1.6 : 0.7;
    const w = Math.max(0.2, ((p.ca - 50) / 25) * posMult);
    total += w;
    return w;
  });
  let r = Math.random() * total;
  for (let i = 0; i < players.length; i++) {
    r -= weights[i];
    if (r <= 0) return players[i];
  }
  return players[0];
}

/**
 * Records league champions for the other 10 world leagues at season end.
 */
export function collectWorldLeagueChampions(
  seasonYear: number,
  activeLeagueId: string,
  leagues: League[],
  clubsById: Record<string, Club>,
  worldFixturesByLeague: Record<string, Fixture[]>
): TrophyRecord[] {
  const records: TrophyRecord[] = [];
  for (const lg of leagues) {
    if (lg.id === activeLeagueId) continue;
    const fxs = worldFixturesByLeague[lg.id];
    if (!fxs || fxs.length === 0) continue;
    const lgClubs = Object.values(clubsById).filter((c) => c.leagueId === lg.id);
    const standings = computeStandings(lgClubs, fxs);
    if (standings[0] && standings[0].played > 0) {
      records.push({
        seasonYear,
        competitionName: lg.name,
        clubId: standings[0].clubId,
        clubName: standings[0].clubName,
      });
    }
  }
  return records;
}
