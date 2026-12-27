import type { Club, Player } from '../types/game';
import type { SaveSlotId, SaveSlotSummary } from './persistence';

export interface SaveSummarySource {
  userClubId: string;
  seasonYear: number;
  currentWeek: number;
  managerName?: string;
  clubsById?: Record<string, Club>;
}

/**
 * Mutable player fields that can change during a career.
 * All static biographical/media fields stay in base /data/players.json and are hydrated on load.
 */
const PLAYER_SCALAR_KEYS = [
  'clubId',
  'clubName',
  'leagueId',
  'ca',
  'pa',
  'age',
  'marketValueEur',
  'weeklyWageEur',
  'contractUntilYear',
  'stamina',
  'morale',
  'yellowCards',
  'redCards',
  'suspendedMatches',
  'injuredWeeks',
  'goals',
  'assists',
  'appearances',
  'position',
  'positionGroup',
] as const;

const PLAYER_DEEP_KEYS = [
  'recentRatings',
  'traits',
  'secondaryPositions',
  'loanInfo',
  'careerStats',
  'attributes',
] as const;

export interface CompactPlayerDiffContainer {
  formatVersion?: number;
  playersById?: Record<string, Player>;
  playerDeltas?: Record<string, Partial<Player>>;
  customPlayers?: Record<string, Player>;
}

/**
 * Compacts a career save payload by storing ONLY changed player fields (`playerDeltas`)
 * plus newgens/custom players (`customPlayers`) instead of duplicating all 5,543 players (~12 MB).
 * Reduces typical save size from ~12 MB to ~150–400 KB (~30x–50x smaller) for fast Cloud Sync.
 */
export function serializeCompactSave<T extends { playersById: Record<string, Player> }>(
  payload: T,
  basePlayers: Record<string, Player>
): Omit<T, 'playersById'> & {
  formatVersion: 2;
  playerDeltas: Record<string, Partial<Player>>;
  customPlayers: Record<string, Player>;
} {
  const { playersById, ...rest } = payload;
  const playerDeltas: Record<string, Partial<Player>> = {};
  const customPlayers: Record<string, Player> = {};

  for (const [pid, current] of Object.entries(playersById)) {
    const base = basePlayers[pid];
    if (!base) {
      customPlayers[pid] = current;
      continue;
    }
    const diff: Record<string, unknown> = {};
    let hasDiff = false;

    for (const key of PLAYER_SCALAR_KEYS) {
      const curVal = current[key];
      const baseVal = base[key];
      if (curVal !== baseVal) {
        diff[key] = curVal;
        hasDiff = true;
      }
    }

    for (const key of PLAYER_DEEP_KEYS) {
      const curVal = current[key];
      const baseVal = base[key];
      if (curVal === baseVal) continue;
      if (JSON.stringify(curVal ?? null) !== JSON.stringify(baseVal ?? null)) {
        diff[key] = curVal;
        hasDiff = true;
      }
    }

    if (hasDiff) {
      playerDeltas[pid] = diff as Partial<Player>;
    }
  }

  return {
    ...rest,
    formatVersion: 2,
    playerDeltas,
    customPlayers,
  };
}

/**
 * Hydrates either a v2 compact delta save OR a legacy v1 full save back into full `clubsById` + `playersById`,
 * always inheriting updated media fields (logoUrl, photoUrl, cardUrl) from base DB.
 */
export function hydrateSavePayload<T extends CompactPlayerDiffContainer & { clubsById: Record<string, Club> }>(
  saved: T,
  baseClubs: Record<string, Club>,
  basePlayers: Record<string, Player>
): { clubsById: Record<string, Club>; playersById: Record<string, Player> } {
  if (saved.formatVersion === 2 || (!saved.playersById && saved.playerDeltas)) {
    const mergedPlayers: Record<string, Player> = {};
    const deltas = saved.playerDeltas ?? {};
    for (const [pid, base] of Object.entries(basePlayers)) {
      const patch = deltas[pid];
      const merged = patch ? { ...base, ...patch } : { ...base };
      if (merged.clubId && saved.clubsById[merged.clubId]) {
        merged.clubName = saved.clubsById[merged.clubId].name;
        merged.leagueId = saved.clubsById[merged.clubId].leagueId;
      }
      mergedPlayers[pid] = merged;
    }
    if (saved.customPlayers) {
      for (const [pid, custom] of Object.entries(saved.customPlayers)) {
        mergedPlayers[pid] = { ...custom };
      }
    }
    return hydrateMediaFromBaseDb(saved.clubsById, mergedPlayers, baseClubs, basePlayers);
  }

  return hydrateMediaFromBaseDb(
    saved.clubsById,
    saved.playersById ?? {},
    baseClubs,
    basePlayers
  );
}

/**
 * Merges base DB media fields (logoUrl, primaryColor, photoUrl, cardUrl) back into
 * a loaded save payload so older saves always inherit updated portraits and crests.
 */
export function hydrateMediaFromBaseDb(
  savedClubs: Record<string, Club>,
  savedPlayers: Record<string, Player>,
  baseClubs: Record<string, Club>,
  basePlayers: Record<string, Player>
): { clubsById: Record<string, Club>; playersById: Record<string, Player> } {
  const mergedClubs: Record<string, Club> = { ...savedClubs };
  for (const [cid, c] of Object.entries(mergedClubs)) {
    const src = baseClubs[cid];
    if (src) {
      mergedClubs[cid] = {
        ...c,
        logoUrl: c.logoUrl ?? src.logoUrl,
        primaryColor: c.primaryColor ?? src.primaryColor,
      };
    }
  }

  const mergedPlayers: Record<string, Player> = { ...savedPlayers };
  for (const [pid, p] of Object.entries(mergedPlayers)) {
    const src = basePlayers[pid];
    if (src) {
      mergedPlayers[pid] = {
        ...p,
        photoUrl: p.photoUrl ?? src.photoUrl,
        cardUrl: p.cardUrl ?? src.cardUrl,
      };
    }
  }

  return { clubsById: mergedClubs, playersById: mergedPlayers };
}

export function buildSlotSummary(
  slotId: SaveSlotId,
  payload: SaveSummarySource,
  fallbackClubsById?: Record<string, Club>,
  savedAt?: number
): SaveSlotSummary {
  const clubName =
    payload.clubsById?.[payload.userClubId]?.name ??
    fallbackClubsById?.[payload.userClubId]?.name ??
    'CLB đã lưu';
  return {
    slotId,
    clubId: payload.userClubId,
    clubName,
    seasonYear: payload.seasonYear ?? 2026,
    currentWeek: payload.currentWeek ?? 1,
    managerName: payload.managerName ?? 'HLV Trưởng',
    savedAt: savedAt ?? Date.now(),
  };
}
