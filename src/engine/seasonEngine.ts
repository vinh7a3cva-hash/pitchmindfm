import type {
  Club,
  Fixture,
  League,
  MatchResult,
  NewsItem,
  Player,
  PositionGroup,
  SeasonAwardRecord,
  StandingRow,
} from '../types/game';

/**
 * Berger Tables / Circle Method:
 * Generates exact 2*(N-1) weekly rounds with balanced Home/Away alternation.
 */
export function generateLeagueFixtures(leagueId: string, clubIds: string[]): Fixture[] {
  const teams = [...clubIds];
  if (teams.length % 2 !== 0) teams.push('BYE');
  const n = teams.length;
  const half = n / 2;
  const firstHalf: Fixture[] = [];

  for (let round = 0; round < n - 1; round++) {
    const week = round + 1;
    for (let i = 0; i < half; i++) {
      const t1 = teams[i];
      const t2 = teams[n - 1 - i];
      if (t1 === 'BYE' || t2 === 'BYE') continue;
      const flip = (round + i) % 2 === 1;
      const home = flip ? t2 : t1;
      const away = flip ? t1 : t2;
      firstHalf.push({
        id: `fx_${leagueId}_w${week}_${home}_${away}`,
        leagueId,
        week,
        homeClubId: home,
        awayClubId: away,
        played: false,
      });
    }
    // Rotate all teams except index 0
    const last = teams.pop()!;
    teams.splice(1, 0, last);
  }

  const totalFirstRounds = n - 1;
  const secondHalf: Fixture[] = firstHalf.map((f) => ({
    id: `fx_${leagueId}_w${f.week + totalFirstRounds}_${f.awayClubId}_${f.homeClubId}`,
    leagueId,
    week: f.week + totalFirstRounds,
    homeClubId: f.awayClubId,
    awayClubId: f.homeClubId,
    played: false,
  }));

  return [...firstHalf, ...secondHalf];
}

export function computeStandings(
  leagueClubs: Club[],
  fixtures: Fixture[],
  pointsDeductions?: Record<string, number>
): StandingRow[] {
  const map: Record<string, StandingRow> = {};
  for (const c of leagueClubs) {
    map[c.id] = {
      clubId: c.id,
      clubName: c.name,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
      form: [],
    };
  }

  const playedFixtures = fixtures
    .filter((f) => f.played && f.homeGoals !== undefined && f.awayGoals !== undefined)
    .sort((a, b) => a.week - b.week);

  for (const f of playedFixtures) {
    const h = map[f.homeClubId];
    const a = map[f.awayClubId];
    if (!h || !a) continue;
    const hg = f.homeGoals!;
    const ag = f.awayGoals!;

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

  const rows = Object.values(map).map((r) => {
    const deduction = pointsDeductions?.[r.clubId] ?? 0;
    return {
      ...r,
      points: r.points - deduction,
      gd: r.gf - r.ga,
      form: r.form.slice(-5),
    };
  });

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.clubName.localeCompare(b.clubName);
  });

  return rows;
}

/**
 * Applies match result to players (goals, assists, ratings, stamina recovery,
 * 5-yellow suspension, red card 1-3 match bans) & club matchday revenue.
 */
export function applyMatchResultToState(
  result: MatchResult,
  playersById: Record<string, Player>,
  clubsById: Record<string, Club>,
  week: number,
  userClubId: string
): NewsItem[] {
  const news: NewsItem[] = [];
  const home = clubsById[result.homeClubId];
  const away = clubsById[result.awayClubId];

  // 1. Decrement existing suspensions for players of these 2 clubs who sat out this week
  for (const p of Object.values(playersById)) {
    if (p.clubId !== result.homeClubId && p.clubId !== result.awayClubId) continue;
    if ((p.suspendedMatches ?? 0) > 0 && !(p.id in result.playerRatings)) {
      p.suspendedMatches = Math.max(0, (p.suspendedMatches ?? 0) - 1);
    }
    if ((p.injuredWeeks ?? 0) > 0) {
      p.injuredWeeks = Math.max(0, (p.injuredWeeks ?? 0) - 1);
    }
    // Weekly stamina recovery for non-playing / playing squad
    const endStam = result.staminaEnd[p.id];
    if (endStam !== undefined) {
      p.stamina = Math.min(100, Math.round(endStam + 22));
      p.appearances = (p.appearances ?? 0) + 1;
      const rat = result.playerRatings[p.id] ?? 6.5;
      const recent = [...(p.recentRatings ?? []), rat].slice(-5);
      p.recentRatings = recent;
      p.avgRating = Number((recent.reduce((a, b) => a + b, 0) / recent.length).toFixed(2));
    } else {
      p.stamina = Math.min(100, (p.stamina ?? 90) + 18);
    }
  }

  // 2. Goals & Assists
  for (const g of result.goalScorers) {
    const scorer = playersById[g.playerId];
    if (scorer) scorer.goals = (scorer.goals ?? 0) + 1;
    if (g.assistPlayerId) {
      const assister = playersById[g.assistPlayerId];
      if (assister) assister.assists = (assister.assists ?? 0) + 1;
    }
  }

  // 3. Yellow cards (5 accumulated yellows = 1-match ban)
  for (const pid of result.yellowCardPlayerIds) {
    const p = playersById[pid];
    if (!p) continue;
    p.yellowCards = (p.yellowCards ?? 0) + 1;
    if (p.yellowCards % 5 === 0) {
      p.suspendedMatches = (p.suspendedMatches ?? 0) + 1;
      if (p.clubId === userClubId) {
        news.push({
          id: `news_yban_${week}_${p.id}`,
          week,
          title: `Án treo giò: ${p.name} đủ 5 thẻ vàng`,
          body: `${p.name} đã nhận đủ ${p.yellowCards} thẻ vàng mùa này và sẽ bị treo giò 1 trận ở vòng tiếp theo.`,
          category: 'discipline',
        });
      }
    }
  }

  // 4. Red cards (1 match default, 2-3 matches for severe/retaliation fouls)
  for (const rc of result.redCards) {
    const p = playersById[rc.playerId];
    if (!p) continue;
    p.redCards = (p.redCards ?? 0) + 1;
    p.suspendedMatches = (p.suspendedMatches ?? 0) + rc.banMatches;
    if (p.clubId === userClubId) {
      news.push({
        id: `news_rban_${week}_${p.id}`,
        week,
        title: `Án phạt thẻ đỏ: ${p.name} (${rc.banMatches} trận)`,
        body: `${p.name} bị treo giò ${rc.banMatches} trận — ${rc.reason}.`,
        category: 'discipline',
      });
    }
  }

  // 4b. In-Match Injuries -> record weeks out + append to injuryHistory
  for (const inj of result.injuries ?? []) {
    const p = playersById[inj.playerId];
    if (!p) continue;
    p.injuredWeeks = Math.max(p.injuredWeeks ?? 0, inj.weeksOut);
    p.injuryHistory = [
      { season: 2026, type: inj.type, weeksOut: inj.weeksOut },
      ...(p.injuryHistory ?? []),
    ];
    if (p.clubId === userClubId) {
      news.push({
        id: `news_inj_${week}_${p.id}`,
        week,
        title: `Báo cáo Y tế: ${p.name} nghỉ ${inj.weeksOut} tuần`,
        body: `Bác sĩ CLB xác nhận ${p.name} dính ${inj.type} trong trận đấu và cần nghỉ ${inj.weeksOut} tuần hồi phục.`,
        category: 'discipline',
      });
    }
  }

  // 5. Matchday ticket revenue for Home club + weekly wages for both
  if (home && away) {
    const fillRate = Math.min(
      1.0,
      Math.max(0.3, 0.45 + 0.35 * (home.reputation / 100) + 0.15 * (away.reputation / 100))
    );
    const ticketPrice = Math.round(25 + home.reputation * 0.45);
    const matchdayRevenue = Math.round(home.stadiumSeats * fillRate * ticketPrice);
    home.balanceEur += matchdayRevenue;
  }

  return news;
}

/**
 * End-of-season processor:
 * - Distributes 50% Equal Share + 50% Merit Payment prize money
 * - Runs Player Growth (17-24 toward PA, 25-30 mental boost, 31+ physical decline)
 * - Generates 2 17-year-old Newgens per club
 */
export function processEndOfSeason(
  league: League,
  standings: StandingRow[],
  clubsById: Record<string, Club>,
  playersById: Record<string, Player>,
  nextSeasonYear: number,
  userClubId?: string,
  userYouthLevel = 2
): { newPlayers: Player[]; summaryNews: NewsItem; awards: SeasonAwardRecord; relegationNews?: NewsItem } {
  const finishedYear = nextSeasonYear - 1;
  const seasonLabel = `${finishedYear}/${String(nextSeasonYear).slice(-2)}`;
  const n = standings.length;
  const equalShare = Math.round((league.prizePoolEur * 0.5) / Math.max(1, n));
  const meritTotalUnits = (n * (n + 1)) / 2;
  const meritUnit = (league.prizePoolEur * 0.5) / Math.max(1, meritTotalUnits);

  standings.forEach((row, idx) => {
    const club = clubsById[row.clubId];
    if (!club) return;
    const meritPay = Math.round(meritUnit * (n - idx));
    const totalPrize = equalShare + meritPay;
    club.balanceEur += totalPrize;
    club.transferBudgetEur = Math.max(1000000, Math.round(club.balanceEur * 0.45));
  });

  // Compute End-of-Season Global & League Awards BEFORE resetting season stats!
  const activeLeaguePlayers = Object.values(playersById).filter((p) => (p.appearances ?? 0) > 0);
  const pool = activeLeaguePlayers.length > 0 ? activeLeaguePlayers : Object.values(playersById).slice(0, 50);

  const champId = standings[0]?.clubId;
  const ballonCandidate = [...pool].sort((a, b) => {
    const scoreA =
      (a.avgRating ?? 6.5) * 14 +
      (a.goals ?? 0) * 1.9 +
      (a.assists ?? 0) * 1.4 +
      a.ca * 0.65 +
      (a.clubId === champId ? 6 : 0);
    const scoreB =
      (b.avgRating ?? 6.5) * 14 +
      (b.goals ?? 0) * 1.9 +
      (b.assists ?? 0) * 1.4 +
      b.ca * 0.65 +
      (b.clubId === champId ? 6 : 0);
    return scoreB - scoreA;
  })[0];

  const bootCandidate = [...pool].sort((a, b) => (b.goals ?? 0) - (a.goals ?? 0) || b.ca - a.ca)[0];
  const assistCandidate = [...pool].sort((a, b) => (b.assists ?? 0) - (a.assists ?? 0) || b.ca - a.ca)[0];
  const u21Pool = pool.filter((p) => p.age <= 21);
  const boyCandidate = (u21Pool.length > 0 ? u21Pool : pool).sort(
    (a, b) =>
      (b.avgRating ?? 6.5) * 10 + b.ca + (b.goals ?? 0) * 1.5 - ((a.avgRating ?? 6.5) * 10 + a.ca + (a.goals ?? 0) * 1.5)
  )[0];

  const awards: SeasonAwardRecord = {
    seasonYear: finishedYear,
    ballonDor: {
      playerId: ballonCandidate.id,
      playerName: ballonCandidate.name,
      clubName: ballonCandidate.clubName,
      goals: ballonCandidate.goals ?? 0,
      assists: ballonCandidate.assists ?? 0,
      avgRating: Number((ballonCandidate.avgRating ?? 7.4).toFixed(2)),
    },
    goldenBoot: {
      playerId: bootCandidate.id,
      playerName: bootCandidate.name,
      clubName: bootCandidate.clubName,
      goals: bootCandidate.goals ?? 0,
    },
    topPlaymaker: {
      playerId: assistCandidate.id,
      playerName: assistCandidate.name,
      clubName: assistCandidate.clubName,
      assists: assistCandidate.assists ?? 0,
    },
    goldenBoy: {
      playerId: boyCandidate.id,
      playerName: boyCandidate.name,
      clubName: boyCandidate.clubName,
      age: boyCandidate.age,
      ca: boyCandidate.ca,
      avgRating: Number((boyCandidate.avgRating ?? 7.0).toFixed(2)),
    },
  };

  // Record played season into EVERY active player's careerStats + Growth & Aging!
  for (const p of Object.values(playersById)) {
    const apps = p.appearances ?? 0;
    if (apps > 0) {
      const seasonEntry = {
        season: seasonLabel,
        apps,
        goals: p.goals ?? 0,
        assists: p.assists ?? 0,
        minutes: apps * 78,
        yellowCards: p.yellowCards ?? 0,
        redCards: p.redCards ?? 0,
        avgRating: Number((p.avgRating ?? 6.6).toFixed(2)),
      };
      p.careerStats = [seasonEntry, ...(p.careerStats ?? []).filter((c) => c.season !== seasonLabel)].slice(0, 12);
    }

    p.age += 1;

    if (p.age <= 24 && p.ca < p.pa) {
      const trainAtt = p.hiddenAttributes?.trainingAttitude ?? 12;
      const trainMod = trainAtt >= 16 ? 2 : trainAtt >= 11 ? 1 : 0;
      const growth = Math.min(p.pa - p.ca, (apps >= 15 ? 2 : 1) + trainMod + (p.age <= 20 ? 1 : 0));
      p.ca += growth;
      p.attributes.technical.shortPassing = Math.min(99, p.attributes.technical.shortPassing + growth);
      p.attributes.technical.finishing = Math.min(99, p.attributes.technical.finishing + growth);
      p.attributes.mental.composure = Math.min(99, p.attributes.mental.composure + growth);
    } else if (p.age >= 25 && p.age <= 31) {
      // Prime & experienced players can still grow toward their class/age PA ceiling with form & minutes!
      if (p.ca < p.pa && (apps >= 12 || (p.avgRating ?? 0) >= 6.9)) {
        const formBoost = (p.avgRating ?? 0) >= 7.25 && p.age <= 28 ? 2 : 1;
        const growth = Math.min(p.pa - p.ca, formBoost);
        p.ca += growth;
        p.attributes.technical.shortPassing = Math.min(99, p.attributes.technical.shortPassing + growth);
        p.attributes.mental.vision = Math.min(99, p.attributes.mental.vision + growth);
      }
      p.attributes.mental.composure = Math.min(99, p.attributes.mental.composure + 1);
      p.attributes.mental.positioning = Math.min(99, p.attributes.mental.positioning + 1);
    } else if (p.age >= 32) {
      const isGk = p.positionGroup === 'GK';
      if (p.ca < p.pa && ((p.avgRating ?? 0) >= 7.2 || (isGk && p.age <= 34 && apps >= 18))) {
        p.ca = Math.min(p.pa, p.ca + 1);
      } else {
        const decline = p.age >= (isGk ? 36 : 34) ? 2 : 1;
        p.ca = Math.max(50, p.ca - decline);
        p.attributes.physical.pace = Math.max(35, p.attributes.physical.pace - decline - 1);
        p.attributes.physical.acceleration = Math.max(35, p.attributes.physical.acceleration - decline - 1);
        p.attributes.physical.stamina = Math.max(40, p.attributes.physical.stamina - decline);
      }
    }

    // Reset season stats
    p.goals = 0;
    p.assists = 0;
    p.appearances = 0;
    p.yellowCards = 0;
    p.redCards = 0;
    p.suspendedMatches = 0;
    p.stamina = 100;
    p.recentRatings = [];
    p.avgRating = undefined;
  }

  // Relegation & Promotion refresh for bottom 2 AI clubs (rebuilds relegated slots into promoted challengers!)
  const bottom2 = standings.slice(-2).filter((r) => r.clubId !== userClubId);
  let relegationNews: NewsItem | undefined;
  if (bottom2.length > 0) {
    const names = bottom2.map((r) => r.clubName);
    for (const r of bottom2) {
      const c = clubsById[r.clubId];
      if (!c) continue;
      // Parachute / Promoted challenger financial reset & squad boost
      c.transferBudgetEur = Math.max(8_000_000, Math.round(c.transferBudgetEur * 1.15));
      c.reputation = Math.max(60, c.reputation - 2);
    }
    relegationNews = {
      id: `news_rel_${nextSeasonYear}`,
      week: 1,
      title: `Lên & Xuống hạng ${league.name} (${seasonLabel})`,
      body: `Nhóm cuối bảng (${names.join(', ')}) phải trải qua cuộc tái thiết mạnh mẽ sau mùa giải trụ hạng thất bại, đón làn sóng tân binh & cầu thủ trẻ mới cho mùa ${nextSeasonYear}/${String(nextSeasonYear + 1).slice(-2)}.`,
      category: 'season',
    };
  }

  // Generate 2 17-year-old Newgens per club in this league
  const newPlayers: Player[] = [];
  const firstNames = ['Lucas', 'Mateo', 'Leo', 'Hugo', 'Noah', 'Enzo', 'Liam', 'Kai', 'Theo', 'Marco', 'Alex', 'Julian'];
  const lastNames = ['Moreau', 'Silva', 'Rossi', 'Weber', 'Clarke', 'Vargas', 'Costa', 'Bauer', 'Mendes', 'Conti', 'Brooks', 'Navarro'];
  const groups: PositionGroup[] = ['DEF', 'DM', 'CM', 'W', 'ST'];

  for (const row of standings) {
    const club = clubsById[row.clubId];
    if (!club) continue;
    const isUser = Boolean(userClubId && club.id === userClubId);
    const youthLvl = isUser ? userYouthLevel : club.reputation >= 85 ? 4 : club.reputation >= 72 ? 3 : 2;
    const intakeCount = youthLvl >= 4 ? 3 : 2;
    const paBonus = (youthLvl - 1) * 3; // L1:+0, L2:+3, L3:+6, L4:+9, L5:+12!
    const caBonus = Math.max(0, youthLvl - 2) * 2;
    for (let i = 0; i < intakeCount; i++) {
      const grp = groups[Math.floor(Math.random() * groups.length)];
      const baseCa = Math.min(76, Math.max(58, Math.round(club.reputation * 0.66 + caBonus + Math.random() * 6)));
      const pa = Math.min(97, baseCa + 10 + paBonus + Math.floor(Math.random() * 10));
      const fn = firstNames[Math.floor(Math.random() * firstNames.length)];
      const ln = lastNames[Math.floor(Math.random() * lastNames.length)];
      const pid = `ng_${nextSeasonYear}_${club.id}_${i}`;
      const np: Player = {
        id: pid,
        name: `${fn} ${ln}`,
        age: 17,
        nation: club.country,
        clubId: club.id,
        clubName: club.name,
        leagueId: club.leagueId,
        position: grp === 'DEF' ? 'CB' : grp === 'W' ? 'RW' : grp,
        positionGroup: grp,
        secondaryPositions: [],
        preferredFoot: Math.random() < 0.25 ? 'left' : 'right',
        weakFoot: 3,
        skillMoves: 3,
        heightCm: 176 + Math.floor(Math.random() * 14),
        weightKg: 68 + Math.floor(Math.random() * 12),
        ca: baseCa,
        pa,
        attributes: {
          technical: {
            finishing: baseCa, shotPower: baseCa, longShots: baseCa - 2, volleys: baseCa - 3,
            penalties: baseCa - 4, crossing: baseCa, freeKick: baseCa - 5, shortPassing: baseCa + 2,
            longPassing: baseCa, curve: baseCa - 2, dribbling: baseCa + 1, firstTouch: baseCa + 2,
            heading: baseCa - 2, standingTackle: baseCa, slidingTackle: baseCa - 2,
          },
          mental: {
            offTheBall: baseCa, vision: baseCa, reactions: baseCa + 1, composure: baseCa - 2,
            interceptions: baseCa - 2, positioning: baseCa, aggression: baseCa,
            workRate: baseCa + 3, teamwork: baseCa + 2, concentration: baseCa, leadership: 50,
          },
          physical: {
            acceleration: baseCa + 6, pace: baseCa + 6, agility: baseCa + 4, balance: baseCa + 3,
            jumpingReach: baseCa, stamina: baseCa + 4, strength: baseCa - 4,
          },
          goalkeeping: { diving: 12, handling: 12, kicking: 12, positioning: 12, reflexes: 12 },
        },
        traits: ['first_touch'],
        setPieceRoles: {
          isCaptain: false, penaltyTaker: false, cornerLeft: false,
          cornerRight: false, fkShort: false, fkLong: false,
        },
        marketValueEur: 1200000,
        weeklyWageEur: 3500,
        releaseClauseEur: 8000000,
        contractUntilYear: nextSeasonYear + 4,
        agentName: 'Academy Graduate',
        internationalCaps: 0,
        hierarchyTier: 'other',
        hiddenAttributes: {
          matchAttitude: 10 + Math.floor(Math.random() * 9),
          trainingAttitude: 11 + Math.floor(Math.random() * 9),
          dressingRoomTemperament: 10 + Math.floor(Math.random() * 9),
          tacticalObedience: 10 + Math.floor(Math.random() * 9),
          injuryProneness: 5 + Math.floor(Math.random() * 10),
          loyalty: 12 + Math.floor(Math.random() * 8),
        },
        injuryHistory: [],
        stamina: 100,
        morale: 82,
      };
      newPlayers.push(np);
      playersById[pid] = np;
    }
  }

  const champion = standings[0];
  const summaryNews: NewsItem = {
    id: `news_eos_${nextSeasonYear}`,
    week: 1,
    title: `Kết thúc mùa giải! ${champion?.clubName ?? ''} lên ngôi vô địch ${league.name}`,
    body: `Tiền thưởng thứ hạng đã được phân phối (50% chia đều + 50% theo thứ hạng). Các cầu thủ đã cập nhật chỉ số tăng trưởng/lão hóa và Học viện trẻ vừa đôn lứa Newgen 17 tuổi lên đội một.`,
    category: 'season',
  };

  return { newPlayers, summaryNews, awards, relegationNews };
}
