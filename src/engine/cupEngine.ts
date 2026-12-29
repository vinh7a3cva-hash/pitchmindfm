import type { Club, CupCompetition, CupMatch, Player, Tactics } from '../types/game';
import { simulateMatch } from './matchEngine';
import { autoPickTactics } from './formations';

// Real UEFA Champions League / Europa League Swiss Format (36 European Teams):
// MD1-MD8 League Phase: Weeks 2, 4, 6, 8, 10, 12, 14, 16
// Play-off (Ranks 9-24, 2 Legs): Weeks 19 & 20
// Round of 16 (Top 8 + 8 Play-off Winners, 2 Legs): Weeks 22 & 23
// Quarter-Finals (2 Legs): Weeks 25 & 26 | Semi-Finals (2 Legs): Weeks 28 & 29
// Final (1 Leg Showpiece): Week 30
// (Fits smoothly inside every league including 16-team 30-week leagues!)
export const UCL_SWISS_MD_WEEKS = [2, 4, 6, 8, 10, 12, 14, 16];
export const UCL_KO_WEEKS = [19, 22, 25, 28, 30];
export const UCL_KO_LEG_WEEKS: [number, number | null][] = [
  [19, 20], // Play-off (2 legs)
  [22, 23], // Round of 16 (2 legs)
  [25, 26], // Quarter-Finals (2 legs)
  [28, 29], // Semi-Finals (2 legs)
  [30, null], // Final (1 leg)
];
export const UCL_KO_ROUND_NAMES: CupMatch['roundName'][] = [
  'Play-off',
  'Vòng 1/8',
  'Tứ kết',
  'Bán kết',
  'Chung kết',
];

const DOMESTIC_ROUND_NAMES: CupMatch['roundName'][] = ['Vòng 1/8', 'Tứ kết', 'Bán kết', 'Chung kết'];
export const DOMESTIC_WEEKS = [6, 13, 21, 27];

const NON_EUROPEAN_LEAGUE_IDS = new Set(['lg_roshn_saudi_league', 'lg_mls']);

export const CUP_PRIZE_EUR: Record<'ucl' | 'uel' | 'domestic_cup', number[]> = {
  // Play-off, R16, QF, SF, Final
  ucl: [5_000_000, 12_500_000, 15_000_000, 18_500_000, 25_000_000],
  uel: [2_000_000, 4_500_000, 6_000_000, 8_500_000, 13_000_000],
  domestic_cup: [1_500_000, 3_000_000, 6_000_000, 15_000_000],
};

export interface SwissStandingRow {
  rank: number;
  clubId: string;
  clubName: string;
  leagueName: string;
  pot: 1 | 2 | 3 | 4;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
  zone: 'top8' | 'playoff' | 'eliminated';
}

/**
 * Generates an exact 8-matchday Swiss League Phase schedule for 36 teams
 * using interleaved Pot seeding + Circle Method (18 matches/MD, 8 unique opponents/team, 4H/4A balance).
 */
function createSwissEuropeanCompetition(
  cupId: 'ucl' | 'uel',
  name: string,
  seasonYear: number,
  qualifiedClubIds: string[]
): CupCompetition {
  const clubIds = qualifiedClubIds.slice(0, 36);
  const participants: { clubId: string; pot: 1 | 2 | 3 | 4 }[] = clubIds.map((clubId, idx) => ({
    clubId,
    pot: (Math.min(4, Math.floor(idx / 9) + 1) as 1 | 2 | 3 | 4),
  }));

  // Interleave Pots (P1_0, P2_0, P3_0, P4_0, P1_1, ...) so every team faces a realistic mix of Pots 1-4
  const circle: string[] = [];
  for (let i = 0; i < 9; i++) {
    for (let pot = 0; pot < 4; pot++) {
      const idx = pot * 9 + i;
      if (clubIds[idx]) circle.push(clubIds[idx]);
    }
  }
  if (circle.length % 2 !== 0) circle.pop();

  const n = circle.length;
  const half = n / 2;
  const matches: CupMatch[] = [];

  for (let md = 0; md < 8; md++) {
    const week = UCL_SWISS_MD_WEEKS[md];
    for (let i = 0; i < half; i++) {
      const t1 = circle[i];
      const t2 = circle[n - 1 - i];
      const flip = (md + i) % 2 === 1;
      const homeClubId = flip ? t2 : t1;
      const awayClubId = flip ? t1 : t2;
      matches.push({
        id: `${cupId}_${seasonYear}_md${md + 1}_m${i}`,
        cupId,
        phase: 'league',
        matchday: md + 1,
        roundName: 'Vòng phân hạng',
        roundIndex: -1,
        week,
        homeClubId,
        awayClubId,
        played: false,
      });
    }
    const last = circle.pop()!;
    circle.splice(1, 0, last);
  }

  return {
    id: cupId,
    name,
    seasonYear,
    format: 'swiss',
    participants,
    matches,
  };
}

function createKnockoutBracket(
  cupId: 'ucl' | 'domestic_cup',
  name: string,
  seasonYear: number,
  qualifiedClubIds: string[]
): CupCompetition {
  const teams = [...qualifiedClubIds].slice(0, 16);
  for (let i = teams.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [teams[i], teams[j]] = [teams[j], teams[i]];
  }

  const matches: CupMatch[] = [];
  for (let i = 0; i < Math.floor(teams.length / 2); i++) {
    matches.push({
      id: `${cupId}_${seasonYear}_r0_m${i}`,
      cupId,
      phase: 'knockout',
      roundName: DOMESTIC_ROUND_NAMES[0],
      roundIndex: 0,
      week: DOMESTIC_WEEKS[0],
      homeClubId: teams[i * 2],
      awayClubId: teams[i * 2 + 1],
      played: false,
    });
  }

  return { id: cupId, name, seasonYear, format: 'knockout', matches };
}

export function computeSwissStandings(
  cup: CupCompetition,
  clubsById: Record<string, Club>
): SwissStandingRow[] {
  const partList = cup.participants ?? [];
  const map: Record<string, SwissStandingRow> = {};

  for (const pt of partList) {
    const club = clubsById[pt.clubId];
    if (!club) continue;
    map[pt.clubId] = {
      rank: 0,
      clubId: pt.clubId,
      clubName: club.name,
      leagueName: club.leagueName,
      pot: pt.pot,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
      form: [],
      zone: 'eliminated',
    };
  }

  const leagueMatches = cup.matches
    .filter((m) => m.phase === 'league' && m.played && m.homeGoals !== undefined && m.awayGoals !== undefined)
    .sort((a, b) => (a.matchday ?? 0) - (b.matchday ?? 0));

  for (const m of leagueMatches) {
    const h = map[m.homeClubId];
    const a = map[m.awayClubId];
    if (!h || !a) continue;
    const hg = m.homeGoals!;
    const ag = m.awayGoals!;

    h.played++;
    a.played++;
    h.gf += hg;
    h.ga += ag;
    a.gf += ag;
    a.ga += hg;

    if (hg > ag) {
      h.won++;
      h.points += 3;
      a.lost++;
      h.form.push('W');
      a.form.push('L');
    } else if (hg < ag) {
      a.won++;
      a.points += 3;
      h.lost++;
      h.form.push('L');
      a.form.push('W');
    } else {
      h.drawn++;
      a.drawn++;
      h.points += 1;
      a.points += 1;
      h.form.push('D');
      a.form.push('D');
    }
  }

  const rows = Object.values(map).map((r) => ({
    ...r,
    gd: r.gf - r.ga,
    form: r.form.slice(-5),
  }));

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.clubName.localeCompare(b.clubName);
  });

  rows.forEach((r, idx) => {
    r.rank = idx + 1;
    r.zone = idx < 8 ? 'top8' : idx < 24 ? 'playoff' : 'eliminated';
  });

  return rows;
}

export function generateSeasonCups(
  seasonYear: number,
  activeLeagueId: string,
  activeLeagueName: string,
  userClubId: string,
  clubsById: Record<string, Club>
): { ucl: CupCompetition; uel: CupCompetition; domesticCup: CupCompetition } {
  const allClubs = Object.values(clubsById);

  // Top 36 European clubs -> UEFA Champions League (Swiss 36); Next 36 (#37..#72) -> UEFA Europa League (Swiss 36)!
  const europeanClubs = allClubs
    .filter((c) => !NON_EUROPEAN_LEAGUE_IDS.has(c.leagueId))
    .sort((a, b) => b.reputation - a.reputation || b.avgOvrTop11 - a.avgOvrTop11);

  const uclClubIds = europeanClubs.slice(0, 36).map((c) => c.id);
  const uelClubIds = europeanClubs.slice(36, 72).map((c) => c.id);

  // Ensure European user club in top 4 enters UCL, or rank 5-8 enters UEL if not already in either!
  if (!NON_EUROPEAN_LEAGUE_IDS.has(activeLeagueId) && !uclClubIds.includes(userClubId)) {
    const leagueRank = allClubs
      .filter((c) => c.leagueId === activeLeagueId)
      .sort((a, b) => b.avgOvrTop11 - a.avgOvrTop11)
      .findIndex((c) => c.id === userClubId);
    if (leagueRank >= 0 && leagueRank < 4 && uclClubIds.length >= 36) {
      const displaced = uclClubIds[35];
      uclClubIds[35] = userClubId;
      if (uelClubIds.includes(userClubId)) {
        uelClubIds[uelClubIds.indexOf(userClubId)] = displaced;
      }
    } else if (!uelClubIds.includes(userClubId) && leagueRank >= 4 && leagueRank < 9 && uelClubIds.length >= 36) {
      uelClubIds[35] = userClubId;
    }
  }

  // Domestic Cup: Top 16 clubs in active league (always includes userClub)
  const leagueClubs = allClubs
    .filter((c) => c.leagueId === activeLeagueId)
    .sort((a, b) => b.avgOvrTop11 - a.avgOvrTop11);
  const domClubs = leagueClubs.slice(0, 16).map((c) => c.id);
  if (!domClubs.includes(userClubId) && domClubs.length > 0) {
    domClubs[domClubs.length - 1] = userClubId;
  }

  return {
    ucl: createSwissEuropeanCompetition('ucl', 'UEFA Champions League (Thể thức Thụy Sĩ)', seasonYear, uclClubIds),
    uel: createSwissEuropeanCompetition('uel', 'UEFA Europa League (Cúp C2 — Thụy Sĩ)', seasonYear, uelClubIds),
    domesticCup: createKnockoutBracket(
      'domestic_cup',
      `Cúp Quốc gia (${activeLeagueName})`,
      seasonYear,
      domClubs
    ),
  };
}

/**
 * Simulates scheduled Cup matches for the week.
 * Supports both modern 36-team Swiss UCL (League Phase -> Play-off 9-24 -> R16 -> QF -> SF -> Final)
 * and standard 16-team Knockout Domestic Cup.
 */
export function advanceCupForWeek(
  cup: CupCompetition,
  week: number,
  clubsById: Record<string, Club>,
  playersById: Record<string, Player>,
  tacticsByClub: Record<string, Tactics>,
  userClubId: string,
  userPlayedMatch?: { matchId: string; homeGoals: number; awayGoals: number }
): { updatedCup: CupCompetition; newsTitles: { title: string; body: string }[]; userWonCup?: boolean } {
  const cloned = structuredClone(cup);
  const roundMatches = cloned.matches.filter((m) => m.week === week && !m.played);
  if (roundMatches.length === 0) return { updatedCup: cloned, newsTitles: [] };

  const newsTitles: { title: string; body: string }[] = [];
  let userWonCup = false;

  const getTac = (cid: string): Tactics => {
    if (tacticsByClub[cid]) return tacticsByClub[cid];
    const pl = Object.values(playersById).filter((p) => p.clubId === cid);
    return autoPickTactics(pl, '4-3-3 DM Wide', 'gegenpress');
  };

  // CASE A: UEFA Champions League Swiss League Phase (Matchdays 1..8)
  if (cloned.format === 'swiss' && roundMatches[0].phase === 'league') {
    const md = roundMatches[0].matchday ?? 1;
    for (const m of roundMatches) {
      const hClub = clubsById[m.homeClubId];
      const aClub = clubsById[m.awayClubId];
      if (!hClub || !aClub) continue;

      const useLive = userPlayedMatch && userPlayedMatch.matchId === m.id;
      const res = useLive
        ? { homeGoals: userPlayedMatch.homeGoals, awayGoals: userPlayedMatch.awayGoals }
        : simulateMatch(m.id, hClub, aClub, getTac(hClub.id), getTac(aClub.id), playersById);
      m.played = true;
      m.homeGoals = res.homeGoals;
      m.awayGoals = res.awayGoals;

      // Real UEFA Swiss League Phase Match Bonuses (UCL vs UEL scale)
      const winBonus = cloned.id === 'uel' ? 650_000 : 2_100_000;
      const drawBonus = cloned.id === 'uel' ? 220_000 : 700_000;
      if (res.homeGoals > res.awayGoals) {
        hClub.balanceEur += winBonus;
      } else if (res.awayGoals > res.homeGoals) {
        aClub.balanceEur += winBonus;
      } else {
        hClub.balanceEur += drawBonus;
        aClub.balanceEur += drawBonus;
      }

      if (hClub.id === userClubId || aClub.id === userClubId) {
        const uHome = hClub.id === userClubId;
        const ug = uHome ? res.homeGoals : res.awayGoals;
        const og = uHome ? res.awayGoals : res.homeGoals;
        const compLabel = cloned.id === 'uel' ? 'Europa League' : 'Champions League';
        const status =
          ug > og
            ? `Chiến thắng (+3 điểm, thưởng €${(winBonus / 1_000_000).toFixed(2)}M)`
            : ug === og
            ? `Hòa (+1 điểm, thưởng €${(drawBonus / 1_000_000).toFixed(2)}M)`
            : 'Thất bại';
        newsTitles.push({
          title: `${compLabel} (Vòng phân hạng — Lượt ${md}): ${hClub.name} ${res.homeGoals} - ${res.awayGoals} ${aClub.name}`,
          body: `Kết quả Vòng phân hạng thể thức Thụy Sĩ: ${status}.`,
        });
      }
    }

    // After Matchday 8 finishes -> compute final 36-team Swiss table & create Play-off (Ranks 9-24)!
    const remainingLeague = cloned.matches.filter((m) => m.phase === 'league' && !m.played);
    if (remainingLeague.length === 0) {
      const table = computeSwissStandings(cloned, clubsById);
      const top8 = table.slice(0, 8);
      const playoffTeams = table.slice(8, 24); // Ranks 9..24

      // Qualification bonuses
      for (const r of top8) {
        const c = clubsById[r.clubId];
        if (c) {
          c.balanceEur += 11_000_000;
          c.transferBudgetEur += 4_000_000;
        }
      }
      for (const r of playoffTeams) {
        const c = clubsById[r.clubId];
        if (c) c.balanceEur += 1_000_000;
      }

      // Create 8 Play-off 2-Leg ties: 9th vs 24th, ..., 16th vs 17th (unseeded hosts Leg 1, seeded hosts Leg 2!)
      const [poLeg1Wk, poLeg2Wk] = UCL_KO_LEG_WEEKS[0];
      for (let i = 0; i < 8; i++) {
        const seeded = playoffTeams[i];
        const unseeded = playoffTeams[15 - i];
        if (!seeded || !unseeded) continue;
        const tieId = `${cloned.id}_${cloned.seasonYear}_po_t${i}`;
        cloned.matches.push({
          id: `${tieId}_leg1`,
          tieId,
          leg: 1,
          cupId: cloned.id,
          phase: 'playoff',
          roundName: 'Play-off',
          roundIndex: 0,
          week: poLeg1Wk,
          homeClubId: unseeded.clubId,
          awayClubId: seeded.clubId,
          played: false,
        });
        if (poLeg2Wk) {
          cloned.matches.push({
            id: `${tieId}_leg2`,
            tieId,
            leg: 2,
            cupId: cloned.id,
            phase: 'playoff',
            roundName: 'Play-off',
            roundIndex: 0,
            week: poLeg2Wk,
            homeClubId: seeded.clubId,
            awayClubId: unseeded.clubId,
            played: false,
          });
        }
      }

      const userRow = table.find((r) => r.clubId === userClubId);
      if (userRow) {
        newsTitles.push({
          title: `Tổng kết Vòng phân hạng C1 (Thụy Sĩ): Bạn xếp hạng #${userRow.rank}/36!`,
          body:
            userRow.zone === 'top8'
              ? `Xuất sắc! Với ${userRow.points} điểm (HS ${userRow.gd >= 0 ? '+' : ''}${userRow.gd}), bạn vào thẳng Vòng 1/8 và nhận thưởng €11.0M!`
              : userRow.zone === 'playoff'
              ? `Với ${userRow.points} điểm, bạn giành vé đá vòng Play-off tranh suất vào Vòng 1/8 ở Tuần ${UCL_KO_WEEKS[0]}.`
              : `Đáng tiếc! Bạn kết thúc ở vị trí #${userRow.rank} (${userRow.points} điểm) và dừng bước sau Vòng phân hạng.`,
        });
      }
    }

    return { updatedCup: cloned, newsTitles, userWonCup };
  }

  // CASE B: Knockout Rounds (Play-off / R16 / QF / SF / Final — supports both 2-Leg UEFA & 1-Leg Domestic)
  const isSwissUcl = cloned.format === 'swiss';
  const weeks = isSwissUcl ? UCL_KO_WEEKS : DOMESTIC_WEEKS;
  const roundNames = isSwissUcl ? UCL_KO_ROUND_NAMES : DOMESTIC_ROUND_NAMES;
  const roundIndex = roundMatches[0].roundIndex;
  const isFirstLegOnly = roundMatches.every((m) => m.leg === 1);
  const winners: string[] = [];

  for (const m of roundMatches) {
    const hClub = clubsById[m.homeClubId];
    const aClub = clubsById[m.awayClubId];
    if (!hClub || !aClub) continue;

    const useLive = userPlayedMatch && userPlayedMatch.matchId === m.id;
    const res = useLive
      ? { homeGoals: userPlayedMatch.homeGoals, awayGoals: userPlayedMatch.awayGoals }
      : simulateMatch(m.id, hClub, aClub, getTac(hClub.id), getTac(aClub.id), playersById);
    m.played = true;
    m.homeGoals = res.homeGoals;
    m.awayGoals = res.awayGoals;

    // 2-Leg Tie: Leg 1 does NOT eliminate anyone yet!
    if (m.leg === 1) {
      if (hClub.id === userClubId || aClub.id === userClubId) {
        newsTitles.push({
          title: `${cloned.name} — ${m.roundName} (Lượt đi): ${hClub.name} ${m.homeGoals} - ${m.awayGoals} ${aClub.name}`,
          body: `Hết Lượt đi! Cả hai đội sẽ tái đấu ở Lượt về tuần sau để phân định tấm vé đi tiếp.`,
        });
      }
      continue;
    }

    // Determine winner: aggregate across 2 legs if m.leg === 2, otherwise single-match score
    let aggHome = res.homeGoals;
    let aggAway = res.awayGoals;
    if (m.leg === 2 && m.tieId) {
      const leg1 = cloned.matches.find((x) => x.tieId === m.tieId && x.leg === 1);
      if (leg1 && leg1.played) {
        // In Leg 1 venues were reversed: leg1.awayGoals belonged to m.homeClubId!
        aggHome += leg1.awayGoals ?? 0;
        aggAway += leg1.homeGoals ?? 0;
        m.aggregateScore = `${aggHome}-${aggAway}`;
      }
    }

    let winnerId = aggHome > aggAway ? hClub.id : aggAway > aggHome ? aClub.id : '';
    if (!winnerId) {
      const homeWinsPen = Math.random() < 0.5;
      winnerId = homeWinsPen ? hClub.id : aClub.id;
      m.penaltiesWinnerId = winnerId;
      const penPatterns = [
        [5, 4], [5, 3], [4, 3], [4, 2], [6, 5], [7, 6],
      ];
      const [hi, lo] = penPatterns[Math.floor(Math.random() * penPatterns.length)];
      m.penaltyScore = homeWinsPen ? `${hi}-${lo}` : `${lo}-${hi}`;
    }
    m.winnerId = winnerId;
    winners.push(winnerId);

    const prize = CUP_PRIZE_EUR[cloned.id][roundIndex] ?? 2_000_000;
    const winClub = clubsById[winnerId];
    if (winClub) {
      winClub.balanceEur += prize;
      winClub.transferBudgetEur += Math.round(prize * 0.4);
    }

    if (hClub.id === userClubId || aClub.id === userClubId) {
      const won = winnerId === userClubId;
      const legLabel = m.leg === 2 ? ' (Lượt về)' : '';
      const aggNote = m.aggregateScore ? ` • Tổng tỷ số ${m.aggregateScore}` : '';
      const penNote = m.penaltiesWinnerId
        ? ` (luân lưu Penalty ${m.penaltyScore ?? ''})`
        : '';
      newsTitles.push({
        title: `${cloned.name} — ${m.roundName}${legLabel}: ${hClub.name} ${m.homeGoals} - ${m.awayGoals} ${aClub.name}`,
        body: won
          ? `Tuyệt vời! Bạn vượt qua ${m.roundName}${aggNote}${penNote} và nhận thưởng €${(prize / 1_000_000).toFixed(1)}M.`
          : `Đáng tiếc! Bạn đã dừng bước tại ${m.roundName}${aggNote}${penNote} của ${cloned.name}.`,
      });
      if (won && roundIndex === roundNames.length - 1) userWonCup = true;
    }
  }

  // If this week was only Leg 1, wait until Leg 2 finishes before advancing bracket
  if (isFirstLegOnly) {
    return { updatedCup: cloned, newsTitles, userWonCup };
  }

  const pushNextTie = (
    nextRoundIdx: number,
    tieIdx: number,
    seededClubId: string,
    otherClubId: string
  ) => {
    if (isSwissUcl) {
      const [leg1Wk, leg2Wk] = UCL_KO_LEG_WEEKS[nextRoundIdx] ?? [weeks[nextRoundIdx], null];
      const tieId = `${cloned.id}_${cloned.seasonYear}_r${nextRoundIdx}_t${tieIdx}`;
      if (leg2Wk) {
        // 2-Leg Tie (R16, QF, SF): unseeded/other hosts Leg 1, seeded hosts Leg 2
        cloned.matches.push({
          id: `${tieId}_leg1`,
          tieId,
          leg: 1,
          cupId: cloned.id,
          phase: 'knockout',
          roundName: roundNames[nextRoundIdx],
          roundIndex: nextRoundIdx,
          week: leg1Wk,
          homeClubId: otherClubId,
          awayClubId: seededClubId,
          played: false,
        });
        cloned.matches.push({
          id: `${tieId}_leg2`,
          tieId,
          leg: 2,
          cupId: cloned.id,
          phase: 'knockout',
          roundName: roundNames[nextRoundIdx],
          roundIndex: nextRoundIdx,
          week: leg2Wk,
          homeClubId: seededClubId,
          awayClubId: otherClubId,
          played: false,
        });
        return;
      }
    }
    // Single-Leg Match (UCL/UEL Final or Domestic Cup)
    cloned.matches.push({
      id: `${cloned.id}_${cloned.seasonYear}_r${nextRoundIdx}_m${tieIdx}`,
      cupId: cloned.id,
      phase: 'knockout',
      roundName: roundNames[nextRoundIdx],
      roundIndex: nextRoundIdx,
      week: weeks[nextRoundIdx],
      homeClubId: seededClubId,
      awayClubId: otherClubId,
      played: false,
    });
  };

  // Advance bracket!
  if (isSwissUcl && roundIndex === 0) {
    // Play-off Leg 2 just finished -> pair Top 8 directly qualified vs 8 Play-off Winners for 2-Leg Round of 16!
    const table = computeSwissStandings(cloned, clubsById);
    const top8Ids = table.slice(0, 8).map((r) => r.clubId);
    for (let i = 0; i < 8; i++) {
      const topSeed = top8Ids[i];
      const poWinner = winners[7 - i] ?? winners[i];
      if (!topSeed || !poWinner) continue;
      pushNextTie(1, i, topSeed, poWinner);
    }
  } else if (winners.length === 1) {
    cloned.championClubId = winners[0];
    const champ = clubsById[winners[0]];
    if (champ) {
      newsTitles.push({
        title: `VÔ ĐỊCH ${cloned.name.toUpperCase()}: ${champ.name}!`,
        body: `${champ.name} chính thức đăng quang ${cloned.name} mùa giải ${cloned.seasonYear}/${String(cloned.seasonYear + 1).slice(-2)}!`,
      });
    }
  } else if (winners.length >= 2 && roundIndex + 1 < roundNames.length) {
    const nextRoundIdx = roundIndex + 1;
    for (let i = 0; i < Math.floor(winners.length / 2); i++) {
      pushNextTie(nextRoundIdx, i, winners[i * 2], winners[i * 2 + 1]);
    }
  }

  return { updatedCup: cloned, newsTitles, userWonCup };
}
