import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveSafeSavePath } from './security.mjs';

async function readJsonFile(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function atomicWriteJson(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data), 'utf8');
  await fs.rename(tmpPath, filePath);
}

/**
 * Local JSON file storage adapter (default for local dev & offline unit tests).
 */
function createLocalDiskStorage(dataDir) {
  const usersFile = path.join(dataDir, 'users.json');
  const leaderboardFile = path.join(dataDir, 'leaderboard.json');

  return {
    mode: 'local_disk',

    async checkConnection() {
      return { ok: true, detail: 'local_disk_ready' };
    },

    async getUserByLowerUsername(lowerUsername) {
      const users = await readJsonFile(usersFile, {});
      return users[lowerUsername] ?? null;
    },

    async createUser(lowerUsername, record) {
      const users = await readJsonFile(usersFile, {});
      if (users[lowerUsername]) return { ok: false, conflict: true };
      users[lowerUsername] = record;
      await atomicWriteJson(usersFile, users);
      return { ok: true };
    },

    async updateUserPassword(lowerUsername, newPasswordHash) {
      const users = await readJsonFile(usersFile, {});
      if (!users[lowerUsername]) return { ok: false };
      users[lowerUsername] = { ...users[lowerUsername], passwordHash: newPasswordHash };
      await atomicWriteJson(usersFile, users);
      return { ok: true };
    },

    async listUserSaves(userId) {
      const slots = [];
      for (const slotId of ['slot_1', 'slot_2', 'slot_3', 'slot_4', 'slot_5']) {
        const { fullPath } = resolveSafeSavePath(dataDir, userId, slotId);
        const record = await readJsonFile(fullPath, null);
        if (record && record.summary) {
          slots.push({ slotId, ...record.summary, hash: record.hash });
        }
      }
      return slots;
    },

    async getUserSave(userId, slotId) {
      const { fullPath } = resolveSafeSavePath(dataDir, userId, slotId);
      return readJsonFile(fullPath, null);
    },

    async putUserSave(userId, slotId, record) {
      const { fullPath } = resolveSafeSavePath(dataDir, userId, slotId);
      await atomicWriteJson(fullPath, record);
    },

    async deleteUserSave(userId, slotId) {
      const { fullPath } = resolveSafeSavePath(dataDir, userId, slotId);
      await fs.unlink(fullPath).catch(() => {});
    },

    async getLeaderboard(limit = 50) {
      const list = await readJsonFile(leaderboardFile, []);
      return Array.isArray(list) ? list.slice(0, limit) : [];
    },

    async upsertLeaderboardEntry(entry) {
      const list = await readJsonFile(leaderboardFile, []);
      const filtered = (Array.isArray(list) ? list : []).filter((e) => e.userId !== entry.userId);
      filtered.push(entry);
      filtered.sort((a, b) => b.score - a.score);
      const trimmed = filtered.slice(0, 100);
      await atomicWriteJson(leaderboardFile, trimmed);
      return trimmed.slice(0, 50);
    },
  };
}

/**
 * Supabase PostgreSQL REST storage adapter (zero npm dependencies, permanent free tier).
 * Uses SUPABASE_SERVICE_ROLE_KEY strictly server-side with RLS enabled on all tables.
 */
export function createSupabaseStorage(supabaseUrl, serviceKey, fetchImpl = globalThis.fetch) {
  let baseUrl = supabaseUrl.trim().replace(/\/+$/, '');
  if (baseUrl && !/^https?:\/\//i.test(baseUrl)) {
    baseUrl = `https://${baseUrl}`;
  }
  const trimmedKey = serviceKey.trim();
  // Legacy service_role keys are 3-part JWTs (eyJ...); new sb_secret_ keys must NOT be sent as Bearer JWT!
  const isLegacyJwt = trimmedKey.split('.').length === 3 && !trimmedKey.startsWith('sb_secret_');

  async function sbRequest(restPath, init = {}) {
    const authHeaders = isLegacyJwt
      ? { apikey: trimmedKey, Authorization: `Bearer ${trimmedKey}` }
      : { apikey: trimmedKey };

    const res = await fetchImpl(`${baseUrl}/rest/v1/${restPath}`, {
      ...init,
      headers: {
        ...authHeaders,
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const err = new Error(`SUPABASE_HTTP_${res.status}: ${errText.slice(0, 220)}`);
      err.status = res.status;
      err.supabaseBody = errText.slice(0, 220);
      throw err;
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  return {
    mode: 'supabase',

    async checkConnection() {
      try {
        await sbRequest('pm_users?select=user_id&limit=1');
        return { ok: true, detail: `supabase_ok (${isLegacyJwt ? 'jwt_key' : 'sb_secret_key'})` };
      } catch (err) {
        return {
          ok: false,
          detail: String(err?.message ?? err).slice(0, 180),
        };
      }
    },

    async getUserByLowerUsername(lowerUsername) {
      const q = encodeURIComponent(lowerUsername);
      const rows = await sbRequest(
        `pm_users?username_lower=eq.${q}&select=user_id,username,password_hash,created_at&limit=1`
      );
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row) return null;
      return {
        userId: row.user_id,
        username: row.username,
        passwordHash: row.password_hash,
        createdAt: Number(row.created_at),
      };
    },

    async createUser(lowerUsername, record) {
      try {
        await sbRequest('pm_users', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            user_id: record.userId,
            username: record.username,
            username_lower: lowerUsername,
            password_hash: record.passwordHash,
            created_at: record.createdAt,
          }),
        });
        return { ok: true };
      } catch (err) {
        if (err?.status === 409) return { ok: false, conflict: true };
        throw err;
      }
    },

    async updateUserPassword(lowerUsername, newPasswordHash) {
      const q = encodeURIComponent(lowerUsername);
      await sbRequest(`pm_users?username_lower=eq.${q}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ password_hash: newPasswordHash }),
      });
      return { ok: true };
    },

    async listUserSaves(userId) {
      const q = encodeURIComponent(userId);
      const rows = await sbRequest(
        `pm_saves?user_id=eq.${q}&select=slot_id,hash,summary&order=updated_at.desc`
      );
      if (!Array.isArray(rows)) return [];
      return rows
        .filter((r) => r && r.summary)
        .map((r) => ({
          slotId: r.slot_id,
          ...r.summary,
          hash: r.hash,
        }));
    },

    async getUserSave(userId, slotId) {
      const u = encodeURIComponent(userId);
      const s = encodeURIComponent(slotId);
      const rows = await sbRequest(
        `pm_saves?user_id=eq.${u}&slot_id=eq.${s}&select=hash,summary,payload&limit=1`
      );
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row) return null;
      return {
        hash: row.hash,
        summary: row.summary,
        payload: row.payload,
      };
    },

    async putUserSave(userId, slotId, record) {
      await sbRequest('pm_saves?on_conflict=user_id,slot_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          user_id: userId,
          slot_id: slotId,
          hash: record.hash,
          summary: record.summary,
          payload: record.payload,
          updated_at: Date.now(),
        }),
      });
    },

    async deleteUserSave(userId, slotId) {
      const u = encodeURIComponent(userId);
      const s = encodeURIComponent(slotId);
      await sbRequest(`pm_saves?user_id=eq.${u}&slot_id=eq.${s}`, {
        method: 'DELETE',
        headers: { Prefer: 'return=minimal' },
      });
    },

    async getLeaderboard(limit = 50) {
      const rows = await sbRequest(
        `pm_leaderboard?select=user_id,username,manager_name,club_name,season_year,trophies_count,manager_reputation,score,updated_at&order=score.desc&limit=${limit}`
      );
      if (!Array.isArray(rows)) return [];
      return rows.map((r) => ({
        userId: r.user_id,
        username: r.username,
        managerName: r.manager_name,
        clubName: r.club_name,
        seasonYear: Number(r.season_year),
        trophiesCount: Number(r.trophies_count),
        managerReputation: Number(r.manager_reputation),
        score: Number(r.score),
        updatedAt: Number(r.updated_at),
      }));
    },

    async upsertLeaderboardEntry(entry) {
      await sbRequest('pm_leaderboard?on_conflict=user_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          user_id: entry.userId,
          username: entry.username,
          manager_name: entry.managerName,
          club_name: entry.clubName,
          season_year: entry.seasonYear,
          trophies_count: entry.trophiesCount,
          manager_reputation: entry.managerReputation,
          score: entry.score,
          updated_at: entry.updatedAt,
        }),
      });
      return this.getLeaderboard(50);
    },
  };
}

export function createStorageAdapter({ dataDir, supabaseUrl, supabaseServiceKey, fetchImpl } = {}) {
  if (supabaseUrl && supabaseServiceKey) {
    return createSupabaseStorage(supabaseUrl, supabaseServiceKey, fetchImpl);
  }
  return createLocalDiskStorage(dataDir);
}
