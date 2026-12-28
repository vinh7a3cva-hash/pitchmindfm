export type PositionGroup = 'GK' | 'DEF' | 'DM' | 'CM' | 'AM' | 'W' | 'ST';
export type Duty = 'defend' | 'support' | 'attack';
export type TacticalStyleId =
  | 'control_possession'
  | 'tiki_taka'
  | 'vertical_tiki_taka'
  | 'gegenpress'
  | 'fluid_counter'
  | 'direct_counter'
  | 'wing_play'
  | 'route_one'
  | 'catenaccio'
  | 'park_the_bus';

export interface ZoneCoord {
  lane: 0 | 1 | 2 | 3 | 4; // 0: LW, 1: LHS, 2: Center, 3: RHS, 4: RW
  tier: 0 | 1 | 2 | 3 | 4; // 0: GK/Box, 1: DEF, 2: DM/Mid, 3: AM/Zone14, 4: ST/Box
}

export interface PlayerAttributes {
  technical: {
    finishing: number;
    shotPower: number;
    longShots: number;
    volleys: number;
    penalties: number;
    crossing: number;
    freeKick: number;
    shortPassing: number;
    longPassing: number;
    curve: number;
    dribbling: number;
    firstTouch: number;
    heading: number;
    standingTackle: number;
    slidingTackle: number;
  };
  mental: {
    offTheBall: number;
    vision: number;
    reactions: number;
    composure: number;
    interceptions: number;
    positioning: number;
    aggression: number;
    workRate: number;
    teamwork: number;
    concentration: number;
    leadership: number;
  };
  physical: {
    acceleration: number;
    pace: number;
    agility: number;
    balance: number;
    jumpingReach: number;
    stamina: number;
    strength: number;
  };
  goalkeeping: {
    diving: number;
    handling: number;
    kicking: number;
    positioning: number;
    reflexes: number;
  };
}

export interface HiddenAttributes {
  matchAttitude: number;           // 1-20: Thái độ thi đấu / Quyết tâm trận lớn
  trainingAttitude: number;        // 1-20: Thái độ luyện tập (tốc độ tăng CA)
  dressingRoomTemperament: number; // 1-20: Thái độ phòng thay đồ (hòa đồng vs gây rối)
  tacticalObedience: number;       // 1-20: Mức độ tuân thủ chiến thuật vs phá kỷ luật
  injuryProneness: number;         // 1-20: Tỉ lệ dễ chấn thương
  loyalty: number;                 // 1-20: Mức độ trung thành
}

export interface InjuryRecord {
  season: number;
  type: string;
  weeksOut: number;
}

export interface CareerSeasonStat {
  season: string;
  apps: number;
  goals: number;
  assists: number;
  minutes: number;
  yellowCards: number;
  redCards: number;
  avgRating: number;
}

export interface PlayerPlaystyle {
  bestRole: string;
  name: string;
  tags: string[];
}

export interface Player {
  id: string;
  name: string;
  age: number;
  nation: string;
  clubId: string | null;
  clubName: string;
  leagueId: string | null;
  position: string;
  positionGroup: PositionGroup;
  secondaryPositions: string[];
  preferredFoot: 'left' | 'right' | 'both';
  weakFoot: number;
  skillMoves: number;
  heightCm: number;
  weightKg: number;
  ca: number;
  pa: number;
  attributes: PlayerAttributes;
  traits: string[];
  setPieceRoles: {
    isCaptain: boolean;
    penaltyTaker: boolean;
    cornerLeft: boolean;
    cornerRight: boolean;
    fkShort: boolean;
    fkLong: boolean;
  };
  marketValueEur: number;
  weeklyWageEur: number;
  releaseClauseEur: number;
  contractUntilYear: number;
  agentName: string | null;
  internationalCaps: number;
  hierarchyTier: 'team_leader' | 'highly_influential' | 'influential' | 'other';
  hiddenAttributes?: HiddenAttributes;
  injuryHistory?: InjuryRecord[];
  playstyle?: PlayerPlaystyle;
  careerStats?: CareerSeasonStat[];
  loanInfo?: PlayerLoanInfo | null;
  recentGrowth?: Record<string, number>;
  photoUrl?: string;
  cardUrl?: string;
  // Runtime season state
  stamina?: number;
  morale?: number;
  yellowCards?: number;
  redCards?: number;
  suspendedMatches?: number;
  injuredWeeks?: number;
  goals?: number;
  assists?: number;
  appearances?: number;
  avgRating?: number;
  recentRatings?: number[];
}

export interface Club {
  id: string;
  name: string;
  leagueId: string;
  leagueName: string;
  country: string;
  stadiumName: string;
  stadiumSeats: number;
  reputation: number;
  squadSize: number;
  avgOvrTop11: number;
  totalMarketValueEur: number;
  transferBudgetEur: number;
  wageBudgetWeeklyEur: number;
  balanceEur: number;
  coachId: string | null;
  logoUrl?: string;
  primaryColor?: string;
}

export interface League {
  id: string;
  name: string;
  clubCount: number;
  reputation: number;
  prizePoolEur: number;
}

export interface Manager {
  id: string;
  name: string;
  clubId: string | null;
  clubName: string;
  age: number;
  nationality: string;
  coachingBadge: string;
  avgTermYears: number;
  reputation: number;
  totalTrophies: number;
  majorTrophies: number;
  uclTitles: number;
  coaching: {
    attacking: number;
    defending: number;
    technical: number;
    tactical: number;
    fitness: number;
    goalkeeping: number;
    mental: number;
    workingWithYoungsters: number;
  };
  mental: {
    tacticalKnowledge: number;
    manManagement: number;
    motivating: number;
    discipline: number;
    adaptability: number;
    judgingAbility: number;
    judgingPotential: number;
  };
  tacticalProfile: {
    preferredStyle: TacticalStyleId;
    preferredFormation: string;
    secondFormation: string;
    coachingStyle: string;
    tendencies: {
      attackingBias: number;
      pressingBias: number;
      zonalVsManMarking: number;
      earlySubHabit: number;
      youthTrust: number;
      setPieceFocus: number;
    };
  };
}

export interface RoleSlot {
  slotId: string;
  label: string;
  playerId: string;
  positionGroup: PositionGroup;
  oopZone: ZoneCoord;
  customIpZone?: ZoneCoord;
  roleId: string;
  duty: Duty;
}

export interface TeamInstructions {
  mentality: 'very_defensive' | 'defensive' | 'balanced' | 'positive' | 'attacking';
  inPossession: {
    width: 'narrow' | 'standard' | 'wide';
    passingDirectness: 'shorter' | 'standard' | 'direct';
    tempo: 'lower' | 'standard' | 'higher';
    playOutOfDefence: boolean;
    passIntoSpace: boolean;
    workBallIntoBox: boolean;
    overlap: boolean;
  };
  inTransition: {
    whenLost: 'counter_press' | 'regroup';
    whenWon: 'counter' | 'hold_shape';
  };
  outOfPossession: {
    defensiveLine: 'lower' | 'standard' | 'higher';
    lineOfEngagement: 'low_block' | 'mid_block' | 'high_press';
    triggerPress: 'less' | 'standard' | 'more';
    trapDirection: 'none' | 'outside' | 'inside';
    tackling: 'stay_on_feet' | 'standard' | 'get_stuck_in';
  };
}

export interface SetPieceConfig {
  attackingCorner: {
    delivery: 'in_swinging' | 'out_swinging';
    target: 'near_post' | 'far_post' | 'centre' | 'short' | 'mixed';
    aerialThreats: number; // 3-6
    outsideBox: number;    // 1-2
    stayBack: number;      // 1-4 (recommended >= 2)
  };
  defendingCorner: {
    zonalMark: number;     // 2-4
    manMark: number;       // 3-5
    edgeOfArea: number;    // 1-2
    stayForward: number;   // 0-2
  };
  throwInStyle: 'short' | 'mixed' | 'long_flat';
  freeKickStyle: 'direct' | 'best_header' | 'short';
  takers: {
    cornerTakerId: string;
    freeKickTakerId: string;
    penaltyTakerId: string;
  };
}

export interface TacticalFamiliarity {
  positionRoleDuty: number;
  mentality: number;
  passingStyle: number;
  creativeFreedom: number;
  closingDown: number;
  marking: number;
  width: number;
  tempo: number;
}

export type TrainingFocus =
  | 'match_tactics'
  | 'attacking'
  | 'defending'
  | 'physical_press'
  | 'set_pieces'
  | 'recovery';

export type SkillTrackId =
  | 'finishing_attack'
  | 'playmaking_passing'
  | 'dribbling_wing'
  | 'defending_positioning'
  | 'physical_athleticism'
  | 'goalkeeping';

export interface PlayerSkillPlan {
  playerId: string;
  trackId: SkillTrackId;
  xp: number; // 0..100
  levelsGained: number;
  lastLeveledAttr?: string;
}

export interface PlayerLoanInfo {
  parentClubId: string;
  parentClubName: string;
  loanClubId: string;
  loanClubName: string;
  wageSharePct: number; // 50..100
  startWeek: number;
  endSeasonYear: number;
  matchesPlayed: number;
  goals: number;
  assists: number;
  avgRating: number;
  caGainedOnLoan: number;
}

export interface IndividualTrainingPlan {
  playerId: string;
  targetTrait: string;
  weeksCompleted: number;
  weeksRequired: number;
}

export interface PositionTrainingPlan {
  playerId: string;
  targetPosition: string;
  weeksCompleted: number;
  weeksRequired: number;
}

export type YouthTrainingFocus = 'balanced' | 'technical' | 'physical' | 'mental';

export interface YouthAcademyPlayer {
  id: string;
  name: string;
  nation: string;
  age: number; // 15..18
  position: string;
  positionGroup: PositionGroup;
  secondaryPositions: string[];
  preferredFoot: 'Right' | 'Left';
  heightCm: number;
  weightKg: number;
  ca: number;
  pa: number;
  potentialStars: number; // 3..5
  growthXp: number; // 0..100
  levelsGained: number;
  trainingFocus: YouthTrainingFocus;
  mentorPlayerId?: string | null;
  joinedWeek: number;
}

export interface CupMatch {
  id: string;
  cupId: 'ucl' | 'uel' | 'domestic_cup';
  phase?: 'league' | 'playoff' | 'knockout';
  matchday?: number; // 1..8 for Swiss League Phase
  leg?: 1 | 2; // 2-leg knockout ties (Play-off, R16, QF, SF)
  tieId?: string; // shared id linking Leg 1 and Leg 2
  aggregateScore?: string; // e.g. "4-3" on Leg 2
  roundName: 'Vòng phân hạng' | 'Play-off' | 'Vòng 1/8' | 'Tứ kết' | 'Bán kết' | 'Chung kết';
  roundIndex: number; // -1 for Swiss league phase; 0..4 for Playoff/R16/QF/SF/F
  week: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  penaltiesWinnerId?: string;
  penaltyScore?: string;
  winnerId?: string;
}

export interface IncomingBid {
  id: string;
  week: number;
  buyerClubId: string;
  buyerClubName: string;
  playerId: string;
  playerName: string;
  offerFeeEur: number;
  countered?: boolean;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface CupCompetition {
  id: 'ucl' | 'uel' | 'domestic_cup';
  name: string;
  seasonYear: number;
  format?: 'swiss' | 'knockout';
  participants?: { clubId: string; pot: 1 | 2 | 3 | 4 }[];
  matches: CupMatch[];
  championClubId?: string;
}

export interface SeasonAwardRecord {
  seasonYear: number;
  ballonDor: { playerId: string; playerName: string; clubName: string; goals: number; assists: number; avgRating: number };
  goldenBoot: { playerId: string; playerName: string; clubName: string; goals: number };
  topPlaymaker: { playerId: string; playerName: string; clubName: string; assists: number };
  goldenBoy: { playerId: string; playerName: string; clubName: string; age: number; ca: number; avgRating: number };
}

export interface StaffSlot {
  role: 'assistant' | 'fitness' | 'set_piece' | 'scout' | 'physio';
  title: string;
  name: string;
  stars: number; // 1..5
  weeklyWageEur: number;
}

export interface ClubFacilities {
  stadiumLevel: number;  // 1..5
  trainingLevel: number; // 1..5
  youthLevel: number;    // 1..5
}

export interface TrophyRecord {
  seasonYear: number;
  competitionName: string;
  clubId: string;
  clubName: string;
}

export interface Tactics {
  formationId: string;
  styleId: TacticalStyleId;
  instructions: TeamInstructions;
  startingXI: RoleSlot[];
  substitutes: string[];
  setPieces?: SetPieceConfig;
}

export interface MatchEvent {
  minute: number;
  teamId: string;
  type:
    | 'kickoff'
    | 'halftime'
    | 'buildup'
    | 'dribble'
    | 'interception'
    | 'cross'
    | 'block'
    | 'offside'
    | 'goal'
    | 'shot'
    | 'save'
    | 'corner'
    | 'yellow'
    | 'red'
    | 'injury'
    | 'tactical_foul'
    | 'press_broken'
    | 'la_pausa'
    | 'counter'
    | 'sub'
    | 'shout'
    | 'fulltime';
  playerId?: string;
  assistPlayerId?: string;
  fromPlayerId?: string;
  text: string;
  ballX: number; // 0..100
  ballY: number; // 0..100
  passFromX?: number; // 0..100
  passFromY?: number; // 0..100
  waypoints?: { x: number; y: number; playerId?: string; lofted?: boolean; isShot?: boolean }[];
  xg?: number;
  banMatches?: number;
}

export interface MatchStats {
  homePossession: number;
  awayPossession: number;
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
}

export interface MatchResult {
  fixtureId: string;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
  stats: MatchStats;
  events: MatchEvent[];
  playerRatings: Record<string, number>;
  yellowCardPlayerIds: string[];
  redCards: { playerId: string; banMatches: number; reason: string }[];
  injuries: { playerId: string; type: string; weeksOut: number }[];
  goalScorers: { playerId: string; assistPlayerId?: string; minute: number; teamId: string }[];
  staminaEnd: Record<string, number>;
}

export interface Fixture {
  id: string;
  leagueId: string;
  week: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  result?: MatchResult;
}

export interface StandingRow {
  clubId: string;
  clubName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
}

export interface NewsItem {
  id: string;
  week: number;
  title: string;
  body: string;
  category: 'match' | 'discipline' | 'finance' | 'season' | 'tactics';
}
