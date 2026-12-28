import type { Club, League, Manager, Player, StaffSlot, Tactics } from '../../types/game';
import { generateSeasonCups } from '../../engine/cupEngine';
import { autoPickTactics, FORMATIONS } from '../../engine/formations';
import { generateLeagueFixtures } from '../../engine/seasonEngine';
import {
  deleteSaveSlotFromIndexedDb,
  listAllSaveSlots,
  loadCareerFromIndexedDb,
  migrateLegacySavesToAccount,
  saveCareerToIndexedDb,
  type SaveSlotId,
  type SaveSlotSummary,
} from '../persistence';
import {
  deleteSlotOnCloudIfOnline,
  fetchCloudSlotList,
  fetchSlotFromCloudIfOnline,
  loginWithAccount,
  logoutFromAccount,
  registerWithAccount,
  restoreAccountSession,
  syncSlotToCloudIfOnline,
} from '../../services/accountService';
import {
  buildSlotSummary,
  hydrateSavePayload,
  serializeCompactSave,
  type CompactPlayerDiffContainer,
} from '../saveHelpers';
import {
  createSignedSaveJson,
  parseAndVerifySaveJson,
  sanitizeText,
} from '../../security/saveSecurity';
import { generateAllWorldFixtures } from '../../engine/worldLeagueEngine';
import type { GameStore, SavedCareerPayload, StoreSlice } from './types';

export type AccountSlice = Pick<
  GameStore,
  | 'loadDatabase'
  | 'refreshAccountSlots'
  | 'loginAccountSession'
  | 'registerAccountSession'
  | 'logoutAccountSession'
  | 'setManagerName'
  | 'selectSaveSlot'
  | 'deleteSaveSlot'
  | 'startCareer'
  | 'saveGame'
  | 'loadSavedGame'
  | 'exportSaveJson'
  | 'exportSignedSaveJson'
  | 'importSaveJson'
  | 'setActiveTab'
  | 'returnToClubSelect'
>;

export const createAccountSlice: StoreSlice<AccountSlice> = (set, get) => ({
  loadDatabase: async () => {
    if (get().loaded || get().loading) return;
    set({ loading: true, cloudSyncing: true });

    // Start waking up & restoring cloud session in the background so Render Free Tier cold-start
    // NEVER blocks the initial page load (static data from Cloudflare CDN loads in < 1s!).
    const sessionPromise = restoreAccountSession().catch(() => ({
      backendOnline: false,
      account: null,
    }));

    const buildTag = typeof __BUILD_ID__ !== 'undefined' ? `?v=${__BUILD_ID__}` : '';
    const fetchOpts: RequestInit = { cache: 'no-cache' };
    const [leaguesRes, clubsRes, playersRes, managersRes] = await Promise.all([
      fetch(`/data/leagues.json${buildTag}`, fetchOpts),
      fetch(`/data/clubs.json${buildTag}`, fetchOpts),
      fetch(`/data/players.gz${buildTag}`, fetchOpts),
      fetch(`/data/managers.json${buildTag}`, fetchOpts),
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

    // Hydrate mutable runtime defaults in-place on freshly parsed objects (avoids doubling 6,296 player objects in RAM!)
    const playersById: Record<string, Player> = {};
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      p.stamina = 100;
      p.morale = 78;
      p.yellowCards = 0;
      p.redCards = 0;
      p.suspendedMatches = 0;
      p.injuredWeeks = 0;
      p.goals = 0;
      p.assists = 0;
      p.appearances = 0;
      p.recentRatings = [];
      playersById[p.id] = p;
    }

    const managersById: Record<string, Manager> = {};
    for (const m of managers) managersById[m.id] = m;

    // Show MainLobby immediately without waiting for Render backend cold-start!
    set({
      loaded: true,
      loading: false,
      leagues,
      clubsById,
      playersById,
      basePlayersById: playersById,
      managersById,
    });

    // Hydrate account & cloud save slots asynchronously once backend responds (auto-retries Render cold-start!)
    void sessionPromise.then(async (sessionInfo) => {
      const cur = get();
      if (cur.currentAccount) {
        set({ backendOnline: sessionInfo.backendOnline, cloudSyncing: false });
        if (sessionInfo.backendOnline && cur.saveSlots.length === 0) {
          await get().refreshAccountSlots();
        }
        return;
      }
      set({
        backendOnline: sessionInfo.backendOnline,
        currentAccount: sessionInfo.account,
        managerName: sessionInfo.account ? sessionInfo.account.username : cur.managerName,
      });
      if (sessionInfo.account) {
        await get().refreshAccountSlots();
      }
      set({ cloudSyncing: false });
    });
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
      positionTrainingPlans: [],
      youthAcademy: [],
      lastYouthIntakeWeek: -20,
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
      positionTrainingPlans: s.positionTrainingPlans,
      youthAcademy: s.youthAcademy,
      lastYouthIntakeWeek: s.lastYouthIntakeWeek,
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
      positionTrainingPlans: saved.positionTrainingPlans ?? [],
      youthAcademy: saved.youthAcademy ?? [],
      lastYouthIntakeWeek: saved.lastYouthIntakeWeek ?? -20,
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
      positionTrainingPlans: s.positionTrainingPlans,
      youthAcademy: s.youthAcademy,
      lastYouthIntakeWeek: s.lastYouthIntakeWeek,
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
      positionTrainingPlans: parsed.positionTrainingPlans ?? [],
      youthAcademy: parsed.youthAcademy ?? [],
      lastYouthIntakeWeek: parsed.lastYouthIntakeWeek ?? -20,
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

});
