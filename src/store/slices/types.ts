import type { StateCreator } from 'zustand';
import type {
  Club,
  ClubFacilities,
  CupCompetition,
  Fixture,
  IncomingBid,
  IndividualTrainingPlan,
  League,
  Manager,
  NewsItem,
  Player,
  PlayerSkillPlan,
  PositionTrainingPlan,
  SeasonAwardRecord,
  SetPieceConfig,
  SkillTrackId,
  StaffSlot,
  TacticalFamiliarity,
  TacticalStyleId,
  Tactics,
  TeamInstructions,
  TrainingFocus,
  TrophyRecord,
  YouthAcademyPlayer,
  YouthTrainingFocus,
  ZoneCoord,
} from '../../types/game';
import type { LiveMatchSession } from '../../engine/matchEngine';
import type { TransferRecord } from '../../engine/transferEngine';
import type { SaveSlotId, SaveSlotSummary } from '../persistence';
import type { AccountProfile } from '../../services/accountService';
import type { DerbyInfo, PressConferenceBonus, PressOption } from '../../engine/rivalryEngine';

export type ActiveTab =
  | 'overview'
  | 'prematch'
  | 'tactics'
  | 'setpieces'
  | 'training'
  | 'dressingroom'
  | 'squad'
  | 'transfers'
  | 'league'
  | 'cups'
  | 'staff'
  | 'pvp'
  | 'matchday';

export interface SavedCareerPayload {
  userClubId: string;
  activeLeagueId: string;
  seasonYear: number;
  currentWeek: number;
  maxWeeks: number;
  fixtures: Fixture[];
  worldFixturesByLeague?: Record<string, Fixture[]>;
  tacticsByClub: Record<string, Tactics>;
  clubsById: Record<string, Club>;
  playersById: Record<string, Player>;
  news: NewsItem[];
  transferHistory: TransferRecord[];
  incomingBids?: IncomingBid[];
  tacticalFamiliarity?: TacticalFamiliarity;
  setPieceFamiliarity?: number;
  trainingFocus?: TrainingFocus;
  individualTraining?: IndividualTrainingPlan[];
  skillTrainingPlans?: PlayerSkillPlan[];
  positionTrainingPlans?: PositionTrainingPlan[];
  youthAcademy?: YouthAcademyPlayer[];
  lastYouthIntakeWeek?: number;
  managerSupport?: number;
  lastTeamMeetingWeek?: number;
  ucl?: CupCompetition | null;
  uel?: CupCompetition | null;
  domesticCup?: CupCompetition | null;
  staff?: StaffSlot[];
  facilities?: ClubFacilities;
  trophies?: TrophyRecord[];
  seasonAwards?: SeasonAwardRecord[];
  fogOfWarEnabled?: boolean;
  scoutedPlayerIds?: string[];
  scoutsUsedThisWeek?: number;
  managerReputation?: number;
  managerName?: string;
  ffpNetHistory?: number[];
  pointsDeductions?: Record<string, number>;
  ffpTransferBanActive?: boolean;
  seasonRevenueEur?: number;
  seasonExpenseEur?: number;
}

export interface GameStore {
  loaded: boolean;
  loading: boolean;
  cloudSyncing: boolean;
  backendOnline: boolean;
  currentAccount: AccountProfile | null;
  hasSave: boolean;
  activeSlotId: SaveSlotId;
  saveSlots: SaveSlotSummary[];
  savedSummary: {
    clubId: string;
    clubName: string;
    seasonYear: number;
    currentWeek: number;
    managerName: string;
  } | null;
  saveStatus: string | null;
  leagues: League[];
  clubsById: Record<string, Club>;
  playersById: Record<string, Player>;
  basePlayersById: Record<string, Player>;
  managersById: Record<string, Manager>;

  // Career state
  userClubId: string | null;
  activeLeagueId: string | null;
  seasonYear: number;
  currentWeek: number;
  maxWeeks: number;
  fixtures: Fixture[];
  worldFixturesByLeague: Record<string, Fixture[]>;
  tacticsByClub: Record<string, Tactics>;
  news: NewsItem[];
  transferHistory: TransferRecord[];
  incomingBids: IncomingBid[];
  activeTab: ActiveTab;

  // Phase 3: Training, Tactical Familiarity & Dressing Room
  tacticalFamiliarity: TacticalFamiliarity;
  setPieceFamiliarity: number;
  trainingFocus: TrainingFocus;
  individualTraining: IndividualTrainingPlan[];
  skillTrainingPlans: PlayerSkillPlan[];
  positionTrainingPlans: PositionTrainingPlan[];
  youthAcademy: YouthAcademyPlayer[];
  lastYouthIntakeWeek: number;
  managerSupport: number; // 0-100
  lastTeamMeetingWeek: number;

  // Phase 4+: Cups (UCL + UEL + Domestic), Staff, Facilities, FFP, Trophies, Awards, Scouting & Job Market
  ucl: CupCompetition | null;
  uel: CupCompetition | null;
  domesticCup: CupCompetition | null;
  staff: StaffSlot[];
  facilities: ClubFacilities;
  trophies: TrophyRecord[];
  seasonAwards: SeasonAwardRecord[];
  fogOfWarEnabled: boolean;
  scoutedPlayerIds: string[];
  scoutsUsedThisWeek: number;
  managerReputation: number;
  managerName: string;
  sackedReason: string | null;
  ffpNetHistory: number[]; // Rolling last 3 seasons net profit/loss
  pointsDeductions: Record<string, number>;
  ffpTransferBanActive: boolean;
  seasonRevenueEur: number;
  seasonExpenseEur: number;

  // Live Match Session (User's interactive 2D match)
  pressConferenceBonus: PressConferenceBonus | null;
  oppositionInstructions: {
    tightMarkStar: boolean;
    triggerPressMidfield: boolean;
    showOntoWeakerFoot: boolean;
  };
  toggleOppositionInstruction: (
    key: 'tightMarkStar' | 'triggerPressMidfield' | 'showOntoWeakerFoot'
  ) => void;
  liveSession: LiveMatchSession | null;
  liveUserSide: 'home' | 'away' | null;
  liveMatchContext: {
    type: 'league' | 'ucl' | 'uel' | 'domestic_cup' | 'pvp';
    matchId: string;
    title: string;
    isKnockout: boolean;
    derbyInfo?: DerbyInfo | null;
    pvpOpponentUserId?: string;
    pvpOpponentName?: string;
  } | null;

  // Actions
  loadDatabase: () => Promise<void>;
  refreshAccountSlots: () => Promise<void>;
  loginAccountSession: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerAccountSession: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logoutAccountSession: () => Promise<void>;
  startCareer: (clubId: string, opts?: { managerName?: string; slotId?: SaveSlotId }) => void;
  setManagerName: (name: string) => void;
  selectSaveSlot: (slotId: SaveSlotId) => void;
  deleteSaveSlot: (slotId: SaveSlotId) => Promise<void>;
  returnToClubSelect: () => void;
  loadSavedGame: (slotId?: SaveSlotId) => Promise<boolean>;
  saveGame: (slotId?: SaveSlotId) => Promise<void>;
  submitPressConference: (option: PressOption, fixtureKey: string) => void;
  exportSaveJson: () => string;
  exportSignedSaveJson: () => Promise<string>;
  importSaveJson: (raw: string) => Promise<{ ok: boolean; message: string }>;
  setActiveTab: (tab: ActiveTab) => void;
  setFormation: (formationId: string) => void;
  applyStylePreset: (styleId: TacticalStyleId) => void;
  updateTactics: (tactics: Tactics) => void;
  swapStarterPlayer: (slotId: string, newPlayerId: string) => void;
  moveStarterSlotZone: (slotId: string, targetZone: ZoneCoord, mode?: 'oop' | 'ip') => void;
  resetCustomIpZones: () => void;
  toggleSubPlayer: (playerId: string) => void;
  autoPickUserLineup: () => void;
  updateSetPieces: (config: SetPieceConfig) => void;
  setTrainingFocus: (focus: TrainingFocus) => void;
  assignIndividualTraitTraining: (playerId: string, targetTrait: string) => void;
  assignSkillTraining: (playerId: string, trackId: SkillTrackId | null) => void;
  assignPositionTraining: (playerId: string, targetPosition: string | null) => void;
  runYouthIntake: () => { ok: boolean; message: string };
  setYouthAcademyMentor: (youthId: string, seniorPlayerId: string | null) => void;
  setYouthAcademyFocus: (youthId: string, focus: YouthTrainingFocus) => void;
  promoteYouthPlayer: (youthId: string) => { ok: boolean; message: string };
  releaseYouthPlayer: (youthId: string) => void;
  loanOutPlayer: (playerId: string, targetClubId: string, wageSharePct: number) => void;
  recallLoanedPlayer: (playerId: string) => void;
  loanInPlayer: (playerId: string) => { ok: boolean; message: string };
  renewPlayerContract: (
    playerId: string,
    newWeeklyWageEur: number,
    years: number
  ) => { ok: boolean; message: string };
  respondToIncomingBid: (
    bidId: string,
    action: 'accept' | 'counter' | 'reject'
  ) => { ok: boolean; message: string };
  holdTeamMeeting: (tone: 'praise' | 'encourage' | 'demand_focus') => string;
  applyTeamTalk: (phase: 'prematch' | 'halftime', tone: 'inspire' | 'demand' | 'calm' | 'focus') => void;
  upgradeStaffRole: (role: StaffSlot['role']) => string;
  upgradeFacility: (kind: keyof ClubFacilities) => string;
  scoutPlayer: (playerId: string) => { ok: boolean; message: string };
  switchUserClub: (newClubId: string) => void;


  // Live Match actions
  playCurrentWeek: () => void;
  startPvpMatch: (opponent: {
    userId: string;
    managerName: string;
    clubId: string;
    formationId: string;
    styleId: TacticalStyleId;
    tactics?: Tactics;
  }) => void;
  tickLiveMatch: () => void;
  tweakLiveTactics: (
    patch: Partial<TeamInstructions> & {
      whenLost?: 'counter_press' | 'regroup';
      whenWon?: 'counter' | 'hold_shape';
      lineOfEngagement?: 'low_block' | 'mid_block' | 'high_press';
      tackling?: 'stay_on_feet' | 'standard' | 'get_stuck_in';
      wasteTime?: boolean;
    }
  ) => void;
  sendLiveShout: (shout: 'encourage' | 'demand_more' | 'focus' | 'calm_down' | 'praise') => boolean;
  makeLiveSub: (outSlotId: string, inPlayerId: string) => boolean;
  swapLivePosition: (slotIdA: string, slotIdB: string) => boolean;
  simulateToFullTime: () => void;
  finishMatchAndAdvance: () => void;

  // Transfer Market & Finance actions
  completeUserPurchase: (
    playerId: string,
    feeEur: number,
    weeklyWageEur: number,
    contractYears: number
  ) => void;
  sellUserPlayer: (playerId: string) => void;
  adjustBudgetSlider: (transferDeltaEur: number) => void;

  startNextSeason: () => void;
}


export type StoreSlice<T> = StateCreator<GameStore, [], [], T>;
