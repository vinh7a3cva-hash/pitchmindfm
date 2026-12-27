const DB_NAME = 'pitchmind_fm_db';
const STORE_NAME = 'saves';

export type SaveSlotId = 'slot_1' | 'slot_2' | 'slot_3' | 'slot_4' | 'slot_5';

export const SAVE_SLOT_IDS: SaveSlotId[] = ['slot_1', 'slot_2', 'slot_3', 'slot_4', 'slot_5'];

function keyForAccountSlot(accountId: string | null | undefined, slotId: SaveSlotId): string {
  if (accountId) {
    return `acc_${accountId}_${slotId}`;
  }
  return slotId === 'slot_1' ? 'autosave_slot_1' : `autosave_${slotId}`;
}

export interface SaveSlotSummary {
  slotId: SaveSlotId;
  clubId: string;
  clubName: string;
  seasonYear: number;
  currentWeek: number;
  managerName: string;
  savedAt: number;
  syncedCloud?: boolean;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCareerToIndexedDb(
  payload: unknown,
  slotId: SaveSlotId = 'slot_1',
  accountId?: string | null
): Promise<void> {
  const db = await openDb();
  const wrapped =
    payload && typeof payload === 'object'
      ? { ...(payload as Record<string, unknown>), savedAt: Date.now() }
      : payload;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(wrapped, keyForAccountSlot(accountId, slotId));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadCareerFromIndexedDb<T>(
  slotId: SaveSlotId = 'slot_1',
  accountId?: string | null
): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(keyForAccountSlot(accountId, slotId));
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteSaveSlotFromIndexedDb(
  slotId: SaveSlotId,
  accountId?: string | null
): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(keyForAccountSlot(accountId, slotId));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listAllSaveSlots<T extends { userClubId?: string; savedAt?: number }>(
  accountId?: string | null
): Promise<{ slotId: SaveSlotId; data: T }[]> {
  const results: { slotId: SaveSlotId; data: T }[] = [];
  for (const slotId of SAVE_SLOT_IDS) {
    try {
      const data = await loadCareerFromIndexedDb<T>(slotId, accountId);
      if (data && data.userClubId) {
        results.push({ slotId, data });
      }
    } catch {
      // ignore corrupted slot
    }
  }
  return results;
}

/**
 * Migrates any pre-account local saves (autosave_slot_1..5) into the user's account
 * if the account currently has zero saved slots.
 */
export async function migrateLegacySavesToAccount(accountId: string): Promise<number> {
  const existing = await listAllSaveSlots(accountId);
  if (existing.length > 0) return 0;
  const legacy = await listAllSaveSlots(null);
  let migrated = 0;
  for (const item of legacy) {
    await saveCareerToIndexedDb(item.data, item.slotId, accountId);
    await deleteSaveSlotFromIndexedDb(item.slotId, null);
    migrated++;
  }
  return migrated;
}

export async function hasSavedCareer(accountId?: string | null): Promise<boolean> {
  try {
    const slots = await listAllSaveSlots(accountId);
    return slots.length > 0;
  } catch {
    return false;
  }
}
