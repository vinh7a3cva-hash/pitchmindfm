import test from 'node:test';
import assert from 'node:assert/strict';

import type { Club, League, Player, PositionGroup } from '../src/types/game.ts';
import { getDerbyInfo, buildPressConferencePrompt } from '../src/engine/rivalryEngine.ts';
import { computeStandings, generateLeagueFixtures } from '../src/engine/seasonEngine.ts';
import {
  collectWorldLeagueChampions,
  generateAllWorldFixtures,
  simulateOtherLeaguesForWeek,
} from '../src/engine/worldLeagueEngine.ts';
import {
  advanceCupForWeek,
  generateSeasonCups,
  UCL_KO_LEG_WEEKS,
  UCL_SWISS_MD_WEEKS,
} from '../src/engine/cupEngine.ts';
import { autoPickTactics, getPositionFit } from '../src/engine/formations.ts';
import { processWeeklyPositionTraining } from '../src/engine/developmentEngine.ts';
import {
  convertAcademyToSeniorPlayer,
  generateYouthIntakeBatch,
  processWeeklyAcademyTraining,
} from '../src/engine/youthAcademyEngine.ts';
import {
  createLiveMatchSession,
  extractMatchResult,
  makeLiveSubstitution,
  stepMatchMinute,
} from '../src/engine/matchEngine.ts';
import { evaluateClubOffer, getTransferWindowState } from '../src/engine/transferEngine.ts';
import { buildSlotSummary, hydrateMediaFromBaseDb } from '../src/store/saveHelpers.ts';

function makeClub(id: string, name: string, leagueId: string, ovr = 80, rep = 82): Club {
  return {
    id,
    name,
    leagueId,
    leagueName: leagueId,
    country: 'Testland',
    stadiumName: `${name} Arena`,
    stadiumSeats: 45000,
    reputation: rep,
    squadSize: 18,
    avgOvrTop11: ovr,
    totalMarketValueEur: 300_000_000,
    transferBudgetEur: 50_000_000,
    wageBudgetWeeklyEur: 1_500_000,
    balanceEur: 80_000_000,
    coachId: null,
  };
}

function makePlayer(
  id: string,
  club: Club,
  pos: string,
  group: PositionGroup,
  ca = 80
): Player {
  return {
    id,
    name: `Player ${id}`,
    age: 24,
    nation: 'Testland',
    clubId: club.id,
    clubName: club.name,
    leagueId: club.leagueId,
    position: pos,
    positionGroup: group,
    secondaryPositions: [],
    preferredFoot: 'right',
    weakFoot: 3,
    skillMoves: 3,
    heightCm: 180,
    weightKg: 75,
    ca,
    pa: Math.min(95, ca + 4),
    attributes: {
      technical: {
        finishing: ca, shotPower: ca, longShots: ca, volleys: ca, penalties: ca,
        crossing: ca, freeKick: ca, shortPassing: ca, longPassing: ca, curve: ca,
        dribbling: ca, firstTouch: ca, heading: ca, standingTackle: ca, slidingTackle: ca,
      },
      mental: {
        offTheBall: ca, vision: ca, reactions: ca, composure: ca, interceptions: ca,
        positioning: ca, aggression: 65, workRate: ca, teamwork: ca, concentration: ca, leadership: 70,
      },
      physical: {
        acceleration: ca, pace: ca, agility: ca, balance: ca, jumpingReach: ca, stamina: 82, strength: ca,
      },
      goalkeeping: {
        diving: group === 'GK' ? ca : 15,
        handling: group === 'GK' ? ca : 15,
        kicking: group === 'GK' ? ca : 15,
        positioning: group === 'GK' ? ca : 15,
        reflexes: group === 'GK' ? ca : 15,
      },
    },
    traits: ['first_touch'],
    setPieceRoles: {
      isCaptain: false, penaltyTaker: false, cornerLeft: false, cornerRight: false, fkShort: false, fkLong: false,
    },
    marketValueEur: 25_000_000,
    weeklyWageEur: 85_000,
    releaseClauseEur: 60_000_000,
    contractUntilYear: 2029,
    agentName: null,
    internationalCaps: 10,
    hierarchyTier: 'influential',
    stamina: 100,
    morale: 80,
  };
}

function buildSquad(club: Club, baseCa = 80): Player[] {
  const blueprint: [string, PositionGroup][] = [
    ['GK', 'GK'], ['GK', 'GK'],
    ['CB', 'DEF'], ['CB', 'DEF'], ['LB', 'DEF'], ['RB', 'DEF'], ['CB', 'DEF'],
    ['CDM', 'DM'], ['CDM', 'DM'],
    ['CM', 'CM'], ['CM', 'CM'], ['CM', 'CM'],
    ['CAM', 'AM'],
    ['LW', 'W'], ['RW', 'W'], ['LW', 'W'],
    ['ST', 'ST'], ['ST', 'ST'],
  ];
  return blueprint.map(([pos, grp], i) => makePlayer(`${club.id}_p${i}`, club, pos, grp, baseCa));
}

test('Rivalry Engine detects iconic world derbies and title 6-pointers', () => {
  const real = makeClub('c1', 'Real Madrid', 'lg_es', 88, 96);
  const barca = makeClub('c2', 'FC Barcelona', 'lg_es', 86, 94);
  const clasico = getDerbyInfo(real, barca);
  assert.ok(clasico);
  assert.equal(clasico.name, 'EL CLÁSICO');
  assert.equal(clasico.tier, 'iconic');

  const hilal = makeClub('c3', 'Al Hilal', 'lg_sa', 80, 84);
  const nassr = makeClub('c4', 'Al Nassr', 'lg_sa', 79, 83);
  const riyadh = getDerbyInfo(hilal, nassr);
  assert.ok(riyadh);
  assert.equal(riyadh.name, 'RIYADH DERBY');

  const prompt = buildPressConferencePrompt(real, barca, clasico, true, 'Vòng 10 La Liga');
  assert.equal(prompt.options.length, 4);
  assert.ok(prompt.question.includes('EL CLÁSICO'));
});

test('Season Engine generates exact double-round-robin schedule and applies FFP deductions', () => {
  const clubIds = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
  const fixtures = generateLeagueFixtures('lg_test', clubIds);
  // 6 teams -> 6 * 5 = 30 matches over 10 weeks
  assert.equal(fixtures.length, 30);
  const maxWeek = Math.max(...fixtures.map((f) => f.week));
  assert.equal(maxWeek, 10);
  for (const fx of fixtures) {
    assert.notEqual(fx.homeClubId, fx.awayClubId);
  }

  const clubs = clubIds.map((id) => makeClub(id, `Club ${id}`, 'lg_test'));
  // Mark week 1 c1 win
  fixtures[0] = { ...fixtures[0], played: true, homeGoals: 2, awayGoals: 0 };
  const standings = computeStandings(clubs, fixtures, { [fixtures[0].homeClubId]: 6 });
  const penalized = standings.find((r) => r.clubId === fixtures[0].homeClubId);
  assert.ok(penalized);
  assert.equal(penalized.points, -3); // 3 pts for win - 6 FFP deduction
});

test('World League Engine simulates non-active leagues in parallel without touching active league', () => {
  const leagues: League[] = [
    { id: 'lg_a', name: 'League A', clubCount: 4, reputation: 90, prizePoolEur: 500_000_000 },
    { id: 'lg_b', name: 'League B', clubCount: 4, reputation: 85, prizePoolEur: 300_000_000 },
  ];
  const clubsById: Record<string, Club> = {};
  const playersById: Record<string, Player> = {};
  for (const lg of leagues) {
    for (let i = 1; i <= 4; i++) {
      const c = makeClub(`${lg.id}_c${i}`, `${lg.name} Team ${i}`, lg.id, 75 + i * 2);
      clubsById[c.id] = c;
      for (const p of buildSquad(c, 75 + i * 2)) playersById[p.id] = p;
    }
  }

  const world = generateAllWorldFixtures(leagues, clubsById);
  assert.equal(world.lg_a.length, 12);
  assert.equal(world.lg_b.length, 12);

  const afterW1 = simulateOtherLeaguesForWeek(1, 'lg_a', world, clubsById, playersById);
  assert.equal(afterW1.lg_a.filter((f) => f.played).length, 0, 'Active league must remain untouched');
  assert.equal(afterW1.lg_b.filter((f) => f.played).length, 2, 'Background league week 1 must be played');

  const champs = collectWorldLeagueChampions(2026, 'lg_a', leagues, clubsById, afterW1);
  assert.equal(champs.length, 1);
  assert.equal(champs[0].competitionName, 'League B');
});

test('Swiss-Format UEFA Champions League generates 36 clubs x 8 matchdays = 144 matches', () => {
  const clubsById: Record<string, Club> = {};
  const leagueIds = ['lg_premier_league', 'lg_laliga_ea_sports', 'lg_serie_a_enilive', 'lg_bundesliga'];
  for (let i = 0; i < 80; i++) {
    const lgId = leagueIds[i % leagueIds.length];
    const c = makeClub(`eu_${i}`, `Euro Club ${i}`, lgId, 72 + (i % 16), 70 + (i % 25));
    clubsById[c.id] = c;
  }
  const { ucl, uel } = generateSeasonCups(2026, 'lg_premier_league', 'Premier League', 'eu_0', clubsById);
  assert.equal(ucl.participants?.length, 36);
  assert.equal(ucl.matches.length, 144);
  assert.equal(uel.participants?.length, 36);
  assert.equal(uel.matches.length, 144);

  // Verify every single club in UCL plays exactly 8 League Phase matches
  const countByClub: Record<string, number> = {};
  for (const m of ucl.matches) {
    countByClub[m.homeClubId] = (countByClub[m.homeClubId] ?? 0) + 1;
    countByClub[m.awayClubId] = (countByClub[m.awayClubId] ?? 0) + 1;
  }
  for (const p of ucl.participants ?? []) {
    assert.equal(countByClub[p.clubId], 8, `Club ${p.clubId} should have exactly 8 Swiss matches`);
  }

  // Advance all 8 Swiss matchdays -> verify 2-Leg Play-off (8 ties x 2 legs = 16 matches) is created!
  const playersById: Record<string, Player> = {};
  for (const c of Object.values(clubsById)) {
    for (const pl of buildSquad(c, c.avgOvrTop11)) playersById[pl.id] = pl;
  }
  let curCup = ucl;
  for (const wk of UCL_SWISS_MD_WEEKS) {
    curCup = advanceCupForWeek(curCup, wk, clubsById, playersById, {}, 'eu_0').updatedCup;
  }
  const poMatches = curCup.matches.filter((m) => m.phase === 'playoff');
  assert.equal(poMatches.length, 16, 'Play-off must have 8 two-legged ties = 16 matches');
  assert.equal(poMatches.filter((m) => m.leg === 1).length, 8);
  assert.equal(poMatches.filter((m) => m.leg === 2).length, 8);

  // Leg 1 does NOT create Round of 16 yet; Leg 2 computes aggregateScore & creates 2-Leg R16 (16 matches)!
  const [poLeg1Wk, poLeg2Wk] = UCL_KO_LEG_WEEKS[0];
  curCup = advanceCupForWeek(curCup, poLeg1Wk, clubsById, playersById, {}, 'eu_0').updatedCup;
  assert.equal(curCup.matches.filter((m) => m.roundIndex === 1).length, 0, 'Leg 1 must not advance bracket early');
  curCup = advanceCupForWeek(curCup, poLeg2Wk!, clubsById, playersById, {}, 'eu_0').updatedCup;
  const leg2Played = curCup.matches.filter((m) => m.phase === 'playoff' && m.leg === 2);
  assert.ok(leg2Played.every((m) => Boolean(m.aggregateScore && m.winnerId)));
  const r16Matches = curCup.matches.filter((m) => m.roundIndex === 1);
  assert.equal(r16Matches.length, 16, 'Round of 16 must have 8 two-legged ties = 16 matches');
});

test('Match Engine simulates full 90-min Derby with momentumHistory, AI subs & valid stats', () => {
  const home = makeClub('m_h', 'Real Madrid', 'lg_es', 87, 95);
  const away = makeClub('m_a', 'FC Barcelona', 'lg_es', 85, 93);
  const hPlayers = buildSquad(home, 87);
  const aPlayers = buildSquad(away, 85);
  const playersById: Record<string, Player> = {};
  for (const p of [...hPlayers, ...aPlayers]) playersById[p.id] = p;

  const hTac = autoPickTactics(hPlayers, '4-3-3 DM Wide', 'gegenpress');
  const aTac = autoPickTactics(aPlayers, '4-2-3-1 DM AM Wide', 'tiki_taka');
  const derby = getDerbyInfo(home, away);

  const session = createLiveMatchSession('fx_derby', home, away, hTac, aTac, playersById, 1.5, 0, {
    derbyInfo: derby,
    foulBoost: 1.15,
  });
  assert.ok(session.events[0].text.includes('EL CLÁSICO'));

  // Test live substitution API
  const subOk = makeLiveSubstitution(
    session,
    'home',
    session.home.tactics.startingXI[10].slotId,
    session.home.tactics.substitutes[0],
    playersById
  );
  assert.equal(subOk, true);
  assert.equal(session.home.subsUsed, 1);

  while (!session.finished) {
    stepMatchMinute(session, playersById, 'home');
  }
  const result = extractMatchResult(session);
  assert.equal(session.minute, 90);
  assert.equal(session.momentumHistory.length, 91); // min 0..90
  assert.equal(result.stats.homePossession + result.stats.awayPossession, 100);
  assert.ok(session.away.subsUsed >= 1, 'AI manager should perform live substitutions');
  assert.ok(result.events.length >= 25, 'Match should generate rich live commentary');
});

test('Transfer Engine & Save Helpers work reliably', () => {
  assert.equal(getTransferWindowState(2), 'summer');
  assert.equal(getTransferWindowState(12), 'closed');
  assert.equal(getTransferWindowState(20), 'winter');

  const seller = makeClub('s1', 'Seller FC', 'lg_1', 78, 80);
  const buyer = makeClub('b1', 'Buyer FC', 'lg_2', 85, 90);
  const p = makePlayer('p_star', seller, 'ST', 'ST', 82);
  const rcRes = evaluateClubOffer(p, seller, buyer, p.releaseClauseEur, 0, 100, 'summer', 2026);
  assert.equal(rcRes.status, 'accepted');

  // Test save media hydration
  const baseClubs = { s1: { ...seller, logoUrl: 'https://cdn/logo.png', primaryColor: '#10b981' } };
  const basePlayers = { p_star: { ...p, photoUrl: 'https://cdn/face.png' } };
  const hydrated = hydrateMediaFromBaseDb({ s1: seller }, { p_star: p }, baseClubs, basePlayers);
  assert.equal(hydrated.clubsById.s1.logoUrl, 'https://cdn/logo.png');
  assert.equal(hydrated.playersById.p_star.photoUrl, 'https://cdn/face.png');

  const summary = buildSlotSummary(
    'slot_2',
    { userClubId: 's1', seasonYear: 2026, currentWeek: 5, managerName: 'HLV Minh' },
    baseClubs,
    12345
  );
  assert.equal(summary.slotId, 'slot_2');
  assert.equal(summary.clubName, 'Seller FC');
  assert.equal(summary.managerName, 'HLV Minh');
});

test('Position Training adds secondaryPositions and boosts multi-position getPositionFit', () => {
  const club = makeClub('c_pos', 'Versatile FC', 'lg_1', 80, 80);
  const winger = makePlayer('p_wing', club, 'LW', 'W', 81);
  winger.secondaryPositions = [];
  const beforeFit = getPositionFit(winger, 'ST', 'ST');

  const playersMap: Record<string, Player> = { p_wing: winger };
  let plans = [{ playerId: 'p_wing', targetPosition: 'ST', weeksCompleted: 0, weeksRequired: 4 }];
  for (let w = 1; w <= 4; w++) {
    const res = processWeeklyPositionTraining(w, club.id, playersMap, plans, 3);
    plans = res.remainingPlans;
  }
  assert.equal(plans.length, 0, 'Position training plan should complete after 4 weeks');
  assert.ok(winger.secondaryPositions.includes('ST'), 'Player should permanently learn ST');
  const afterFit = getPositionFit(winger, 'ST', 'ST');
  assert.ok(afterFit >= 0.93 && afterFit > beforeFit, `Expected ST fit >= 0.93, got ${afterFit}`);
});

test('Youth Academy intake, mentored weekly XP growth & promotion to First Team work end-to-end', () => {
  const club = makeClub('c_ya', 'Academy United', 'lg_1', 80, 82);
  const mentor = makePlayer('p_mentor', club, 'CM', 'CM', 84);
  mentor.traits = ['dictates_tempo'];

  const intake = generateYouthIntakeBatch(club, 4, 1, 5);
  assert.equal(intake.length, 5);
  assert.ok(intake.every((y) => y.age >= 15 && y.age <= 18 && y.pa >= y.ca + 10));

  let academy = [{ ...intake[0], mentorPlayerId: mentor.id, growthXp: 80 }];
  const startCa = academy[0].ca;
  const res = processWeeklyAcademyTraining(2, academy, { [mentor.id]: mentor }, 4);
  academy = res.updatedAcademy;
  assert.equal(academy[0].ca, Math.min(academy[0].pa, startCa + 1), 'Mentored trainee should level up CA');

  const promoted = convertAcademyToSeniorPlayer(academy[0], club, 2026, mentor);
  assert.equal(promoted.clubId, club.id);
  assert.equal(promoted.ca, academy[0].ca);
  assert.ok(promoted.traits.includes('dictates_tempo'), 'Promoted youth should inherit mentor trait');
});
