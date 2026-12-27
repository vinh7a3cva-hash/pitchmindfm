import { create } from 'zustand';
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
  PositionGroup,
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
  ZoneCoord,
} from '../types/game';
import { advanceCupForWeek, generateSeasonCups } from '../engine/cupEngine';
import {
  getDefaultTrackForPlayer,
  processWeeklyDevelopmentAndLoans,
} from '../engine/developmentEngine';
import { autoPickTactics, FORMATIONS, ROLES, TACTICAL_PRESETS } from '../engine/formations';
import {
  applyLiveShout,
  applyLiveTacticChange,
  createLiveMatchSession,
  extractMatchResult,
  makeLiveSubstitution,
  simulateMatch,
  stepMatchMinute,
  type LiveMatchSession,
} from '../engine/matchEngine';
import {
  applyMatchResultToState,
  computeStandings,
  generateLeagueFixtures,
  processEndOfSeason,
} from '../engine/seasonEngine';
import {
  generateIncomingAiBids,
  simulateWeeklyAiTransfers,
  type TransferRecord,
} from '../engine/transferEngine';
import {
  deleteSaveSlotFromIndexedDb,
  listAllSaveSlots,
  loadCareerFromIndexedDb,
  migrateLegacySavesToAccount,
  saveCareerToIndexedDb,
  type SaveSlotId,
  type SaveSlotSummary,
} from './persistence';
import {
  deleteSlotOnCloudIfOnline,
  fetchCloudSlotList,
  fetchSlotFromCloudIfOnline,
  loginWithAccount,
  logoutFromAccount,
  registerWithAccount,
  restoreAccountSession,
  syncSlotToCloudIfOnline,
  type AccountProfile,
} from '../services/accountService';
import {
  buildSlotSummary,
  hydrateSavePayload,
  serializeCompactSave,
  type CompactPlayerDiffContainer,
} from './saveHelpers';
import {
  createSignedSaveJson,
  parseAndVerifySaveJson,
  sanitizeNumber,
  sanitizeText,
} from '../security/saveSecurity';
import {
  getDerbyInfo,
  type DerbyInfo,
  type PressConferenceBonus,
  type PressOption,
} from '../engine/rivalryEngine';
import {
  collectWorldLeagueChampions,
  generateAllWorldFixtures,
  simulateOtherLeaguesForWeek,
} from '../engine/worldLeagueEngine';

export type ActiveTab =
  | 'overview'
  | 'tactics'
  | 'setpieces'
  | 'training'
  | 'dressingroom'
  | 'squad'
  | 'transfers'
  | 'league'
  | 'cups'
  | 'staff'
  | 'matchday';

interface SavedCareerPayload {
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

interface GameStore {
  loaded: boolean;
  loading: boolean;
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
    type: 'league' | 'ucl' | 'uel' | 'domestic_cup';
    matchId: string;
    title: string;
    isKnockout: boolean;
    derbyInfo?: DerbyInfo | null;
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
  editPlayerInDb: (playerId: string, patch: Partial<Player>) => void;
  createCustomPlayer: (
    clubId: string,
    info: { name: string; position: string; positionGroup: Player['positionGroup']; age: number; ca: number; pa: number }
  ) => void;

  // Live Match actions
  playCurrentWeek: () => void;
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

export const useGameStore = create<GameStore>((set, get) => ({
  loaded: false,
  loading: false,
  backendOnline: false,
  currentAccount: null,
  hasSave: false,
  activeSlotId: 'slot_1',
  saveSlots: [],
  savedSummary: null,
  saveStatus: null,
  leagues: [],
  clubsById: {},
  playersById: {},
  basePlayersById: {},
  managersById: {},

  userClubId: null,
  activeLeagueId: null,
  seasonYear: 2026,
  currentWeek: 1,
  maxWeeks: 38,
  fixtures: [],
  worldFixturesByLeague: {},
  tacticsByClub: {},
  news: [],
  transferHistory: [],
  incomingBids: [],
  activeTab: 'overview',
  tacticalFamiliarity: {
    positionRoleDuty: 72,
    mentality: 70,
    passingStyle: 68,
    creativeFreedom: 70,
    closingDown: 66,
    marking: 70,
    width: 72,
    tempo: 68,
  },
  setPieceFamiliarity: 65,
  trainingFocus: 'match_tactics',
  individualTraining: [],
  skillTrainingPlans: [],
  managerSupport: 78,
  lastTeamMeetingWeek: -10,
  ucl: null,
  uel: null,
  domesticCup: null,
  staff: [
    { role: 'assistant', title: 'Trợ lý HLV (Assistant Manager)', name: 'Marco Rossi', stars: 3, weeklyWageEur: 12000 },
    { role: 'fitness', title: 'HLV Thể lực (Fitness Coach)', name: 'Lukas Weber', stars: 3, weeklyWageEur: 9000 },
    { role: 'set_piece', title: 'HLV Cố định (Set Piece Coach)', name: 'Nicolas Jover Jr.', stars: 3, weeklyWageEur: 9000 },
    { role: 'scout', title: 'Trưởng Tuyển trạch (Chief Scout)', name: 'Paulo Mendes', stars: 3, weeklyWageEur: 10000 },
    { role: 'physio', title: 'Bác sĩ Thể thao (Head Physio)', name: 'Dr. Elena Novak', stars: 3, weeklyWageEur: 8500 },
  ],
  facilities: { stadiumLevel: 2, trainingLevel: 2, youthLevel: 2 },
  trophies: [],
  seasonAwards: [],
  fogOfWarEnabled: true,
  scoutedPlayerIds: [],
  scoutsUsedThisWeek: 0,
  managerReputation: 74,
  managerName: 'HLV Trưởng',
  sackedReason: null,
  ffpNetHistory: [0, 0],
  pointsDeductions: {},
  ffpTransferBanActive: false,
  seasonRevenueEur: 0,
  seasonExpenseEur: 0,
  pressConferenceBonus: null,
  oppositionInstructions: {
    tightMarkStar: false,
    triggerPressMidfield: false,
    showOntoWeakerFoot: false,
  },
  toggleOppositionInstruction: (key) =>
    set((s) => ({
      oppositionInstructions: {
        ...s.oppositionInstructions,
        [key]: !s.oppositionInstructions[key],
      },
    })),
  liveSession: null,
  liveUserSide: null,
  liveMatchContext: null,

  loadDatabase: async () => {
    if (get().loaded || get().loading) return;
    set({ loading: true });
    const [leaguesRes, clubsRes, playersRes, managersRes, sessionInfo] = await Promise.all([
      fetch('/data/leagues.json'),
      fetch('/data/clubs.json'),
      fetch('/data/players.gz'),
      fetch('/data/managers.json'),
      restoreAccountSession().catch(() => ({ backendOnline: false, account: null })),
    ]);
    const leagues: League[] = await leaguesRes.json();
    const clubs: Club[] = await clubsRes.json();
    const playersBuf = await playersRes.arrayBuffer();
    const playersBytes = new Uint8Array(playersBuf);
    let players: Player[];
    if (
      playersBytes.length >= 2 &&
      playersBytes[0] === 0x1f &&
      playersBytes[1] === 0x8b &&
      typeof DecompressionStream !== 'undefined'
    ) {
      const decompressed = new Blob([playersBytes])
        .stream()
        .pipeThrough(new DecompressionStream('gzip'));
      players = JSON.parse(await new Response(decompressed).text()) as Player[];
    } else {
      players = JSON.parse(new TextDecoder('utf-8').decode(playersBytes)) as Player[];
    }
    const managers: Manager[] = await managersRes.json();

    const clubsById: Record<string, Club> = {};
    for (const c of clubs) clubsById[c.id] = c;

    const playersById: Record<string, Player> = {};
    for (const p of players) {
      playersById[p.id] = {
        ...p,
        stamina: 100,
        morale: 78,
        yellowCards: 0,
        redCards: 0,
        suspendedMatches: 0,
        injuredWeeks: 0,
        goals: 0,
        assists: 0,
        appearances: 0,
        recentRatings: [],
      };
    }

    const managersById: Record<string, Manager> = {};
    for (const m of managers) managersById[m.id] = m;

    set({
      loaded: true,
      loading: false,
      backendOnline: sessionInfo.backendOnline,
      currentAccount: sessionInfo.account,
      managerName: sessionInfo.account ? sessionInfo.account.username : 'HLV Trưởng',
      leagues,
      clubsById,
      playersById,
      basePlayersById: playersById,
      managersById,
    });

    if (sessionInfo.account) {
      await get().refreshAccountSlots();
    }
  },

  refreshAccountSlots: async () => {
    const { currentAccount, clubsById } = get();
    if (!currentAccount) {
      set({ saveSlots: [], hasSave: false, savedSummary: null, activeSlotId: 'slot_1' });
      return;
    }

    await migrateLegacySavesToAccount(currentAccount.userId).catch(() => 0);
    const [localRaw, cloudList] = await Promise.all([
      listAllSaveSlots<SavedCareerPayload & { savedAt?: number }>(currentAccount.userId).catch(() => []),
      fetchCloudSlotList(currentAccount).catch(() => []),
    ]);

    const mergedMap = new Map<SaveSlotId, SaveSlotSummary>();
    const cloudBySlot = new Map(cloudList.map((c) => [c.slotId, c]));

    for (const { slotId, data } of localRaw) {
      mergedMap.set(slotId, buildSlotSummary(slotId, data, clubsById, data.savedAt));
    }
    for (const cl of cloudList) {
      const existing = mergedMap.get(cl.slotId);
      if (!existing || cl.savedAt >= existing.savedAt) {
        mergedMap.set(cl.slotId, {
          slotId: cl.slotId,
          clubId: cl.clubId,
          clubName: cl.clubName,
          seasonYear: cl.seasonYear,
          currentWeek: cl.currentWeek,
          managerName: cl.managerName,
          savedAt: cl.savedAt,
          syncedCloud: true,
        });
      } else {
        mergedMap.set(cl.slotId, { ...existing, syncedCloud: true });
      }
    }

    // Auto-push local unsynced saves to Cloud (compacted to < 400KB) so cross-browser logins stay in sync!
    if (currentAccount.mode === 'cloud' && localRaw.length > 0) {
      const basePlayers = get().basePlayersById;
      for (const { slotId, data } of localRaw) {
        const cloudSlot = cloudBySlot.get(slotId);
        const localSavedAt = data.savedAt ?? 0;
        if (!cloudSlot || localSavedAt > cloudSlot.savedAt + 2000) {
          const compactPayload =
            (data as unknown as CompactPlayerDiffContainer).formatVersion === 2
              ? data
              : serializeCompactSave(data, basePlayers);
          const ok = await syncSlotToCloudIfOnline(currentAccount, slotId, compactPayload).catch(() => false);
          if (ok) {
            const cur = mergedMap.get(slotId);
            if (cur) mergedMap.set(slotId, { ...cur, syncedCloud: true });
          }
        }
      }
    }

    const saveSlots = Array.from(mergedMap.values()).sort((a, b) => b.savedAt - a.savedAt);
    const latest = saveSlots[0] ?? null;
    set({
      saveSlots,
      hasSave: saveSlots.length > 0,
      activeSlotId: latest?.slotId ?? 'slot_1',
      savedSummary: latest
        ? {
            clubId: latest.clubId,
            clubName: latest.clubName,
            seasonYear: latest.seasonYear,
            currentWeek: latest.currentWeek,
            managerName: latest.managerName,
          }
        : null,
    });
  },

  loginAccountSession: async (username, password) => {
    const res = await loginWithAccount(username, password);
    if (!res.ok || !res.account) {
      return { ok: false, error: res.error ?? 'Đăng nhập thất bại.' };
    }
    set({
      currentAccount: res.account,
      backendOnline: res.account.mode === 'cloud',
      managerName: res.account.username,
    });
    await get().refreshAccountSlots();
    return { ok: true };
  },

  registerAccountSession: async (username, password) => {
    const res = await registerWithAccount(username, password);
    if (!res.ok || !res.account) {
      return { ok: false, error: res.error ?? 'Đăng ký thất bại.' };
    }
    set({
      currentAccount: res.account,
      backendOnline: res.account.mode === 'cloud',
      managerName: res.account.username,
    });
    await get().refreshAccountSlots();
    return { ok: true };
  },

  logoutAccountSession: async () => {
    const { currentAccount, userClubId } = get();
    if (userClubId && currentAccount) {
      await get().saveGame();
    }
    await logoutFromAccount(currentAccount);
    set({
      currentAccount: null,
      userClubId: null,
      activeLeagueId: null,
      saveSlots: [],
      hasSave: false,
      savedSummary: null,
      activeSlotId: 'slot_1',
      liveSession: null,
      liveUserSide: null,
      liveMatchContext: null,
      saveStatus: null,
    });
  },

  setManagerName: (name) => set({ managerName: sanitizeText(name, 28, 'HLV Trưởng') }),

  selectSaveSlot: (slotId) => set({ activeSlotId: slotId }),

  deleteSaveSlot: async (slotId) => {
    const { currentAccount } = get();
    await deleteSaveSlotFromIndexedDb(slotId, currentAccount?.userId);
    void deleteSlotOnCloudIfOnline(currentAccount, slotId);
    const remaining = get().saveSlots.filter((s) => s.slotId !== slotId);
    const latest = remaining[0] ?? null;
    set({
      saveSlots: remaining,
      hasSave: remaining.length > 0,
      savedSummary: latest
        ? {
            clubId: latest.clubId,
            clubName: latest.clubName,
            seasonYear: latest.seasonYear,
            currentWeek: latest.currentWeek,
            managerName: latest.managerName,
          }
        : null,
      activeSlotId: latest?.slotId ?? 'slot_1',
    });
  },

  submitPressConference: (option, fixtureKey) => {
    const { userClubId, currentWeek, playersById, managerSupport, news } = get();
    if (!userClubId) return;
    const nextPlayers = structuredClone(playersById);
    for (const p of Object.values(nextPlayers)) {
      if (p.clubId === userClubId) {
        p.morale = Math.max(25, Math.min(100, (p.morale ?? 78) + option.moraleDelta));
      }
    }
    const bonus: PressConferenceBonus = {
      week: currentWeek,
      fixtureKey,
      stance: option.id,
      headline: option.label,
      userBonusDelta: option.userBonusDelta,
      oppBonusDelta: option.oppBonusDelta,
      moraleDelta: option.moraleDelta,
      foulBoost: option.foulBoost,
      repDeltaOnWin: option.repDeltaOnWin,
    };
    const pressNews: NewsItem = {
      id: `news_press_${currentWeek}_${Date.now()}`,
      week: currentWeek,
      title: `Họp báo trước trận: "${option.label}"`,
      body: `${option.quote} — Hiệu ứng trận đấu: ${option.effectSummary}.`,
      category: 'tactics',
    };
    set({
      playersById: nextPlayers,
      pressConferenceBonus: bonus,
      managerSupport: Math.min(100, managerSupport + (option.id === 'rally_fans' ? 2 : 1)),
      news: [pressNews, ...news].slice(0, 60),
    });
    void get().saveGame();
  },

  startCareer: (clubId: string, opts?: { managerName?: string; slotId?: SaveSlotId }) => {
    const { leagues, clubsById, playersById, managersById, managerName, activeSlotId } = get();
    const club = clubsById[clubId];
    if (!club) return;
    const finalMgrName = sanitizeText(opts?.managerName ?? managerName, 28, 'HLV Trưởng');
    const targetSlot = opts?.slotId ?? activeSlotId ?? 'slot_1';

    const worldFixturesByLeague = generateAllWorldFixtures(leagues, clubsById);
    const leagueClubs = Object.values(clubsById).filter((c) => c.leagueId === club.leagueId);
    const fixtures =
      worldFixturesByLeague[club.leagueId] ??
      generateLeagueFixtures(
        club.leagueId,
        leagueClubs.map((c) => c.id)
      );
    worldFixturesByLeague[club.leagueId] = fixtures;
    const maxWeeks = Math.max(...fixtures.map((f) => f.week));

    const tacticsByClub: Record<string, Tactics> = {};
    for (const c of leagueClubs) {
      const cPlayers = Object.values(playersById).filter((p) => p.clubId === c.id);
      const mgr = c.coachId ? managersById[c.coachId] : undefined;
      const prefForm = mgr?.tacticalProfile.preferredFormation ?? '4-3-3 DM Wide';
      const validForm = FORMATIONS.some((f) => f.id === prefForm) ? prefForm : '4-3-3 DM Wide';
      const prefStyle = mgr?.tacticalProfile.preferredStyle ?? 'gegenpress';
      tacticsByClub[c.id] = autoPickTactics(cPlayers, validForm, prefStyle);
    }

    const { ucl, uel, domesticCup } = generateSeasonCups(
      2026,
      club.leagueId,
      club.leagueName,
      clubId,
      clubsById
    );
    const defaultStaff: StaffSlot[] = [
      { role: 'assistant', title: 'Trợ lý HLV (Assistant Manager)', name: 'Marco Rossi', stars: 3, weeklyWageEur: 12000 },
      { role: 'fitness', title: 'HLV Thể lực (Fitness Coach)', name: 'Lukas Weber', stars: 3, weeklyWageEur: 9000 },
      { role: 'set_piece', title: 'HLV Cố định (Set Piece Coach)', name: 'Nicolas Jover Jr.', stars: 3, weeklyWageEur: 9000 },
      { role: 'scout', title: 'Trưởng Tuyển trạch (Chief Scout)', name: 'Paulo Mendes', stars: 3, weeklyWageEur: 10000 },
      { role: 'physio', title: 'Bác sĩ Thể thao (Head Physio)', name: 'Dr. Elena Novak', stars: 3, weeklyWageEur: 8500 },
    ];
    const startSponsor = Math.round(club.reputation * 280_000);

    set({
      activeSlotId: targetSlot,
      userClubId: clubId,
      activeLeagueId: club.leagueId,
      seasonYear: 2026,
      currentWeek: 1,
      maxWeeks,
      fixtures,
      worldFixturesByLeague,
      tacticsByClub,
      transferHistory: [],
      incomingBids: [],
      ucl,
      uel,
      domesticCup,
      staff: defaultStaff,
      facilities: {
        stadiumLevel: club.stadiumSeats >= 55000 ? 4 : club.stadiumSeats >= 35000 ? 3 : 2,
        trainingLevel: club.reputation >= 85 ? 4 : club.reputation >= 72 ? 3 : 2,
        youthLevel: club.reputation >= 85 ? 4 : 2,
      },
      trophies: [],
      seasonAwards: [],
      fogOfWarEnabled: true,
      scoutedPlayerIds: [],
      scoutsUsedThisWeek: 0,
      managerReputation: Math.min(86, Math.max(64, club.reputation - 2)),
      managerName: finalMgrName,
      sackedReason: null,
      ffpNetHistory: [0, 0],
      pointsDeductions: {},
      ffpTransferBanActive: false,
      seasonRevenueEur: startSponsor,
      seasonExpenseEur: 0,
      pressConferenceBonus: null,
      tacticalFamiliarity: {
        positionRoleDuty: 72,
        mentality: 70,
        passingStyle: 68,
        creativeFreedom: 70,
        closingDown: 66,
        marking: 70,
        width: 72,
        tempo: 68,
      },
      setPieceFamiliarity: 65,
      trainingFocus: 'match_tactics',
      individualTraining: [],
      skillTrainingPlans: [],
      managerSupport: 78,
      lastTeamMeetingWeek: -10,
      activeTab: 'overview',
      liveSession: null,
      liveUserSide: null,
      liveMatchContext: null,
      news: [
        {
          id: 'news_welcome',
          week: 1,
          title: `Chào mừng tới ${club.name}! Kỳ chuyển nhượng Hè đang mở`,
          body: `Kỳ chuyển nhượng Hè mở từ Tuần 1–4. Bạn có thể tham gia Họp báo trước trận, đàm phán mua cầu thủ, thiết lập sơ đồ 2 bản thể (Có bóng / Không bóng) rồi bấm Đá Vòng 1!`,
          category: 'tactics',
        },
      ],
    });
    void get().saveGame(targetSlot);
  },

  saveGame: async (overrideSlotId) => {
    const s = get();
    if (!s.userClubId || !s.activeLeagueId) return;
    const slotId = overrideSlotId ?? s.activeSlotId ?? 'slot_1';
    const payload: SavedCareerPayload = {
      userClubId: s.userClubId,
      activeLeagueId: s.activeLeagueId,
      seasonYear: s.seasonYear,
      currentWeek: s.currentWeek,
      maxWeeks: s.maxWeeks,
      fixtures: s.fixtures,
      worldFixturesByLeague: s.worldFixturesByLeague,
      tacticsByClub: s.tacticsByClub,
      clubsById: s.clubsById,
      playersById: s.playersById,
      news: s.news,
      transferHistory: s.transferHistory,
      incomingBids: s.incomingBids,
      tacticalFamiliarity: s.tacticalFamiliarity,
      setPieceFamiliarity: s.setPieceFamiliarity,
      trainingFocus: s.trainingFocus,
      individualTraining: s.individualTraining,
      skillTrainingPlans: s.skillTrainingPlans,
      managerSupport: s.managerSupport,
      lastTeamMeetingWeek: s.lastTeamMeetingWeek,
      ucl: s.ucl,
      uel: s.uel,
      domesticCup: s.domesticCup,
      staff: s.staff,
      facilities: s.facilities,
      trophies: s.trophies,
      seasonAwards: s.seasonAwards,
      fogOfWarEnabled: s.fogOfWarEnabled,
      scoutedPlayerIds: s.scoutedPlayerIds,
      scoutsUsedThisWeek: s.scoutsUsedThisWeek,
      managerReputation: s.managerReputation,
      managerName: s.managerName,
      ffpNetHistory: s.ffpNetHistory,
      pointsDeductions: s.pointsDeductions,
      ffpTransferBanActive: s.ffpTransferBanActive,
      seasonRevenueEur: s.seasonRevenueEur,
      seasonExpenseEur: s.seasonExpenseEur,
    };
    const compactPayload = serializeCompactSave(payload, s.basePlayersById);
    await saveCareerToIndexedDb(compactPayload, slotId, s.currentAccount?.userId);
    const cloudSynced = await syncSlotToCloudIfOnline(s.currentAccount, slotId, compactPayload).catch(() => false);
    const updatedSummary: SaveSlotSummary = {
      ...buildSlotSummary(slotId, payload, s.clubsById, Date.now()),
      syncedCloud: cloudSynced,
    };
    const nextSlots = [
      updatedSummary,
      ...s.saveSlots.filter((sl) => sl.slotId !== slotId),
    ].sort((a, b) => b.savedAt - a.savedAt);
    const accTag = s.currentAccount ? `@${s.currentAccount.username}` : `Ô ${slotId.replace('slot_', '')}`;
    set({
      activeSlotId: slotId,
      hasSave: true,
      saveSlots: nextSlots,
      savedSummary: {
        clubId: updatedSummary.clubId,
        clubName: updatedSummary.clubName,
        seasonYear: updatedSummary.seasonYear,
        currentWeek: updatedSummary.currentWeek,
        managerName: updatedSummary.managerName,
      },
      saveStatus: cloudSynced ? `Đã đồng bộ ${accTag} (Cloud ✓)` : `Đã lưu vào ${accTag}`,
    });
    window.setTimeout(() => set({ saveStatus: null }), 2500);
  },

  loadSavedGame: async (overrideSlotId) => {
    const { currentAccount, clubsById: baseClubs, basePlayersById: basePlayers, leagues } = get();
    const slotId = overrideSlotId ?? get().activeSlotId ?? 'slot_1';
    let saved = await loadCareerFromIndexedDb<
      (SavedCareerPayload & CompactPlayerDiffContainer & { savedAt?: number })
    >(slotId, currentAccount?.userId);
    // If logged into Cloud account, check if Cloud has a fresher or missing-local copy!
    if (currentAccount?.mode === 'cloud') {
      const slotMeta = get().saveSlots.find((sl) => sl.slotId === slotId);
      const needsCloud = !saved || (slotMeta && slotMeta.savedAt > (saved.savedAt ?? 0));
      if (needsCloud) {
        const cloudPayload = (await fetchSlotFromCloudIfOnline(
          currentAccount,
          slotId
        )) as (SavedCareerPayload & CompactPlayerDiffContainer) | null;
        if (cloudPayload && cloudPayload.userClubId) {
          saved = cloudPayload;
          await saveCareerToIndexedDb(cloudPayload, slotId, currentAccount.userId);
        }
      }
    }
    if (!saved) return false;
    const { clubsById: mergedClubs, playersById: mergedPlayers } = hydrateSavePayload(
      saved,
      baseClubs,
      basePlayers
    );
    const worldFixtures =
      saved.worldFixturesByLeague && Object.keys(saved.worldFixturesByLeague).length > 0
        ? { ...saved.worldFixturesByLeague, [saved.activeLeagueId]: saved.fixtures }
        : { ...generateAllWorldFixtures(leagues, mergedClubs), [saved.activeLeagueId]: saved.fixtures };
    set({
      ...saved,
      activeSlotId: slotId,
      clubsById: mergedClubs,
      playersById: mergedPlayers,
      worldFixturesByLeague: worldFixtures,
      skillTrainingPlans: saved.skillTrainingPlans ?? [],
      incomingBids: saved.incomingBids ?? [],
      uel: saved.uel ?? null,
      seasonAwards: saved.seasonAwards ?? [],
      fogOfWarEnabled: true,
      scoutedPlayerIds: saved.scoutedPlayerIds ?? [],
      scoutsUsedThisWeek: saved.scoutsUsedThisWeek ?? 0,
      managerReputation: saved.managerReputation ?? 74,
      managerName: saved.managerName ?? currentAccount?.username ?? 'HLV Trưởng',
      sackedReason: null,
      pressConferenceBonus: null,
      pointsDeductions: saved.pointsDeductions ?? {},
      ffpTransferBanActive: saved.ffpTransferBanActive ?? false,
      activeTab: 'overview',
      liveSession: null,
      liveUserSide: null,
      liveMatchContext: null,
      saveStatus: `Đã nạp tiến trình Ô ${slotId.replace('slot_', '')}!`,
    });
    window.setTimeout(() => set({ saveStatus: null }), 2500);
    return true;
  },

  exportSaveJson: () => {
    const s = get();
    const payload: SavedCareerPayload = {
      userClubId: s.userClubId ?? '',
      activeLeagueId: s.activeLeagueId ?? '',
      seasonYear: s.seasonYear,
      currentWeek: s.currentWeek,
      maxWeeks: s.maxWeeks,
      fixtures: s.fixtures,
      worldFixturesByLeague: s.worldFixturesByLeague,
      tacticsByClub: s.tacticsByClub,
      clubsById: s.clubsById,
      playersById: s.playersById,
      news: s.news,
      transferHistory: s.transferHistory,
      incomingBids: s.incomingBids,
      tacticalFamiliarity: s.tacticalFamiliarity,
      setPieceFamiliarity: s.setPieceFamiliarity,
      trainingFocus: s.trainingFocus,
      individualTraining: s.individualTraining,
      skillTrainingPlans: s.skillTrainingPlans,
      managerSupport: s.managerSupport,
      lastTeamMeetingWeek: s.lastTeamMeetingWeek,
      ucl: s.ucl,
      uel: s.uel,
      domesticCup: s.domesticCup,
      staff: s.staff,
      facilities: s.facilities,
      trophies: s.trophies,
      seasonAwards: s.seasonAwards,
      fogOfWarEnabled: s.fogOfWarEnabled,
      scoutedPlayerIds: s.scoutedPlayerIds,
      scoutsUsedThisWeek: s.scoutsUsedThisWeek,
      managerReputation: s.managerReputation,
      managerName: s.managerName,
      ffpNetHistory: s.ffpNetHistory,
      pointsDeductions: s.pointsDeductions,
      ffpTransferBanActive: s.ffpTransferBanActive,
      seasonRevenueEur: s.seasonRevenueEur,
      seasonExpenseEur: s.seasonExpenseEur,
    };
    return JSON.stringify(payload);
  },

  exportSignedSaveJson: async () => {
    const raw = get().exportSaveJson();
    return createSignedSaveJson(JSON.parse(raw) as SavedCareerPayload);
  },

  importSaveJson: async (raw: string) => {
    const verified = await parseAndVerifySaveJson<SavedCareerPayload>(raw);
    if (!verified.ok || !verified.payload) {
      set({ saveStatus: verified.error ?? 'File Save không hợp lệ!' });
      window.setTimeout(() => set({ saveStatus: null }), 4500);
      return { ok: false, message: verified.error ?? 'File Save không hợp lệ!' };
    }
    const parsed = verified.payload as SavedCareerPayload & CompactPlayerDiffContainer;
    const { clubsById: baseClubs, basePlayersById: basePlayers, leagues } = get();
    const { clubsById: mergedClubs, playersById: mergedPlayers } = hydrateSavePayload(
      parsed,
      baseClubs,
      basePlayers
    );
    const worldFixtures =
      parsed.worldFixturesByLeague && Object.keys(parsed.worldFixturesByLeague).length > 0
        ? { ...parsed.worldFixturesByLeague, [parsed.activeLeagueId]: parsed.fixtures }
        : { ...generateAllWorldFixtures(leagues, mergedClubs), [parsed.activeLeagueId]: parsed.fixtures };
    const statusLabel = verified.integrityVerified
      ? 'Đã nạp Save (SHA-256 xác thực ✓)'
      : 'Đã nạp Save (đã làm sạch bảo mật)';
    set({
      ...parsed,
      clubsById: mergedClubs,
      playersById: mergedPlayers,
      worldFixturesByLeague: worldFixtures,
      skillTrainingPlans: parsed.skillTrainingPlans ?? [],
      incomingBids: parsed.incomingBids ?? [],
      uel: parsed.uel ?? null,
      seasonAwards: parsed.seasonAwards ?? [],
      fogOfWarEnabled: true,
      scoutedPlayerIds: parsed.scoutedPlayerIds ?? [],
      scoutsUsedThisWeek: parsed.scoutsUsedThisWeek ?? 0,
      managerReputation: parsed.managerReputation ?? 74,
      managerName: sanitizeText(parsed.managerName, 28, 'HLV Trưởng'),
      sackedReason: null,
      pressConferenceBonus: null,
      pointsDeductions: parsed.pointsDeductions ?? {},
      ffpTransferBanActive: parsed.ffpTransferBanActive ?? false,
      activeTab: 'overview',
      liveSession: null,
      liveUserSide: null,
      liveMatchContext: null,
      saveStatus: statusLabel,
    });
    window.setTimeout(() => set({ saveStatus: null }), 3500);
    void get().saveGame();
    return { ok: true, message: verified.warning ?? statusLabel };
  },

  setActiveTab: (tab) => set({ activeTab: tab }),

  returnToClubSelect: () => {
    void get().saveGame();
    set({
      userClubId: null,
      liveSession: null,
      liveUserSide: null,
      liveMatchContext: null,
    });
  },

  setFormation: (formationId) => {
    const { userClubId, playersById, tacticsByClub, tacticalFamiliarity } = get();
    if (!userClubId) return;
    const current = tacticsByClub[userClubId];
    const cPlayers = Object.values(playersById).filter((p) => p.clubId === userClubId);
    const next = autoPickTactics(cPlayers, formationId, current?.styleId ?? 'gegenpress');
    next.instructions = current ? structuredClone(current.instructions) : next.instructions;
    next.setPieces = current?.setPieces;
    // Changing formation drops positionRoleDuty familiarity slightly
    set({
      tacticsByClub: { ...tacticsByClub, [userClubId]: next },
      tacticalFamiliarity: {
        ...tacticalFamiliarity,
        positionRoleDuty: Math.max(35, tacticalFamiliarity.positionRoleDuty - 10),
        marking: Math.max(40, tacticalFamiliarity.marking - 6),
      },
    });
  },

  applyStylePreset: (styleId) => {
    const { userClubId, tacticsByClub, tacticalFamiliarity } = get();
    if (!userClubId || !tacticsByClub[userClubId]) return;
    const preset = TACTICAL_PRESETS[styleId];
    if (!preset) return;
    set({
      tacticsByClub: {
        ...tacticsByClub,
        [userClubId]: {
          ...tacticsByClub[userClubId],
          styleId,
          instructions: structuredClone(preset.instructions),
        },
      },
      tacticalFamiliarity: {
        ...tacticalFamiliarity,
        passingStyle: Math.max(35, tacticalFamiliarity.passingStyle - 8),
        closingDown: Math.max(35, tacticalFamiliarity.closingDown - 8),
        tempo: Math.max(35, tacticalFamiliarity.tempo - 8),
      },
    });
  },

  updateTactics: (tactics) => {
    const { userClubId, tacticsByClub } = get();
    if (!userClubId) return;
    set({ tacticsByClub: { ...tacticsByClub, [userClubId]: tactics } });
  },

  swapStarterPlayer: (slotId, newPlayerId) => {
    const { userClubId, tacticsByClub } = get();
    if (!userClubId || !tacticsByClub[userClubId]) return;
    const cur = structuredClone(tacticsByClub[userClubId]);
    const targetSlot = cur.startingXI.find((s) => s.slotId === slotId);
    if (!targetSlot || targetSlot.playerId === newPlayerId) return;

    const oldPlayerId = targetSlot.playerId;
    const otherSlot = cur.startingXI.find((s) => s.playerId === newPlayerId);
    if (otherSlot) {
      // Swap two starters cleanly
      otherSlot.playerId = oldPlayerId;
      targetSlot.playerId = newPlayerId;
    } else {
      // Bring bench/reserve player into XI, push old starter onto bench
      targetSlot.playerId = newPlayerId;
      cur.substitutes = [
        oldPlayerId,
        ...cur.substitutes.filter((id) => id !== newPlayerId && id !== oldPlayerId),
      ].slice(0, 7);
    }
    set({ tacticsByClub: { ...tacticsByClub, [userClubId]: cur } });
  },

  moveStarterSlotZone: (slotId, targetZone, mode = 'oop') => {
    const { userClubId, tacticsByClub } = get();
    if (!userClubId || !tacticsByClub[userClubId]) return;
    const cur = structuredClone(tacticsByClub[userClubId]);
    const slot = cur.startingXI.find((s) => s.slotId === slotId);
    if (!slot || slot.positionGroup === 'GK') return;
    if (targetZone.tier === 0) return; // GK box reserved

    // IN-POSSESSION (IP) MODE: move customIpZone independently without breaking base OOP formation!
    if (mode === 'ip') {
      slot.customIpZone = { lane: targetZone.lane, tier: targetZone.tier };
      set({ tacticsByClub: { ...tacticsByClub, [userClubId]: cur } });
      return;
    }

    // OUT-OF-POSSESSION (OOP) MODE:
    // If another outfield slot is already at targetZone, swap their playerIds!
    const occupant = cur.startingXI.find(
      (s) =>
        s.slotId !== slotId &&
        s.oopZone.lane === targetZone.lane &&
        s.oopZone.tier === targetZone.tier
    );
    if (occupant) {
      const tmp = slot.playerId;
      slot.playerId = occupant.playerId;
      occupant.playerId = tmp;
      set({ tacticsByClub: { ...tacticsByClub, [userClubId]: cur } });
      return;
    }

    // Move slot to new 5x5 cell and infer positionGroup, label & default valid role
    slot.oopZone = { lane: targetZone.lane, tier: targetZone.tier };
    delete slot.customIpZone;
    let newGroup: PositionGroup = slot.positionGroup;
    let newLabel = slot.label;
    if (targetZone.tier === 1) {
      newGroup = 'DEF';
      newLabel = ['LB', 'LCB', 'CB', 'RCB', 'RB'][targetZone.lane];
    } else if (targetZone.tier === 2) {
      if (targetZone.lane === 0) { newGroup = 'W'; newLabel = 'LM'; }
      else if (targetZone.lane === 4) { newGroup = 'W'; newLabel = 'RM'; }
      else if (targetZone.lane === 2) { newGroup = 'DM'; newLabel = 'DM'; }
      else { newGroup = 'CM'; newLabel = targetZone.lane === 1 ? 'LCM' : 'RCM'; }
    } else if (targetZone.tier === 3) {
      if (targetZone.lane === 0) { newGroup = 'W'; newLabel = 'AML'; }
      else if (targetZone.lane === 4) { newGroup = 'W'; newLabel = 'AMR'; }
      else { newGroup = 'AM'; newLabel = targetZone.lane === 2 ? 'AMC' : targetZone.lane === 1 ? 'LAM' : 'RAM'; }
    } else {
      newGroup = 'ST';
      newLabel = targetZone.lane <= 1 ? 'LST' : targetZone.lane >= 3 ? 'RST' : 'ST';
    }

    slot.positionGroup = newGroup;
    slot.label = newLabel;
    const validRole = Object.values(ROLES).find((r) => r.group === newGroup);
    if (validRole && ROLES[slot.roleId]?.group !== newGroup) {
      slot.roleId = validRole.id;
      slot.duty = validRole.allowedDuties[0];
    }
    cur.formationId = 'Custom';
    set({ tacticsByClub: { ...tacticsByClub, [userClubId]: cur } });
  },

  resetCustomIpZones: () => {
    const { userClubId, tacticsByClub } = get();
    if (!userClubId || !tacticsByClub[userClubId]) return;
    const cur = structuredClone(tacticsByClub[userClubId]);
    for (const s of cur.startingXI) delete s.customIpZone;
    set({ tacticsByClub: { ...tacticsByClub, [userClubId]: cur } });
  },

  updateSetPieces: (config) => {
    const { userClubId, tacticsByClub } = get();
    if (!userClubId || !tacticsByClub[userClubId]) return;
    set({
      tacticsByClub: {
        ...tacticsByClub,
        [userClubId]: { ...tacticsByClub[userClubId], setPieces: config },
      },
    });
  },

  setTrainingFocus: (focus) => set({ trainingFocus: focus }),

  assignIndividualTraitTraining: (playerId, targetTrait) => {
    const { individualTraining } = get();
    const filtered = individualTraining.filter((t) => t.playerId !== playerId);
    if (!targetTrait) {
      set({ individualTraining: filtered });
      return;
    }
    set({
      individualTraining: [
        ...filtered,
        { playerId, targetTrait, weeksCompleted: 0, weeksRequired: 4 },
      ],
    });
  },

  assignSkillTraining: (playerId, trackId) => {
    const { skillTrainingPlans } = get();
    const filtered = skillTrainingPlans.filter((p) => p.playerId !== playerId);
    if (!trackId) {
      set({ skillTrainingPlans: filtered });
      return;
    }
    const existing = skillTrainingPlans.find((p) => p.playerId === playerId);
    set({
      skillTrainingPlans: [
        ...filtered,
        {
          playerId,
          trackId,
          xp: existing && existing.trackId === trackId ? existing.xp : 0,
          levelsGained: existing?.levelsGained ?? 0,
          lastLeveledAttr: existing?.lastLeveledAttr,
        },
      ],
    });
    void get().saveGame();
  },

  loanOutPlayer: (playerId, targetClubId, wageSharePct) => {
    const {
      userClubId,
      currentWeek,
      seasonYear,
      clubsById,
      playersById,
      tacticsByClub,
      skillTrainingPlans,
      news,
    } = get();
    if (!userClubId) return;
    const nextPlayers = structuredClone(playersById);
    const player = nextPlayers[playerId];
    const parentClub = clubsById[userClubId];
    const destClub = clubsById[targetClubId];
    if (!player || !parentClub || !destClub || player.clubId !== userClubId) return;

    player.clubId = destClub.id;
    player.clubName = destClub.name;
    player.leagueId = destClub.leagueId;
    player.morale = Math.min(100, (player.morale ?? 75) + 8);
    player.loanInfo = {
      parentClubId: parentClub.id,
      parentClubName: parentClub.name,
      loanClubId: destClub.id,
      loanClubName: destClub.name,
      wageSharePct,
      startWeek: currentWeek,
      endSeasonYear: seasonYear,
      matchesPlayed: 0,
      goals: 0,
      assists: 0,
      avgRating: 6.7,
      caGainedOnLoan: 0,
    };

    // Ensure a skill plan exists so loanee accelerates development visibly
    const nextSkillPlans = [...skillTrainingPlans];
    if (!nextSkillPlans.some((sp) => sp.playerId === player.id)) {
      nextSkillPlans.push({
        playerId: player.id,
        trackId: getDefaultTrackForPlayer(player),
        xp: 0,
        levelsGained: 0,
      });
    }

    // Refresh user lineup if loaned player was in startingXI or bench
    const curTac = tacticsByClub[userClubId];
    let nextTactics = tacticsByClub;
    if (
      curTac &&
      (curTac.startingXI.some((s) => s.playerId === playerId) || curTac.substitutes.includes(playerId))
    ) {
      const remainingSquad = Object.values(nextPlayers).filter((p) => p.clubId === userClubId);
      const rebuilt = autoPickTactics(remainingSquad, curTac.formationId, curTac.styleId);
      rebuilt.instructions = structuredClone(curTac.instructions);
      rebuilt.setPieces = curTac.setPieces;
      nextTactics = { ...tacticsByClub, [userClubId]: rebuilt };
    }

    const newsItem: NewsItem = {
      id: `news_loan_out_${currentWeek}_${player.id}`,
      week: currentWeek,
      title: `Cho mượn tài năng trẻ: ${player.name} gia nhập ${destClub.name}`,
      body: `${player.name} (${player.age} tuổi, CA ${player.ca}/${player.pa}) chuyển sang ${destClub.name} theo dạng cho mượn đến hết mùa (đối tác trả ${wageSharePct}% lương) để tích lũy kinh nghiệm và tăng tốc phát triển kỹ năng.`,
      category: 'finance',
    };

    set({
      playersById: nextPlayers,
      tacticsByClub: nextTactics,
      skillTrainingPlans: nextSkillPlans,
      news: [newsItem, ...news].slice(0, 50),
    });
    void get().saveGame();
  },

  recallLoanedPlayer: (playerId) => {
    const { userClubId, currentWeek, clubsById, playersById, news } = get();
    if (!userClubId) return;
    const nextPlayers = structuredClone(playersById);
    const player = nextPlayers[playerId];
    const parentClub = clubsById[userClubId];
    if (!player || !parentClub || player.loanInfo?.parentClubId !== userClubId) return;

    const fromName = player.loanInfo.loanClubName;
    const gained = player.loanInfo.caGainedOnLoan;
    const apps = player.loanInfo.matchesPlayed;
    player.clubId = parentClub.id;
    player.clubName = parentClub.name;
    player.leagueId = parentClub.leagueId;
    player.loanInfo = null;

    const newsItem: NewsItem = {
      id: `news_recall_${currentWeek}_${player.id}`,
      week: currentWeek,
      title: `Gọi về sớm: ${player.name} trở lại ${parentClub.name}`,
      body: `${player.name} đã kết thúc sớm thời gian cho mượn tại ${fromName} (${apps} trận${gained > 0 ? `, tăng +${gained} CA` : ''}) và sẵn sàng ra sân cho đội một.`,
      category: 'tactics',
    };

    set({
      playersById: nextPlayers,
      news: [newsItem, ...news].slice(0, 50),
    });
    void get().saveGame();
  },

  loanInPlayer: (playerId) => {
    const {
      userClubId,
      currentWeek,
      seasonYear,
      ffpTransferBanActive,
      clubsById,
      playersById,
      news,
    } = get();
    if (!userClubId) return { ok: false, message: 'Chưa chọn CLB.' };
    if (ffpTransferBanActive && currentWeek <= 4) {
      return { ok: false, message: 'CLB đang chịu án cấm chuyển nhượng Hè do vi phạm FFP!' };
    }
    const nextClubs = structuredClone(clubsById);
    const nextPlayers = structuredClone(playersById);
    const buyer = nextClubs[userClubId];
    const player = nextPlayers[playerId];
    if (!buyer || !player || !player.clubId || player.clubId === userClubId) {
      return { ok: false, message: 'Cầu thủ không thuộc diện có thể mượn.' };
    }
    if (player.loanInfo) {
      return { ok: false, message: 'Cầu thủ này đang trong hợp đồng cho mượn.' };
    }
    if (player.ca > buyer.avgOvrTop11 + 5) {
      return { ok: false, message: `${player.clubName} từ chối cho mượn trụ cột quá đẳng cấp so với vị thế hiện tại.` };
    }

    const loanFee =
      player.marketValueEur < 3_000_000
        ? 0
        : Math.min(3_000_000, Math.round((player.marketValueEur * 0.06) / 100_000) * 100_000);
    if (buyer.transferBudgetEur < loanFee) {
      return {
        ok: false,
        message: `Không đủ ngân sách chuyển nhượng (cần phí mượn €${(loanFee / 1_000_000).toFixed(1)}M).`,
      };
    }

    const parentClub = nextClubs[player.clubId];
    if (!parentClub) return { ok: false, message: 'Không tìm thấy CLB chủ quản.' };

    buyer.transferBudgetEur -= loanFee;
    buyer.balanceEur -= loanFee;
    parentClub.balanceEur += loanFee;

    player.loanInfo = {
      parentClubId: parentClub.id,
      parentClubName: parentClub.name,
      loanClubId: buyer.id,
      loanClubName: buyer.name,
      wageSharePct: 75,
      startWeek: currentWeek,
      endSeasonYear: seasonYear,
      matchesPlayed: 0,
      goals: 0,
      assists: 0,
      avgRating: 6.7,
      caGainedOnLoan: 0,
    };
    player.clubId = buyer.id;
    player.clubName = buyer.name;
    player.leagueId = buyer.leagueId;
    player.morale = 86;

    const newsItem: NewsItem = {
      id: `news_loan_in_${currentWeek}_${player.id}`,
      week: currentWeek,
      title: `Mượn cầu thủ thành công: ${player.name} gia nhập ${buyer.name}!`,
      body: `${buyer.name} mượn ${player.name} (${player.position}, CA ${player.ca}) từ ${parentClub.name} đến hết mùa với phí €${(loanFee / 1_000_000).toFixed(1)}M (gánh 75% lương).`,
      category: 'finance',
    };

    set({
      clubsById: nextClubs,
      playersById: nextPlayers,
      news: [newsItem, ...news].slice(0, 50),
    });
    void get().saveGame();
    return { ok: true, message: `Đã mượn thành công ${player.name} đến hết mùa!` };
  },

  renewPlayerContract: (playerId, newWeeklyWageEur, years) => {
    const { userClubId, currentWeek, seasonYear, playersById, news } = get();
    if (!userClubId) return { ok: false, message: 'Chưa chọn CLB.' };
    const nextPlayers = structuredClone(playersById);
    const player = nextPlayers[playerId];
    if (!player || player.clubId !== userClubId) {
      return { ok: false, message: 'Cầu thủ không thuộc đội hình của bạn.' };
    }
    if (player.loanInfo) {
      return { ok: false, message: 'Không thể gia hạn với cầu thủ đang đi mượn từ CLB khác.' };
    }
    const loyalty = player.hiddenAttributes?.loyalty ?? 12;
    const loyaltyDisc = loyalty >= 15 ? 0.92 : loyalty <= 8 ? 1.12 : 1.0;
    const minWage = Math.round((Math.max(player.weeklyWageEur * 1.04, 8_000) * loyaltyDisc) / 500) * 500;
    if (newWeeklyWageEur < minWage) {
      return {
        ok: false,
        message: `${player.name} từ chối gia hạn — người đại diện yêu cầu tối thiểu €${Math.round(minWage / 1000)}K/tuần.`,
      };
    }

    const newUntil = Math.max(seasonYear + years, player.contractUntilYear + 1);
    player.weeklyWageEur = newWeeklyWageEur;
    player.contractUntilYear = newUntil;
    player.releaseClauseEur = Math.max(player.releaseClauseEur, Math.round(player.marketValueEur * 1.65));
    player.morale = Math.min(100, (player.morale ?? 78) + 10);

    const newsItem: NewsItem = {
      id: `news_renew_${currentWeek}_${player.id}`,
      week: currentWeek,
      title: `Gia hạn hợp đồng: ${player.name} gắn bó đến năm ${newUntil}`,
      body: `${player.name} đã ký hợp đồng mới với mức lương €${Math.round(newWeeklyWageEur / 1000)}K/tuần, tinh thần tăng lên ${player.morale}%.`,
      category: 'finance',
    };

    set({
      playersById: nextPlayers,
      news: [newsItem, ...news].slice(0, 50),
    });
    void get().saveGame();
    return { ok: true, message: `Gia hạn thành công với ${player.name} đến năm ${newUntil}!` };
  },

  respondToIncomingBid: (bidId, action) => {
    const {
      userClubId,
      currentWeek,
      seasonYear,
      incomingBids,
      clubsById,
      playersById,
      tacticsByClub,
      transferHistory,
      news,
    } = get();
    if (!userClubId) return { ok: false, message: 'Chưa chọn CLB.' };
    const bid = incomingBids.find((b) => b.id === bidId && b.status === 'pending');
    if (!bid) return { ok: false, message: 'Lời hỏi mua không còn hiệu lực.' };

    if (action === 'reject') {
      set({
        incomingBids: incomingBids.map((b) => (b.id === bidId ? { ...b, status: 'rejected' } : b)),
      });
      void get().saveGame();
      return { ok: true, message: `Đã từ chối đề nghị của ${bid.buyerClubName} dành cho ${bid.playerName}.` };
    }

    if (action === 'counter') {
      if (bid.countered) {
        return { ok: false, message: 'Bạn đã mặc cả đề nghị này rồi — hãy Chấp nhận hoặc Từ chối.' };
      }
      const higherFee = Math.round((bid.offerFeeEur * 1.15) / 100_000) * 100_000;
      const buyerClub = clubsById[bid.buyerClubId];
      const acceptedCounter = buyerClub && buyerClub.transferBudgetEur >= higherFee && Math.random() < 0.6;
      if (acceptedCounter) {
        set({
          incomingBids: incomingBids.map((b) =>
            b.id === bidId ? { ...b, offerFeeEur: higherFee, countered: true } : b
          ),
        });
        void get().saveGame();
        return {
          ok: true,
          message: `${bid.buyerClubName} ĐỒNG Ý nâng giá lên €${(higherFee / 1_000_000).toFixed(1)}M! Bấm Chấp nhận để chốt bán.`,
        };
      }
      set({
        incomingBids: incomingBids.map((b) => (b.id === bidId ? { ...b, status: 'rejected' } : b)),
      });
      void get().saveGame();
      return {
        ok: false,
        message: `${bid.buyerClubName} cho rằng mức €${(higherFee / 1_000_000).toFixed(1)}M quá cao và đã rút lui!`,
      };
    }

    const nextClubs = structuredClone(clubsById);
    const nextPlayers = structuredClone(playersById);
    const seller = nextClubs[userClubId];
    const buyer = nextClubs[bid.buyerClubId];
    const player = nextPlayers[bid.playerId];
    if (!seller || !buyer || !player || player.clubId !== userClubId) {
      set({
        incomingBids: incomingBids.map((b) => (b.id === bidId ? { ...b, status: 'rejected' } : b)),
      });
      return { ok: false, message: 'Cầu thủ không còn thuộc đội hình.' };
    }

    const fee = bid.offerFeeEur;
    seller.balanceEur += fee;
    seller.transferBudgetEur += Math.round(fee * 0.85);
    buyer.balanceEur -= fee;
    buyer.transferBudgetEur = Math.max(0, buyer.transferBudgetEur - fee);

    player.clubId = buyer.id;
    player.clubName = buyer.name;
    player.leagueId = buyer.leagueId;
    player.contractUntilYear = seasonYear + 4;

    const cPlayers = Object.values(nextPlayers).filter((p) => p.clubId === userClubId);
    const curTac = tacticsByClub[userClubId];
    const refreshedTac = autoPickTactics(
      cPlayers,
      curTac?.formationId ?? '4-3-3 DM Wide',
      curTac?.styleId ?? 'gegenpress'
    );
    if (curTac) {
      refreshedTac.instructions = structuredClone(curTac.instructions);
      refreshedTac.setPieces = curTac.setPieces;
    }

    const rec: TransferRecord = {
      id: `tr_bid_${seasonYear}_w${currentWeek}_${player.id}`,
      week: currentWeek,
      seasonYear,
      playerId: player.id,
      playerName: player.name,
      fromClubId: seller.id,
      fromClubName: seller.name,
      toClubId: buyer.id,
      toClubName: buyer.name,
      feeEur: fee,
      weeklyWageEur: player.weeklyWageEur,
    };

    const newsItem: NewsItem = {
      id: `news_sold_${rec.id}`,
      week: currentWeek,
      title: `Chốt bán ngôi sao: ${player.name} → ${buyer.name} (€${(fee / 1_000_000).toFixed(1)}M)`,
      body: `${seller.name} chấp nhận lời hỏi mua từ ${buyer.name}, thu về €${(fee / 1_000_000).toFixed(1)}M (85% bổ sung thẳng vào ngân sách chuyển nhượng).`,
      category: 'finance',
    };

    set({
      clubsById: nextClubs,
      playersById: nextPlayers,
      tacticsByClub: { ...tacticsByClub, [userClubId]: refreshedTac },
      incomingBids: incomingBids.map((b) =>
        b.id === bidId
          ? { ...b, status: 'accepted' }
          : b.playerId === player.id && b.status === 'pending'
          ? { ...b, status: 'rejected' }
          : b
      ),
      transferHistory: [rec, ...transferHistory].slice(0, 80),
      news: [newsItem, ...news].slice(0, 50),
    });
    void get().saveGame();
    return { ok: true, message: `Đã bán ${player.name} sang ${buyer.name} với giá €${(fee / 1_000_000).toFixed(1)}M!` };
  },

  holdTeamMeeting: (tone) => {
    const { userClubId, playersById, currentWeek, lastTeamMeetingWeek, managerSupport } = get();
    if (!userClubId) return 'Không tìm thấy CLB.';
    if (currentWeek - lastTeamMeetingWeek < 4) {
      return `Đội vừa họp gần đây. Hãy chờ thêm ${4 - (currentWeek - lastTeamMeetingWeek)} tuần nữa.`;
    }
    const nextPlayers = structuredClone(playersById);
    const squad = Object.values(nextPlayers).filter((p) => p.clubId === userClubId);
    // Dressing room leaders amplify morale ripple!
    const leaders = squad.filter((p) => p.hierarchyTier === 'team_leader');
    const avgLeaderTemp =
      leaders.length > 0
        ? leaders.reduce((s, p) => s + (p.hiddenAttributes?.dressingRoomTemperament ?? 13), 0) /
          leaders.length
        : 13;
    const leaderBonus = avgLeaderTemp >= 14 ? 4 : avgLeaderTemp <= 9 ? -4 : 0;
    const baseDelta = tone === 'praise' ? 7 : tone === 'encourage' ? 6 : 5;
    const delta = baseDelta + leaderBonus;

    for (const p of squad) {
      p.morale = Math.max(30, Math.min(100, (p.morale ?? 75) + delta));
    }
    set({
      playersById: nextPlayers,
      lastTeamMeetingWeek: currentWeek,
      managerSupport: Math.max(20, Math.min(100, managerSupport + (delta > 0 ? 4 : -3))),
    });
    return delta >= 6
      ? `Nhóm Team Leaders hưởng ứng nhiệt liệt! Tinh thần toàn đội tăng +${delta}%.`
      : `Buổi họp kết thúc ổn thỏa, tinh thần toàn đội thay đổi ${delta >= 0 ? '+' : ''}${delta}%.`;
  },

  applyTeamTalk: (phase, tone) => {
    const { liveSession, liveUserSide } = get();
    if (!liveSession || !liveUserSide) return;
    const cloned = structuredClone(liveSession);
    const dir = liveUserSide === 'home' ? 1 : -1;
    const team = cloned[liveUserSide];
    const labels = {
      inspire: 'Tin tưởng tuyệt đối vào chiến thắng',
      demand: 'Đòi hỏi sự tập trung và quyết liệt tối đa',
      calm: 'Giữ cái đầu lạnh, không chịu áp lực',
      focus: 'Tuyệt đối không được chủ quan!',
    };

    if (tone === 'inspire' || tone === 'demand') {
      cloned.momentum = Math.max(-100, Math.min(100, cloned.momentum + dir * 10));
    } else if (tone === 'focus') {
      for (const pid of Object.keys(team.mentalFatigue)) {
        team.mentalFatigue[pid] = Math.max(0, team.mentalFatigue[pid] - 12);
      }
      cloned.momentum = Math.max(-100, Math.min(100, cloned.momentum + dir * 6));
    } else if (tone === 'calm') {
      team.retaliationWindow = {};
      cloned.momentum = Math.max(-100, Math.min(100, cloned.momentum + dir * 5));
    }

    cloned.events.push({
      minute: phase === 'prematch' ? 0 : 45,
      teamId: team.club.id,
      type: 'shout',
      text: `${phase === 'prematch' ? '[Họp trước trận]' : '[Nghỉ giữa hiệp 45\']'} HLV ${team.club.name}: "${labels[tone]}"`,
      ballX: 50,
      ballY: 96,
    });
    set({ liveSession: cloned });
  },

  upgradeStaffRole: (role) => {
    const { userClubId, clubsById, staff, seasonExpenseEur } = get();
    if (!userClubId) return 'Chưa chọn CLB.';
    const club = clubsById[userClubId];
    const slot = staff.find((s) => s.role === role);
    if (!club || !slot) return 'Không tìm thấy vị trí.';
    if (slot.stars >= 5) return 'Vị trí này đã đạt đẳng cấp tối đa 5 sao!';
    const cost = slot.stars * 2_500_000;
    if (club.balanceEur < cost) return `Không đủ quỹ CLB (cần €${(cost / 1_000_000).toFixed(1)}M).`;

    const nextClubs = structuredClone(clubsById);
    nextClubs[userClubId].balanceEur -= cost;
    const eliteNames: Record<StaffSlot['role'], string[]> = {
      assistant: ['Pepijn Lijnders', 'Juanma Lillo', 'Davide Ancelotti'],
      fitness: ['Antonio Pintus', 'Andreas Kornmayer', 'Lorenzo Buenaventura'],
      set_piece: ['Nicolas Jover', 'Austin MacPhee', 'Bernardo Cueva'],
      scout: ['Juni Calafat', 'Luis Campos', 'Monchi'],
      physio: ['Dr. Hans-Wilhelm Müller', 'Dr. Gary O\'Driscoll', 'Dr. Ricard Pruna'],
    };
    const nextStars = slot.stars + 1;
    const nextStaff = staff.map((s) =>
      s.role === role
        ? {
            ...s,
            stars: nextStars,
            name: eliteNames[role][Math.min(2, nextStars - 3)] ?? s.name,
            weeklyWageEur: Math.round(s.weeklyWageEur * 1.45),
          }
        : s
    );
    set({
      clubsById: nextClubs,
      staff: nextStaff,
      seasonExpenseEur: seasonExpenseEur + cost,
    });
    void get().saveGame();
    return `Đã chiêu mộ ${nextStaff.find((s) => s.role === role)?.name} (${nextStars}★) với phí €${(cost / 1_000_000).toFixed(1)}M!`;
  },

  upgradeFacility: (kind) => {
    const { userClubId, clubsById, facilities, seasonExpenseEur } = get();
    if (!userClubId) return 'Chưa chọn CLB.';
    const club = clubsById[userClubId];
    const curLevel = facilities[kind];
    if (!club || curLevel >= 5) return 'Cơ sở vật chất đã đạt cấp tối đa (Cấp 5)!';
    const cost = curLevel * 12_000_000;
    if (club.balanceEur < cost) return `Không đủ quỹ CLB (cần €${(cost / 1_000_000).toFixed(1)}M).`;

    const nextClubs = structuredClone(clubsById);
    nextClubs[userClubId].balanceEur -= cost;
    if (kind === 'stadiumLevel') {
      nextClubs[userClubId].stadiumSeats += 8000;
    }
    const nextFac = { ...facilities, [kind]: curLevel + 1 };
    set({
      clubsById: nextClubs,
      facilities: nextFac,
      seasonExpenseEur: seasonExpenseEur + cost,
    });
    void get().saveGame();
    return kind === 'stadiumLevel'
      ? `Đã mở rộng sân vận động lên Cấp ${curLevel + 1} (+8.000 chỗ ngồi)!`
      : `Đã nâng cấp thành công lên Cấp ${curLevel + 1}!`;
  },

  scoutPlayer: (playerId) => {
    const { staff, scoutedPlayerIds, scoutsUsedThisWeek, playersById } = get();
    const p = playersById[playerId];
    if (!p) return { ok: false, message: 'Không tìm thấy cầu thủ.' };
    if (scoutedPlayerIds.includes(playerId)) {
      return { ok: true, message: `Đã có báo cáo trinh sát đầy đủ về ${p.name}.` };
    }
    const scoutStars = staff.find((s) => s.role === 'scout')?.stars ?? 3;
    const weeklyQuota = scoutStars * 2 + 1; // 3★=7, 4★=9, 5★=11 scouts/week
    if (scoutsUsedThisWeek >= weeklyQuota) {
      return {
        ok: false,
        message: `Đã hết ${weeklyQuota} lượt tuyển trạch tuần này (Nâng cấp Chief Scout để tăng số lượt soi/tuần!).`,
      };
    }
    set({
      scoutedPlayerIds: [...scoutedPlayerIds, playerId],
      scoutsUsedThisWeek: scoutsUsedThisWeek + 1,
    });
    void get().saveGame();
    return {
      ok: true,
      message: `Trưởng Tuyển trạch hoàn tất báo cáo: ${p.name} — CA ${p.ca} / PA ${p.pa} (Đã mở khóa toàn bộ chỉ số ẩn!).`,
    };
  },

  switchUserClub: (newClubId) => {
    const {
      leagues,
      clubsById,
      playersById,
      managersById,
      seasonYear,
      trophies,
      seasonAwards,
      managerReputation,
      scoutedPlayerIds,
      fogOfWarEnabled,
      news,
    } = get();
    const newClub = clubsById[newClubId];
    if (!newClub) return;

    const worldFixturesByLeague = generateAllWorldFixtures(leagues, clubsById);
    const leagueClubs = Object.values(clubsById).filter((c) => c.leagueId === newClub.leagueId);
    const fixtures =
      worldFixturesByLeague[newClub.leagueId] ??
      generateLeagueFixtures(
        newClub.leagueId,
        leagueClubs.map((c) => c.id)
      );
    worldFixturesByLeague[newClub.leagueId] = fixtures;
    const maxWeeks = Math.max(...fixtures.map((f) => f.week));

    const tacticsByClub: Record<string, Tactics> = {};
    for (const c of leagueClubs) {
      const cPlayers = Object.values(playersById).filter((p) => p.clubId === c.id);
      const mgr = c.coachId ? managersById[c.coachId] : undefined;
      const prefForm = mgr?.tacticalProfile.preferredFormation ?? '4-3-3 DM Wide';
      const validForm = FORMATIONS.some((f) => f.id === prefForm) ? prefForm : '4-3-3 DM Wide';
      const prefStyle = mgr?.tacticalProfile.preferredStyle ?? 'gegenpress';
      tacticsByClub[c.id] = autoPickTactics(cPlayers, validForm, prefStyle);
    }

    const { ucl, uel, domesticCup } = generateSeasonCups(
      seasonYear,
      newClub.leagueId,
      newClub.leagueName,
      newClubId,
      clubsById
    );

    const welcome: NewsItem = {
      id: `news_job_${seasonYear}_${newClubId}`,
      week: 1,
      title: `Bến đỗ mới: Bạn chính thức nhậm chức HLV trưởng ${newClub.name}!`,
      body: `Ban lãnh đạo ${newClub.name} (${newClub.leagueName}) chào đón bạn tiếp quản đội bóng với uy tín cá nhân ${managerReputation}/99. Toàn bộ danh hiệu sự nghiệp và báo cáo trinh sát cũ của bạn vẫn được giữ nguyên!`,
      category: 'season',
    };

    set({
      userClubId: newClubId,
      activeLeagueId: newClub.leagueId,
      currentWeek: 1,
      maxWeeks,
      fixtures,
      worldFixturesByLeague,
      tacticsByClub,
      ucl,
      uel,
      domesticCup,
      incomingBids: [],
      pointsDeductions: {},
      ffpTransferBanActive: false,
      sackedReason: null,
      pressConferenceBonus: null,
      managerSupport: 78,
      scoutsUsedThisWeek: 0,
      trophies,
      seasonAwards,
      managerReputation,
      scoutedPlayerIds,
      fogOfWarEnabled,
      facilities: {
        stadiumLevel: newClub.stadiumSeats >= 55000 ? 4 : newClub.stadiumSeats >= 35000 ? 3 : 2,
        trainingLevel: newClub.reputation >= 85 ? 4 : newClub.reputation >= 72 ? 3 : 2,
        youthLevel: newClub.reputation >= 85 ? 4 : 2,
      },
      seasonRevenueEur: Math.round(newClub.reputation * 280_000),
      seasonExpenseEur: 0,
      liveSession: null,
      liveUserSide: null,
      liveMatchContext: null,
      activeTab: 'overview',
      news: [welcome, ...news].slice(0, 50),
    });
    void get().saveGame();
  },

  toggleSubPlayer: (playerId) => {
    const { userClubId, tacticsByClub } = get();
    if (!userClubId || !tacticsByClub[userClubId]) return;
    const cur = structuredClone(tacticsByClub[userClubId]);
    if (cur.startingXI.some((s) => s.playerId === playerId)) return;
    if (cur.substitutes.includes(playerId)) {
      cur.substitutes = cur.substitutes.filter((id) => id !== playerId);
    } else if (cur.substitutes.length < 7) {
      cur.substitutes.push(playerId);
    }
    set({ tacticsByClub: { ...tacticsByClub, [userClubId]: cur } });
  },

  autoPickUserLineup: () => {
    const { userClubId, playersById, tacticsByClub } = get();
    if (!userClubId) return;
    const cur = tacticsByClub[userClubId];
    const cPlayers = Object.values(playersById).filter((p) => p.clubId === userClubId);
    const next = autoPickTactics(
      cPlayers,
      cur?.formationId ?? '4-3-3 DM Wide',
      cur?.styleId ?? 'gegenpress'
    );
    if (cur) next.instructions = structuredClone(cur.instructions);
    set({ tacticsByClub: { ...tacticsByClub, [userClubId]: next } });
  },

  editPlayerInDb: (playerId, patch) => {
    const { playersById, clubsById, tacticsByClub, userClubId } = get();
    const existing = playersById[playerId];
    if (!existing) return;
    const nextPlayers = { ...playersById };
    const updated: Player = { ...existing, ...patch };

    // Sync clubName & leagueId if clubId changed
    const clubChanged = patch.clubId && patch.clubId !== existing.clubId;
    if (clubChanged && patch.clubId && clubsById[patch.clubId]) {
      const dest = clubsById[patch.clubId];
      updated.clubName = dest.name;
      updated.leagueId = dest.leagueId;
    }
    nextPlayers[playerId] = updated;

    // Refresh user's lineup if a user starter was moved out
    let nextTactics = tacticsByClub;
    if (clubChanged && userClubId && existing.clubId === userClubId) {
      const curTac = tacticsByClub[userClubId];
      const uPlayers = Object.values(nextPlayers).filter((p) => p.clubId === userClubId);
      const rebuilt = autoPickTactics(
        uPlayers,
        curTac?.formationId ?? '4-3-3 DM Wide',
        curTac?.styleId ?? 'gegenpress'
      );
      if (curTac) rebuilt.instructions = structuredClone(curTac.instructions);
      nextTactics = { ...tacticsByClub, [userClubId]: rebuilt };
    }

    set({ playersById: nextPlayers, tacticsByClub: nextTactics });
    void get().saveGame();
  },

  createCustomPlayer: (clubId, info) => {
    const { clubsById, playersById, seasonYear } = get();
    const club = clubsById[clubId];
    if (!club) return;
    const pid = `custom_${Date.now()}`;
    const ca = sanitizeNumber(info.ca, 45, 99, 72);
    const pa = sanitizeNumber(info.pa, ca, 99, ca);
    const safeAge = sanitizeNumber(info.age, 15, 45, 19);
    const safeName = sanitizeText(info.name, 40, 'Cầu thủ mới');
    const newPlayer: Player = {
      id: pid,
      name: safeName,
      age: safeAge,
      nation: club.country,
      clubId: club.id,
      clubName: club.name,
      leagueId: club.leagueId,
      position: info.position,
      positionGroup: info.positionGroup,
      secondaryPositions: [],
      preferredFoot: 'right',
      weakFoot: 3,
      skillMoves: 3,
      heightCm: 180,
      weightKg: 75,
      ca,
      pa,
      attributes: {
        technical: {
          finishing: ca, shotPower: ca, longShots: ca - 2, volleys: ca - 3,
          penalties: ca - 3, crossing: ca, freeKick: ca - 4, shortPassing: ca + 1,
          longPassing: ca, curve: ca - 2, dribbling: ca + 1, firstTouch: ca + 1,
          heading: ca - 2, standingTackle: ca, slidingTackle: ca - 2,
        },
        mental: {
          offTheBall: ca, vision: ca, reactions: ca, composure: ca,
          interceptions: ca - 2, positioning: ca, aggression: ca - 2,
          workRate: ca, teamwork: ca, concentration: ca, leadership: 65,
        },
        physical: {
          acceleration: ca + 2, pace: ca + 2, agility: ca + 1, balance: ca,
          jumpingReach: ca, stamina: ca + 2, strength: ca,
        },
        goalkeeping: {
          diving: info.positionGroup === 'GK' ? ca : 12,
          handling: info.positionGroup === 'GK' ? ca : 12,
          kicking: info.positionGroup === 'GK' ? ca : 12,
          positioning: info.positionGroup === 'GK' ? ca : 12,
          reflexes: info.positionGroup === 'GK' ? ca : 12,
        },
      },
      traits: ['first_touch'],
      setPieceRoles: {
        isCaptain: false, penaltyTaker: false, cornerLeft: false,
        cornerRight: false, fkShort: false, fkLong: false,
      },
      marketValueEur: Math.round(500000 * Math.pow(1.14, Math.max(0, ca - 55))),
      weeklyWageEur: Math.round(2500 * Math.pow(1.12, Math.max(0, ca - 55))),
      releaseClauseEur: Math.round(1000000 * Math.pow(1.14, Math.max(0, ca - 55))),
      contractUntilYear: seasonYear + 4,
      agentName: 'Custom Agent',
      internationalCaps: 0,
      hierarchyTier: 'other',
      hiddenAttributes: {
        matchAttitude: 14, trainingAttitude: 14, dressingRoomTemperament: 14,
        tacticalObedience: 14, injuryProneness: 8, loyalty: 14,
      },
      injuryHistory: [],
      playstyle: { bestRole: info.positionGroup, name: `Cầu thủ tự tạo (${info.position})`, tags: ['Đa năng', 'Tự chỉnh sửa'] },
      careerStats: [],
      stamina: 100,
      morale: 85,
    };
    set({ playersById: { ...playersById, [pid]: newPlayer } });
    void get().saveGame();
  },

  playCurrentWeek: () => {
    const {
      userClubId,
      currentWeek,
      fixtures,
      ucl,
      uel,
      domesticCup,
      clubsById,
      playersById,
      tacticsByClub,
      leagues,
      activeLeagueId,
    } = get();
    if (!userClubId) return;

    let matchId = '';
    let homeClubId = '';
    let awayClubId = '';
    let matchContext: {
      type: 'league' | 'ucl' | 'uel' | 'domestic_cup';
      matchId: string;
      title: string;
      isKnockout: boolean;
      derbyInfo?: DerbyInfo | null;
    } | null = null;

    const userLeagueFixture = fixtures.find(
      (f) =>
        f.week === currentWeek &&
        !f.played &&
        (f.homeClubId === userClubId || f.awayClubId === userClubId)
    );

    if (userLeagueFixture) {
      matchId = userLeagueFixture.id;
      homeClubId = userLeagueFixture.homeClubId;
      awayClubId = userLeagueFixture.awayClubId;
      const lgName = leagues.find((l) => l.id === activeLeagueId)?.name ?? 'Giải VĐQG';
      matchContext = {
        type: 'league',
        matchId,
        title: `${lgName} — Vòng ${currentWeek}`,
        isKnockout: false,
      };
    } else {
      const userUclMatch = ucl?.matches.find(
        (m) =>
          m.week === currentWeek &&
          !m.played &&
          (m.homeClubId === userClubId || m.awayClubId === userClubId)
      );
      if (userUclMatch) {
        matchId = userUclMatch.id;
        homeClubId = userUclMatch.homeClubId;
        awayClubId = userUclMatch.awayClubId;
        matchContext = {
          type: 'ucl',
          matchId,
          title:
            userUclMatch.phase === 'league'
              ? `UEFA Champions League — Vòng phân hạng (Lượt ${userUclMatch.matchday ?? 1}/8)`
              : `UEFA Champions League — ${userUclMatch.roundName}`,
          isKnockout: userUclMatch.phase !== 'league',
        };
      } else {
        const userUelMatch = uel?.matches.find(
          (m) =>
            m.week === currentWeek &&
            !m.played &&
            (m.homeClubId === userClubId || m.awayClubId === userClubId)
        );
        if (userUelMatch) {
          matchId = userUelMatch.id;
          homeClubId = userUelMatch.homeClubId;
          awayClubId = userUelMatch.awayClubId;
          matchContext = {
            type: 'uel',
            matchId,
            title:
              userUelMatch.phase === 'league'
                ? `UEFA Europa League (C2) — Vòng phân hạng (Lượt ${userUelMatch.matchday ?? 1}/8)`
                : `UEFA Europa League (C2) — ${userUelMatch.roundName}`,
            isKnockout: userUelMatch.phase !== 'league',
          };
        } else {
          const userDomMatch = domesticCup?.matches.find(
            (m) =>
              m.week === currentWeek &&
              !m.played &&
              (m.homeClubId === userClubId || m.awayClubId === userClubId)
          );
          if (userDomMatch && domesticCup) {
            matchId = userDomMatch.id;
            homeClubId = userDomMatch.homeClubId;
            awayClubId = userDomMatch.awayClubId;
            matchContext = {
              type: 'domestic_cup',
              matchId,
              title: `${domesticCup.name} — ${userDomMatch.roundName}`,
              isKnockout: true,
            };
          }
        }
      }
    }

    if (!matchContext || !homeClubId || !awayClubId) return;

    // Ensure suspended or injured starters in user's XI are swapped cleanly
    const nextTactics = { ...tacticsByClub };
    const ut = structuredClone(nextTactics[userClubId]);
    const userPlayers = Object.values(playersById).filter((p) => p.clubId === userClubId);
    for (const slot of ut.startingXI) {
      const p = playersById[slot.playerId];
      if (p && ((p.suspendedMatches ?? 0) > 0 || (p.injuredWeeks ?? 0) > 0)) {
        const rep = userPlayers.find(
          (cand) =>
            (cand.suspendedMatches ?? 0) === 0 &&
            (cand.injuredWeeks ?? 0) === 0 &&
            !ut.startingXI.some((x) => x.playerId === cand.id)
        );
        if (rep) slot.playerId = rep.id;
      }
    }
    nextTactics[userClubId] = ut;

    const oppClubId = homeClubId === userClubId ? awayClubId : homeClubId;
    const oppPlayers = Object.values(playersById).filter((p) => p.clubId === oppClubId);
    const curOpp = nextTactics[oppClubId];
    nextTactics[oppClubId] = autoPickTactics(
      oppPlayers,
      curOpp?.formationId ?? '4-3-3 DM Wide',
      curOpp?.styleId ?? 'gegenpress'
    );

    const { tacticalFamiliarity, managerSupport, pointsDeductions, pressConferenceBonus, oppositionInstructions } = get();
    const avgFam =
      (tacticalFamiliarity.positionRoleDuty +
        tacticalFamiliarity.mentality +
        tacticalFamiliarity.passingStyle +
        tacticalFamiliarity.creativeFreedom +
        tacticalFamiliarity.closingDown +
        tacticalFamiliarity.marking +
        tacticalFamiliarity.width +
        tacticalFamiliarity.tempo) /
      8;

    const lgClubsForDerby = Object.values(clubsById).filter((c) => c.leagueId === activeLeagueId);
    const curStandings = computeStandings(lgClubsForDerby, fixtures, pointsDeductions);
    const derbyInfo = getDerbyInfo(
      clubsById[homeClubId],
      clubsById[awayClubId],
      matchContext.type === 'league' ? curStandings : undefined,
      currentWeek
    );
    matchContext.derbyInfo = derbyInfo;

    const pressValid = pressConferenceBonus && pressConferenceBonus.week === currentWeek ? pressConferenceBonus : null;
    const oppInstrCount =
      (oppositionInstructions.tightMarkStar ? 1 : 0) +
      (oppositionInstructions.triggerPressMidfield ? 1 : 0) +
      (oppositionInstructions.showOntoWeakerFoot ? 1 : 0);
    const oppInstrUserBoost =
      (oppositionInstructions.triggerPressMidfield ? 0.45 : 0) +
      (oppositionInstructions.showOntoWeakerFoot ? 0.35 : 0);
    const oppInstrDebuff = oppositionInstructions.tightMarkStar ? -0.65 : 0;
    const oppInstrFoulMod = oppInstrCount >= 2 ? 1.12 : oppInstrCount === 1 ? 1.05 : 1.0;

    const userBonus = Number(
      (
        (avgFam - 55) * 0.06 +
        (managerSupport - 65) * 0.04 +
        (pressValid?.userBonusDelta ?? 0) +
        oppInstrUserBoost
      ).toFixed(2)
    );
    const oppBonus = Number(((pressValid?.oppBonusDelta ?? 0) + oppInstrDebuff).toFixed(2));
    const userIsHome = homeClubId === userClubId;

    const session = createLiveMatchSession(
      matchId,
      clubsById[homeClubId],
      clubsById[awayClubId],
      nextTactics[homeClubId],
      nextTactics[awayClubId],
      playersById,
      userIsHome ? userBonus : oppBonus,
      userIsHome ? oppBonus : userBonus,
      {
        derbyInfo,
        foulBoost: Number(((pressValid?.foulBoost ?? 1.0) * oppInstrFoulMod).toFixed(2)),
      }
    );

    set({
      tacticsByClub: nextTactics,
      liveSession: session,
      liveUserSide: userIsHome ? 'home' : 'away',
      liveMatchContext: matchContext,
      activeTab: 'matchday',
    });
  },

  tickLiveMatch: () => {
    const { liveSession, liveUserSide, playersById } = get();
    if (!liveSession || liveSession.finished) return;
    const cloned = structuredClone(liveSession);
    stepMatchMinute(cloned, playersById, liveUserSide);
    set({ liveSession: cloned });
  },

  tweakLiveTactics: (patch) => {
    const { liveSession, liveUserSide } = get();
    if (!liveSession || !liveUserSide || liveSession.finished) return;
    const cloned = structuredClone(liveSession);
    applyLiveTacticChange(cloned, liveUserSide, patch);
    set({ liveSession: cloned });
  },

  sendLiveShout: (shout) => {
    const { liveSession, liveUserSide } = get();
    if (!liveSession || !liveUserSide || liveSession.finished) return false;
    const cloned = structuredClone(liveSession);
    const ok = applyLiveShout(cloned, liveUserSide, shout);
    if (ok) set({ liveSession: cloned });
    return ok;
  },

  makeLiveSub: (outSlotId, inPlayerId) => {
    const { liveSession, liveUserSide, playersById } = get();
    if (!liveSession || !liveUserSide || liveSession.finished) return false;
    const cloned = structuredClone(liveSession);
    const ok = makeLiveSubstitution(cloned, liveUserSide, outSlotId, inPlayerId, playersById);
    if (ok) set({ liveSession: cloned });
    return ok;
  },

  simulateToFullTime: () => {
    const { liveSession, liveUserSide, playersById } = get();
    if (!liveSession || liveSession.finished) return;
    const cloned = structuredClone(liveSession);
    while (!cloned.finished) {
      stepMatchMinute(cloned, playersById, liveUserSide);
    }
    set({ liveSession: cloned });
  },

  finishMatchAndAdvance: () => {
    const {
      liveSession,
      liveMatchContext,
      userClubId,
      activeLeagueId,
      currentWeek,
      maxWeeks,
      seasonYear,
      fixtures,
      clubsById,
      playersById,
      managersById,
      tacticsByClub,
      news,
      transferHistory,
    } = get();
    if (!liveSession || !userClubId || !activeLeagueId) return;

    const nextPlayers = structuredClone(playersById);
    const nextClubs = structuredClone(clubsById);
    const nextFixtures = [...fixtures];
    const nextTactics = { ...tacticsByClub };
    const newNews: NewsItem[] = [];

    const matchType = liveMatchContext?.type ?? 'league';
    const userResult = extractMatchResult(liveSession);

    // 1. Apply user's live 2D match result to players & club
    newNews.push(
      ...applyMatchResultToState(userResult, nextPlayers, nextClubs, currentWeek, userClubId)
    );

    const { staff, facilities, ucl, uel, domesticCup, trophies, seasonRevenueEur, seasonExpenseEur } = get();

    // 2. If this was a LEAGUE match, simulate the rest of the league round first
    if (matchType === 'league') {
      const uIdx = nextFixtures.findIndex((f) => f.id === userResult.fixtureId);
      if (uIdx !== -1) {
        nextFixtures[uIdx] = {
          ...nextFixtures[uIdx],
          played: true,
          homeGoals: userResult.homeGoals,
          awayGoals: userResult.awayGoals,
          result: userResult,
        };
      }

      const aiFixtures = nextFixtures.filter(
        (f) => f.week === currentWeek && !f.played && f.id !== userResult.fixtureId
      );
      for (const f of aiFixtures) {
        for (const cid of [f.homeClubId, f.awayClubId]) {
          const clubPl = Object.values(nextPlayers).filter((p) => p.clubId === cid);
          const cur = nextTactics[cid];
          nextTactics[cid] = autoPickTactics(
            clubPl,
            cur?.formationId ?? '4-3-3 DM Wide',
            cur?.styleId ?? 'gegenpress'
          );
        }
        const res = simulateMatch(
          f.id,
          nextClubs[f.homeClubId],
          nextClubs[f.awayClubId],
          nextTactics[f.homeClubId],
          nextTactics[f.awayClubId],
          nextPlayers
        );
        const idx = nextFixtures.findIndex((x) => x.id === f.id);
        if (idx !== -1) {
          nextFixtures[idx] = {
            ...f,
            played: true,
            homeGoals: res.homeGoals,
            awayGoals: res.awayGoals,
            result: res,
          };
        }
        applyMatchResultToState(res, nextPlayers, nextClubs, currentWeek, userClubId);
      }

      // Check if user ALSO has a Champions League, Europa League or Domestic Cup match in THIS SAME WEEK!
      const pendingUserUcl = ucl?.matches.find(
        (m) =>
          m.week === currentWeek &&
          !m.played &&
          (m.homeClubId === userClubId || m.awayClubId === userClubId)
      );
      const pendingUserUel = uel?.matches.find(
        (m) =>
          m.week === currentWeek &&
          !m.played &&
          (m.homeClubId === userClubId || m.awayClubId === userClubId)
      );
      const pendingUserDom = domesticCup?.matches.find(
        (m) =>
          m.week === currentWeek &&
          !m.played &&
          (m.homeClubId === userClubId || m.awayClubId === userClubId)
      );

      if (pendingUserUcl || pendingUserUel || pendingUserDom) {
        const cupLabel = pendingUserUcl
          ? `UEFA Champions League (${pendingUserUcl.phase === 'league' ? `Lượt ${pendingUserUcl.matchday}/8` : pendingUserUcl.roundName})`
          : pendingUserUel
          ? `UEFA Europa League (${pendingUserUel.phase === 'league' ? `Lượt ${pendingUserUel.matchday}/8` : pendingUserUel.roundName})`
          : `${domesticCup?.name ?? 'Cúp Quốc gia'} (${pendingUserDom?.roundName ?? ''})`;
        newNews.push({
          id: `news_midweek_cup_${currentWeek}`,
          week: currentWeek,
          title: `Lịch giữa tuần: Trận đấu ${cupLabel} đã sẵn sàng!`,
          body: `Bạn vừa hoàn thành Vòng ${currentWeek} giải VĐQG. Hãy kiểm tra thể lực, xoay tua đội hình rồi bấm nút Đá Cúp trên thanh công cụ để trực tiếp cầm quân 2D!`,
          category: 'match',
        });

        const leagueMatchRev = Math.max(
          0,
          (nextClubs[userClubId]?.balanceEur ?? 0) - (clubsById[userClubId]?.balanceEur ?? 0)
        );
        set({
          playersById: nextPlayers,
          clubsById: nextClubs,
          fixtures: nextFixtures,
          tacticsByClub: nextTactics,
          liveSession: null,
          liveUserSide: null,
          liveMatchContext: null,
          seasonRevenueEur: seasonRevenueEur + leagueMatchRev,
          activeTab: 'tactics',
          news: [...newNews, ...news].slice(0, 50),
        });
        void get().saveGame();
        return;
      }
    }

    // 3. Deduct weekly wages (players + loanee remainder + backroom staff + facility upkeep)
    let weekExpense = 0;
    let weekRev = 0;
    const uClub = nextClubs[userClubId];
    if (uClub) {
      const prevBal = clubsById[userClubId]?.balanceEur ?? uClub.balanceEur;
      weekRev = Math.max(0, uClub.balanceEur - prevBal);
      const playerWages = Object.values(nextPlayers)
        .filter((p) => p.clubId === userClubId)
        .reduce((sum, p) => sum + p.weeklyWageEur, 0);
      const loanWageRemainder = Object.values(nextPlayers)
        .filter((p) => p.loanInfo?.parentClubId === userClubId)
        .reduce((sum, p) => sum + Math.round((p.weeklyWageEur * (100 - (p.loanInfo?.wageSharePct ?? 100))) / 100), 0);
      const staffWages = staff.reduce((sum, s) => sum + s.weeklyWageEur, 0);
      const upkeep = (facilities.stadiumLevel + facilities.trainingLevel + facilities.youthLevel) * 25_000;
      weekExpense = playerWages + loanWageRemainder + staffWages + upkeep;
      uClub.balanceEur -= weekExpense;
    }

    // 3b. Advance Champions League, Europa League & Domestic Cup
    let nextUcl = ucl;
    let nextUel = uel;
    let nextDomCup = domesticCup;
    const nextTrophies = [...trophies];
    if (nextUcl) {
      const userUclScore =
        matchType === 'ucl' && liveMatchContext
          ? { matchId: liveMatchContext.matchId, homeGoals: userResult.homeGoals, awayGoals: userResult.awayGoals }
          : undefined;
      const rUcl = advanceCupForWeek(
        nextUcl,
        currentWeek,
        nextClubs,
        nextPlayers,
        nextTactics,
        userClubId,
        userUclScore
      );
      nextUcl = rUcl.updatedCup;
      rUcl.newsTitles.forEach((nt, idx) =>
        newNews.push({ id: `news_ucl_${currentWeek}_${idx}`, week: currentWeek, title: nt.title, body: nt.body, category: 'match' })
      );
      if (nextUcl.championClubId && !trophies.some((t) => t.seasonYear === seasonYear && t.competitionName === nextUcl!.name)) {
        const ch = nextClubs[nextUcl.championClubId];
        if (ch) nextTrophies.push({ seasonYear, competitionName: nextUcl.name, clubId: ch.id, clubName: ch.name });
      }
    }
    if (nextUel) {
      const userUelScore =
        matchType === 'uel' && liveMatchContext
          ? { matchId: liveMatchContext.matchId, homeGoals: userResult.homeGoals, awayGoals: userResult.awayGoals }
          : undefined;
      const rUel = advanceCupForWeek(
        nextUel,
        currentWeek,
        nextClubs,
        nextPlayers,
        nextTactics,
        userClubId,
        userUelScore
      );
      nextUel = rUel.updatedCup;
      rUel.newsTitles.forEach((nt, idx) =>
        newNews.push({ id: `news_uel_${currentWeek}_${idx}`, week: currentWeek, title: nt.title, body: nt.body, category: 'match' })
      );
      if (nextUel.championClubId && !trophies.some((t) => t.seasonYear === seasonYear && t.competitionName === nextUel!.name)) {
        const ch = nextClubs[nextUel.championClubId];
        if (ch) nextTrophies.push({ seasonYear, competitionName: nextUel.name, clubId: ch.id, clubName: ch.name });
      }
    }
    if (nextDomCup) {
      const userDomScore =
        matchType === 'domestic_cup' && liveMatchContext
          ? { matchId: liveMatchContext.matchId, homeGoals: userResult.homeGoals, awayGoals: userResult.awayGoals }
          : undefined;
      const rDom = advanceCupForWeek(
        nextDomCup,
        currentWeek,
        nextClubs,
        nextPlayers,
        nextTactics,
        userClubId,
        userDomScore
      );
      nextDomCup = rDom.updatedCup;
      rDom.newsTitles.forEach((nt, idx) =>
        newNews.push({ id: `news_dom_${currentWeek}_${idx}`, week: currentWeek, title: nt.title, body: nt.body, category: 'match' })
      );
      if (nextDomCup.championClubId && !trophies.some((t) => t.seasonYear === seasonYear && t.competitionName === nextDomCup!.name)) {
        const ch = nextClubs[nextDomCup.championClubId];
        if (ch) nextTrophies.push({ seasonYear, competitionName: nextDomCup.name, clubId: ch.id, clubName: ch.name });
      }
    }

    // 4. Simulate weekly AI Transfers & Incoming AI Bids (if transfer window is open)
    const { incomingBids } = get();
    const aiTransferRes = simulateWeeklyAiTransfers(
      currentWeek,
      seasonYear,
      activeLeagueId,
      userClubId,
      nextClubs,
      nextPlayers,
      managersById
    );
    newNews.push(...aiTransferRes.news);
    const incomingRes = generateIncomingAiBids(
      currentWeek,
      userClubId,
      nextClubs,
      nextPlayers,
      incomingBids
    );
    newNews.push(...incomingRes.news);
    const nextIncomingBids = [...incomingRes.newBids, ...incomingBids].slice(0, 12);

    // 5. Weekly Training, Tactical Familiarity, Skill Development & Loanee Minutes
    const {
      tacticalFamiliarity,
      setPieceFamiliarity,
      trainingFocus,
      individualTraining,
      skillTrainingPlans,
      managerSupport,
    } = get();
    const famGain = trainingFocus === 'match_tactics' ? 5 : 2;
    const nextFam = {
      positionRoleDuty: Math.min(100, tacticalFamiliarity.positionRoleDuty + famGain),
      mentality: Math.min(100, tacticalFamiliarity.mentality + famGain),
      passingStyle: Math.min(100, tacticalFamiliarity.passingStyle + (trainingFocus === 'attacking' ? famGain + 2 : famGain)),
      creativeFreedom: Math.min(100, tacticalFamiliarity.creativeFreedom + famGain),
      closingDown: Math.min(100, tacticalFamiliarity.closingDown + (trainingFocus === 'physical_press' ? famGain + 3 : famGain)),
      marking: Math.min(100, tacticalFamiliarity.marking + (trainingFocus === 'defending' ? famGain + 3 : famGain)),
      width: Math.min(100, tacticalFamiliarity.width + famGain),
      tempo: Math.min(100, tacticalFamiliarity.tempo + famGain),
    };
    const spCoachStars = staff.find((s) => s.role === 'set_piece')?.stars ?? 3;
    const fitCoachStars = staff.find((s) => s.role === 'fitness')?.stars ?? 3;
    const nextSpFam = Math.min(
      100,
      setPieceFamiliarity + (trainingFocus === 'set_pieces' ? 5 + spCoachStars : Math.max(1, spCoachStars - 2))
    );

    // Recovery focus + Fitness Coach gives extra stamina restoration
    const extraStam = (trainingFocus === 'recovery' ? 12 : 0) + Math.max(0, (fitCoachStars - 3) * 3);
    if (extraStam > 0) {
      for (const p of Object.values(nextPlayers)) {
        if (p.clubId === userClubId) p.stamina = Math.min(100, (p.stamina ?? 90) + extraStam);
      }
    }

    // Individual trait training progress
    const remainingInd: IndividualTrainingPlan[] = [];
    for (const plan of individualTraining) {
      const p = nextPlayers[plan.playerId];
      if (!p || p.clubId !== userClubId) continue;
      const updatedWeeks = plan.weeksCompleted + 1;
      if (updatedWeeks >= plan.weeksRequired) {
        if (!p.traits.includes(plan.targetTrait)) p.traits = [...p.traits, plan.targetTrait];
        newNews.push({
          id: `news_trait_${currentWeek}_${p.id}`,
          week: currentWeek,
          title: `Hoàn tất rèn kỹ năng: ${p.name} học thành công "${plan.targetTrait}"`,
          body: `Sau ${plan.weeksRequired} tuần tập luyện cá nhân, ${p.name} đã lĩnh hội đặc điểm thi đấu mới và sẵn sàng áp dụng vào trận đấu.`,
          category: 'tactics',
        });
      } else {
        remainingInd.push({ ...plan, weeksCompleted: updatedWeeks });
      }
    }

    // Weekly Skill Development & Loanee Senior Minutes
    const assistStars = staff.find((s) => s.role === 'assistant')?.stars ?? 3;
    const devRes = processWeeklyDevelopmentAndLoans(
      currentWeek,
      userClubId,
      nextPlayers,
      skillTrainingPlans,
      facilities.trainingLevel,
      assistStars
    );
    newNews.push(...devRes.news);

    // 3c. Simulate all other 10 world leagues in parallel for this week!
    const { worldFixturesByLeague, leagues: allLeagues, managerReputation, pressConferenceBonus } = get();
    const baseWorld =
      Object.keys(worldFixturesByLeague).length > 0
        ? { ...worldFixturesByLeague, [activeLeagueId]: nextFixtures }
        : { ...generateAllWorldFixtures(allLeagues, nextClubs), [activeLeagueId]: nextFixtures };
    const nextWorldFixtures = simulateOtherLeaguesForWeek(
      currentWeek,
      activeLeagueId,
      baseWorld,
      nextClubs,
      nextPlayers
    );

    // Update manager support & reputation based on user's match outcome + Derby / Press stakes
    const userIsHome = userResult.homeClubId === userClubId;
    const uGoals = userIsHome ? userResult.homeGoals : userResult.awayGoals;
    const oGoals = userIsHome ? userResult.awayGoals : userResult.homeGoals;
    const derby = liveMatchContext?.derbyInfo;
    const pressUsed =
      pressConferenceBonus && pressConferenceBonus.week === currentWeek ? pressConferenceBonus : null;

    let supportDelta = uGoals > oGoals ? 2 : uGoals < oGoals ? -3 : 0;
    let repDelta = 0;
    if (derby) {
      if (uGoals > oGoals) {
        supportDelta += derby.supportReward;
        repDelta += derby.repReward;
        newNews.push({
          id: `news_derby_win_${currentWeek}`,
          week: currentWeek,
          title: `🔥 CHIẾN THẮNG ${derby.name}! Uy tín HLV bứt phá (+${derby.repReward})`,
          body: `Thắng lợi rực rỡ trong trận đại chiến khiến phòng thay đồ và khán đài bùng nổ (+${derby.supportReward} ủng hộ HLV).`,
          category: 'match',
        });
      } else if (uGoals < oGoals) {
        supportDelta -= Math.max(2, derby.supportReward - 1);
      }
    }
    if (pressUsed) {
      if (uGoals > oGoals && pressUsed.repDeltaOnWin > 0) {
        repDelta += pressUsed.repDeltaOnWin;
      } else if (uGoals < oGoals && (pressUsed.stance === 'confident' || pressUsed.stance === 'mind_games')) {
        repDelta -= 1;
      }
    }
    const nextSupport = Math.max(20, Math.min(100, managerSupport + supportDelta));
    const nextRep = Math.max(50, Math.min(99, managerReputation + repDelta));

    set({
      playersById: nextPlayers,
      clubsById: nextClubs,
      fixtures: nextFixtures,
      worldFixturesByLeague: nextWorldFixtures,
      tacticsByClub: nextTactics,
      pressConferenceBonus: null,
      liveSession: null,
      liveUserSide: null,
      liveMatchContext: null,
      currentWeek: Math.min(maxWeeks + 1, currentWeek + 1),
      activeTab: matchType === 'league' ? 'league' : 'cups',
      tacticalFamiliarity: nextFam,
      setPieceFamiliarity: nextSpFam,
      individualTraining: remainingInd,
      skillTrainingPlans: devRes.updatedPlans,
      managerSupport: nextSupport,
      managerReputation: nextRep,
      scoutsUsedThisWeek: 0,
      ucl: nextUcl,
      uel: nextUel,
      domesticCup: nextDomCup,
      trophies: nextTrophies,
      seasonRevenueEur: seasonRevenueEur + weekRev,
      seasonExpenseEur: seasonExpenseEur + weekExpense,
      news: [...newNews, ...news].slice(0, 60),
      transferHistory: [...aiTransferRes.transfers, ...transferHistory].slice(0, 80),
      incomingBids: nextIncomingBids,
    });

    void get().saveGame();
  },

  completeUserPurchase: (playerId, feeEur, weeklyWageEur, contractYears) => {
    const {
      userClubId,
      currentWeek,
      seasonYear,
      clubsById,
      playersById,
      news,
      transferHistory,
    } = get();
    if (!userClubId) return;
    const nextClubs = structuredClone(clubsById);
    const nextPlayers = structuredClone(playersById);
    const buyer = nextClubs[userClubId];
    const player = nextPlayers[playerId];
    if (!buyer || !player) return;
    const seller = player.clubId ? nextClubs[player.clubId] : undefined;
    const prevClubName = player.clubName;

    buyer.transferBudgetEur = Math.max(0, buyer.transferBudgetEur - feeEur);
    buyer.balanceEur -= feeEur;
    if (seller) {
      seller.balanceEur += feeEur;
      seller.transferBudgetEur += Math.round(feeEur * 0.7);
    }

    player.clubId = buyer.id;
    player.clubName = buyer.name;
    player.leagueId = buyer.leagueId;
    player.weeklyWageEur = weeklyWageEur;
    player.contractUntilYear = seasonYear + contractYears;
    player.morale = 90;

    const rec: TransferRecord = {
      id: `tr_usr_${seasonYear}_w${currentWeek}_${player.id}`,
      week: currentWeek,
      seasonYear,
      playerId: player.id,
      playerName: player.name,
      fromClubId: seller?.id ?? 'free',
      fromClubName: prevClubName,
      toClubId: buyer.id,
      toClubName: buyer.name,
      feeEur,
      weeklyWageEur,
    };

    const newsItem: NewsItem = {
      id: `news_buy_${rec.id}`,
      week: currentWeek,
      title: `Tân binh cập bến: ${player.name} gia nhập ${buyer.name}!`,
      body: `Hoàn tất thương vụ ${player.name} (${player.position}, CA ${player.ca}) từ ${prevClubName} với phí €${(feeEur / 1_000_000).toFixed(1)}M, lương €${Math.round(weeklyWageEur / 1000)}K/tuần (${contractYears} năm).`,
      category: 'finance',
    };

    set({
      clubsById: nextClubs,
      playersById: nextPlayers,
      transferHistory: [rec, ...transferHistory],
      news: [newsItem, ...news].slice(0, 50),
    });
    void get().saveGame();
  },

  sellUserPlayer: (playerId) => {
    const {
      userClubId,
      currentWeek,
      seasonYear,
      clubsById,
      playersById,
      tacticsByClub,
      news,
      transferHistory,
    } = get();
    if (!userClubId) return;
    const nextClubs = structuredClone(clubsById);
    const nextPlayers = structuredClone(playersById);
    const seller = nextClubs[userClubId];
    const player = nextPlayers[playerId];
    if (!seller || !player || player.clubId !== userClubId) return;

    // Pick a realistic AI buyer
    const buyer = Object.values(nextClubs).find(
      (c) => c.id !== userClubId && c.reputation >= Math.max(40, player.ca - 15)
    );
    if (!buyer) return;

    const fee = Math.round((player.marketValueEur * 0.9) / 100_000) * 100_000;
    seller.balanceEur += fee;
    seller.transferBudgetEur += Math.round(fee * 0.85);
    buyer.balanceEur -= fee;

    player.clubId = buyer.id;
    player.clubName = buyer.name;
    player.leagueId = buyer.leagueId;

    // Refresh user lineup if sold starter
    const cPlayers = Object.values(nextPlayers).filter((p) => p.clubId === userClubId);
    const curTac = tacticsByClub[userClubId];
    const refreshedTac = autoPickTactics(
      cPlayers,
      curTac?.formationId ?? '4-3-3 DM Wide',
      curTac?.styleId ?? 'gegenpress'
    );

    const rec: TransferRecord = {
      id: `tr_sell_${seasonYear}_w${currentWeek}_${player.id}`,
      week: currentWeek,
      seasonYear,
      playerId: player.id,
      playerName: player.name,
      fromClubId: seller.id,
      fromClubName: seller.name,
      toClubId: buyer.id,
      toClubName: buyer.name,
      feeEur: fee,
      weeklyWageEur: player.weeklyWageEur,
    };

    set({
      clubsById: nextClubs,
      playersById: nextPlayers,
      tacticsByClub: { ...tacticsByClub, [userClubId]: refreshedTac },
      transferHistory: [rec, ...transferHistory],
      news: [
        {
          id: `news_sell_${rec.id}`,
          week: currentWeek,
          title: `Bán cầu thủ: ${player.name} chuyển tới ${buyer.name}`,
          body: `${seller.name} thu về €${(fee / 1_000_000).toFixed(1)}M từ thương vụ bán ${player.name} (85% được cộng thẳng vào ngân sách chuyển nhượng).`,
          category: 'finance' as const,
        },
        ...news,
      ].slice(0, 50),
    });
    void get().saveGame();
  },

  adjustBudgetSlider: (transferDeltaEur) => {
    const { userClubId, clubsById } = get();
    if (!userClubId) return;
    const nextClubs = structuredClone(clubsById);
    const club = nextClubs[userClubId];
    if (!club) return;
    // 1M TransferBudget <-> 20K/week WageBudget
    const wageDelta = Math.round((-transferDeltaEur / 1_000_000) * 20_000);
    if (club.transferBudgetEur + transferDeltaEur < 0) return;
    if (club.wageBudgetWeeklyEur + wageDelta < 50_000) return;
    club.transferBudgetEur += transferDeltaEur;
    club.wageBudgetWeeklyEur += wageDelta;
    set({ clubsById: nextClubs });
  },

  startNextSeason: () => {
    const {
      activeLeagueId,
      userClubId,
      leagues,
      clubsById,
      playersById,
      fixtures,
      seasonYear,
      news,
      trophies,
      seasonAwards,
      managerReputation,
      managerSupport,
      ffpNetHistory,
      pointsDeductions,
      facilities,
      seasonRevenueEur,
      seasonExpenseEur,
    } = get();
    if (!activeLeagueId || !userClubId) return;
    const league = leagues.find((l) => l.id === activeLeagueId);
    if (!league) return;

    const nextClubs = structuredClone(clubsById);
    const nextPlayers = structuredClone(playersById);
    const leagueClubs = Object.values(nextClubs).filter((c) => c.leagueId === activeLeagueId);
    const standings = computeStandings(leagueClubs, fixtures, pointsDeductions);

    const { summaryNews, awards, relegationNews } = processEndOfSeason(
      league,
      standings,
      nextClubs,
      nextPlayers,
      seasonYear + 1,
      userClubId,
      facilities.youthLevel
    );

    const userRank = standings.findIndex((r) => r.clubId === userClubId) + 1;
    const wonLeague = userRank === 1;
    const repDelta = wonLeague ? 4 : userRank <= 4 ? 2 : userRank > standings.length - 3 ? -4 : 0;
    const nextMgrRep = Math.max(55, Math.min(99, managerReputation + repDelta));

    // Check if Board sacks the manager (finished Bottom 3 OR managerSupport <= 25)!
    const sackedReason =
      userRank > standings.length - 3
        ? `Ban lãnh đạo ${nextClubs[userClubId]?.name} quyết định chấm dứt hợp đồng sau khi đội xếp hạng #${userRank}/${standings.length} (nhóm xuống hạng). Hãy chọn bến đỗ mới để phục hận!`
        : managerSupport <= 25
        ? `Phòng thay đồ mất hoàn toàn niềm tin (${managerSupport}%). Ban lãnh đạo quyết định sa thải bạn — hãy chọn CLB mới trên Thị trường HLV!`
        : null;

    const awardNews: NewsItem = {
      id: `news_awards_${seasonYear}`,
      week: 1,
      title: `QUẢ BÓNG VÀNG ${seasonYear}/${String(seasonYear + 1).slice(-2)}: ${awards.ballonDor.playerName} (${awards.ballonDor.clubName})!`,
      body: `Quả Bóng Vàng: ${awards.ballonDor.playerName} (${awards.ballonDor.goals}B, ${awards.ballonDor.assists}KT, TB ${awards.ballonDor.avgRating}) • Chiếc Giày Vàng: ${awards.goldenBoot.playerName} (${awards.goldenBoot.goals} bàn) • Vua Kiến tạo: ${awards.topPlaymaker.playerName} (${awards.topPlaymaker.assists} KT) • Cậu Bé Vàng U21: ${awards.goldenBoy.playerName} (${awards.goldenBoy.age}t).`,
      category: 'season',
    };

    // Automatically return all loaned-out players at end of season!
    const returnedNames: string[] = [];
    for (const p of Object.values(nextPlayers)) {
      if (p.loanInfo) {
        const parent = nextClubs[p.loanInfo.parentClubId];
        if (parent) {
          if (parent.id === userClubId) {
            returnedNames.push(
              `${p.name} (${p.loanInfo.matchesPlayed} trận tại ${p.loanInfo.loanClubName}, TB ${p.loanInfo.avgRating}${p.loanInfo.caGainedOnLoan > 0 ? `, +${p.loanInfo.caGainedOnLoan} CA` : ''})`
            );
          }
          p.clubId = parent.id;
          p.clubName = parent.name;
          p.leagueId = parent.leagueId;
        }
        p.loanInfo = null;
      }
      p.recentGrowth = {};
    }
    const loanReturnNews: NewsItem[] =
      returnedNames.length > 0
        ? [
            {
              id: `news_loan_ret_${seasonYear + 1}`,
              week: 1,
              title: `Các cầu thủ cho mượn trở về hội quân (${returnedNames.length} cầu thủ)`,
              body: returnedNames.join(' • '),
              category: 'tactics',
            },
          ]
        : [];

    const nextTrophies = [...trophies];
    if (standings[0]) {
      nextTrophies.push({
        seasonYear,
        competitionName: league.name,
        clubId: standings[0].clubId,
        clubName: standings[0].clubName,
      });
    }
    const otherWorldChamps = collectWorldLeagueChampions(
      seasonYear,
      activeLeagueId,
      leagues,
      nextClubs,
      get().worldFixturesByLeague
    );
    nextTrophies.push(...otherWorldChamps);

    const nextWorldFixtures = generateAllWorldFixtures(leagues, nextClubs);
    const newFixtures =
      nextWorldFixtures[activeLeagueId] ??
      generateLeagueFixtures(
        activeLeagueId,
        leagueClubs.map((c) => c.id)
      );
    nextWorldFixtures[activeLeagueId] = newFixtures;
    const { ucl, uel, domesticCup } = generateSeasonCups(
      seasonYear + 1,
      activeLeagueId,
      league.name,
      userClubId,
      nextClubs
    );
    const seasonNet = seasonRevenueEur - seasonExpenseEur;
    const nextFfpHistory = [...ffpNetHistory.slice(-2), seasonNet];
    const rolling3YearNet = nextFfpHistory.reduce((a, b) => a + b, 0);
    const ffpBreached = rolling3YearNet < -30_000_000;
    const nextPointsDeductions: Record<string, number> = ffpBreached ? { [userClubId]: 6 } : {};
    const ffpNews: NewsItem[] = ffpBreached
      ? [
          {
            id: `news_ffp_ban_${seasonYear + 1}`,
            week: 1,
            title: `ÁN PHẠT FFP / PSR: Trừ 6 điểm & Cấm chuyển nhượng Hè!`,
            body: `Tổng lỗ 3 mùa liên tiếp đạt €${(rolling3YearNet / 1_000_000).toFixed(1)}M (vượt ngưỡng -€30.0M). BTC áp phạt trừ 6 điểm khởi đầu mùa giải ${seasonYear + 1}/${String(seasonYear + 2).slice(-2)} và cấm mua cầu thủ trong kỳ chuyển nhượng Hè (Tuần 1–4).`,
            category: 'finance',
          },
        ]
      : [];

    set({
      clubsById: nextClubs,
      playersById: nextPlayers,
      seasonYear: seasonYear + 1,
      currentWeek: 1,
      maxWeeks: Math.max(...newFixtures.map((f) => f.week)),
      fixtures: newFixtures,
      worldFixturesByLeague: nextWorldFixtures,
      ucl,
      uel,
      domesticCup,
      trophies: nextTrophies,
      seasonAwards: [awards, ...seasonAwards],
      managerReputation: nextMgrRep,
      sackedReason,
      pressConferenceBonus: null,
      scoutsUsedThisWeek: 0,
      ffpNetHistory: nextFfpHistory,
      pointsDeductions: nextPointsDeductions,
      ffpTransferBanActive: ffpBreached,
      seasonRevenueEur: Math.round((nextClubs[userClubId]?.reputation ?? 75) * 280_000),
      seasonExpenseEur: 0,
      liveSession: null,
      liveUserSide: null,
      liveMatchContext: null,
      activeTab: sackedReason ? 'staff' : 'overview',
      news: [
        ...(relegationNews ? [relegationNews] : []),
        awardNews,
        ...ffpNews,
        ...loanReturnNews,
        summaryNews,
        ...news,
      ].slice(0, 60),
    });
    void get().saveGame();
  },
}));
