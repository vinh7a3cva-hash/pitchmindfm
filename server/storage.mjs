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
  const pvpFile = path.join(dataDir, 'pvp_squads.json');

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

    async listPvpSquads(limit = 30) {
      const list = await readJsonFile(pvpFile, []);
      const arr = Array.isArray(list) ? list : [];
      arr.sort((a, b) => (b.elo ?? 1000) - (a.elo ?? 1000) || (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
      return arr.slice(0, limit);
    },

    async upsertPvpSquad(record) {
      const list = await readJsonFile(pvpFile, []);
      const arr = Array.isArray(list) ? list : [];
      const existing = arr.find((x) => x.userId === record.userId);
      const merged = {
        ...record,
        elo: existing?.elo ?? 1000,
        wins: existing?.wins ?? 0,
        draws: existing?.draws ?? 0,
        losses: existing?.losses ?? 0,
        updatedAt: Date.now(),
      };
      const next = [merged, ...arr.filter((x) => x.userId !== record.userId)];
      await atomicWriteJson(pvpFile, next);
      return merged;
    },

    async recordPvpResult(challengerUserId, opponentUserId, challengerGoals, opponentGoals) {
      const list = await readJsonFile(pvpFile, []);
      const arr = Array.isArray(list) ? list : [];
      const ch = arr.find((x) => x.userId === challengerUserId);
      const op = arr.find((x) => x.userId === opponentUserId);
      const chElo = ch?.elo ?? 1000;
      const opElo = op?.elo ?? 1000;
      const expectedCh = 1 / (1 + Math.pow(10, (opElo - chElo) / 400));
      const actualCh = challengerGoals > opponentGoals ? 1 : challengerGoals === opponentGoals ? 0.5 : 0;
      const delta = Math.round(32 * (actualCh - expectedCh));
      if (ch) {
        ch.elo = Math.max(400, chElo + delta);
        if (actualCh === 1) ch.wins = (ch.wins ?? 0) + 1;
        else if (actualCh === 0.5) ch.draws = (ch.draws ?? 0) + 1;
        else ch.losses = (ch.losses ?? 0) + 1;
        ch.updatedAt = Date.now();
      }
      if (op && opponentUserId !== challengerUserId) {
        op.elo = Math.max(400, opElo - delta);
        if (actualCh === 0) op.wins = (op.wins ?? 0) + 1;
        else if (actualCh === 0.5) op.draws = (op.draws ?? 0) + 1;
        else op.losses = (op.losses ?? 0) + 1;
      }
      await atomicWriteJson(pvpFile, arr);
      return { delta, newElo: ch?.elo ?? chElo + delta };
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

    async listPvpSquads(limit = 30) {
      try {
        const rows = await sbRequest(
          `pm_pvp_squads?select=user_id,username,manager_name,club_id,club_name,formation_id,style_id,avg_ovr,elo,wins,draws,losses,tactics,updated_at&order=elo.desc&limit=${limit}`
        );
        if (!Array.isArray(rows)) return [];
        return rows.map((r) => ({
          userId: r.user_id,
          username: r.username,
          managerName: r.manager_name,
          clubId: r.club_id,
          clubName: r.club_name,
          formationId: r.formation_id,
          styleId: r.style_id,
          avgOvr: Number(r.avg_ovr),
          elo: Number(r.elo),
          wins: Number(r.wins),
          draws: Number(r.draws),
          losses: Number(r.losses),
          tactics: r.tactics,
          updatedAt: Number(r.updated_at),
        }));
      } catch {
        return [];
      }
    },

    async upsertPvpSquad(record) {
      const existingRows = await sbRequest(
        `pm_pvp_squads?user_id=eq.${encodeURIComponent(record.userId)}&select=elo,wins,draws,losses&limit=1`
      ).catch(() => []);
      const ex = Array.isArray(existingRows) ? existingRows[0] : null;
      const merged = {
        ...record,
        elo: ex ? Number(ex.elo) : 1000,
        wins: ex ? Number(ex.wins) : 0,
        draws: ex ? Number(ex.draws) : 0,
        losses: ex ? Number(ex.losses) : 0,
        updatedAt: Date.now(),
      };
      await sbRequest('pm_pvp_squads?on_conflict=user_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          user_id: merged.userId,
          username: merged.username,
          manager_name: merged.managerName,
          club_id: merged.clubId,
          club_name: merged.clubName,
          formation_id: merged.formationId,
          style_id: merged.styleId,
          avg_ovr: merged.avgOvr,
          elo: merged.elo,
          wins: merged.wins,
          draws: merged.draws,
          losses: merged.losses,
          tactics: merged.tactics,
          updated_at: merged.updatedAt,
        }),
      });
      return merged;
    },

    async recordPvpResult(challengerUserId, opponentUserId, challengerGoals, opponentGoals) {
      const fetchRow = async (uid) => {
        const rows = await sbRequest(
          `pm_pvp_squads?user_id=eq.${encodeURIComponent(uid)}&select=user_id,elo,wins,draws,losses&limit=1`
        ).catch(() => []);
        return Array.isArray(rows) ? rows[0] : null;
      };
      const ch = await fetchRow(challengerUserId);
      const op = opponentUserId ? await fetchRow(opponentUserId) : null;
      const chElo = ch ? Number(ch.elo) : 1000;
      const opElo = op ? Number(op.elo) : 1000;
      const expectedCh = 1 / (1 + Math.pow(10, (opElo - chElo) / 400));
      const actualCh = challengerGoals > opponentGoals ? 1 : challengerGoals === opponentGoals ? 0.5 : 0;
      const delta = Math.round(32 * (actualCh - expectedCh));
      const newElo = Math.max(400, chElo + delta);

      if (ch) {
        await sbRequest(`pm_pvp_squads?user_id=eq.${encodeURIComponent(challengerUserId)}`, {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            elo: newElo,
            wins: Number(ch.wins) + (actualCh === 1 ? 1 : 0),
            draws: Number(ch.draws) + (actualCh === 0.5 ? 1 : 0),
            losses: Number(ch.losses) + (actualCh === 0 ? 1 : 0),
            updated_at: Date.now(),
          }),
        });
      }
      if (op && opponentUserId !== challengerUserId) {
        await sbRequest(`pm_pvp_squads?user_id=eq.${encodeURIComponent(opponentUserId)}`, {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            elo: Math.max(400, opElo - delta),
            wins: Number(op.wins) + (actualCh === 0 ? 1 : 0),
            draws: Number(op.draws) + (actualCh === 0.5 ? 1 : 0),
            losses: Number(op.losses) + (actualCh === 1 ? 1 : 0),
          }),
        });
      }
      return { delta, newElo };
    },
  };
}

export function createStorageAdapter({ dataDir, supabaseUrl, supabaseServiceKey, fetchImpl } = {}) {
  if (supabaseUrl && supabaseServiceKey) {
    return createSupabaseStorage(supabaseUrl, supabaseServiceKey, fetchImpl);
  }
  return createLocalDiskStorage(dataDir);
}
