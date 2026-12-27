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
