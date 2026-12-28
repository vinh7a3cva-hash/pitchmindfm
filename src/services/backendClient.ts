import { canonicalJsonStringify, computeSha256Hex } from '../security/saveSecurity';
import type { SaveSlotId } from '../store/persistence';

const API_BASE =
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_URL) ||
  'http://127.0.0.1:8787';

const SESSION_BEARER_KEY = 'pm_cloud_bearer_v1';
let cachedCsrfToken = '';
let cachedSessionToken = '';

function loadSessionToken(): string {
  if (cachedSessionToken) return cachedSessionToken;
  try {
    cachedSessionToken =
      window.localStorage.getItem(SESSION_BEARER_KEY) ??
      window.sessionStorage.getItem(SESSION_BEARER_KEY) ??
      '';
  } catch {
    cachedSessionToken = '';
  }
  return cachedSessionToken;
}

function saveSessionToken(token: string): void {
  cachedSessionToken = token;
  try {
    if (!token) {
      window.localStorage.removeItem(SESSION_BEARER_KEY);
      window.sessionStorage.removeItem(SESSION_BEARER_KEY);
    } else {
      window.localStorage.setItem(SESSION_BEARER_KEY, token);
      window.sessionStorage.setItem(SESSION_BEARER_KEY, token);
    }
  } catch {
    // ignore storage restrictions
  }
}

export interface CloudUser {
  userId: string;
  username: string;
}

export interface CloudSlotSummary {
  slotId: SaveSlotId;
  clubId: string;
  clubName: string;
  managerName: string;
  seasonYear: number;
  currentWeek: number;
  savedAt: number;
  hash: string;
}

export interface LeaderboardEntry {
  userId: string;
  username: string;
  managerName: string;
  clubName: string;
  seasonYear: number;
  trophiesCount: number;
  managerReputation: number;
  score: number;
  updatedAt: number;
}

export interface PvpSquadEntry {
  userId: string;
  username: string;
  managerName: string;
  clubId: string;
  clubName: string;
  formationId: string;
  styleId: string;
  avgOvr: number;
  elo: number;
  wins: number;
  draws: number;
  losses: number;
  tactics: unknown;
  updatedAt: number;
  isAiBoss?: boolean;
}

const IS_REMOTE_API = API_BASE.startsWith('https://');

let warmUpSent = false;
/** Silently nudges Render Free Tier awake as soon as the app opens. */
export function wakeBackendIfRemote(): void {
  if (!IS_REMOTE_API || warmUpSent) return;
  warmUpSent = true;
  void fetch(`${API_BASE}/api/health`, { mode: 'cors' }).catch(() => {});
}

async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = IS_REMOTE_API ? 40000 : 5000
): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = {
      ...(init.headers as Record<string, string> | undefined),
    };
    if (init.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const bearer = loadSessionToken();
    if (bearer && !headers['Authorization']) {
      headers['Authorization'] = `Bearer ${bearer}`;
    }
    if (cachedCsrfToken && init.method && !['GET', 'HEAD', 'OPTIONS'].includes(init.method)) {
      headers['X-CSRF-Token'] = cachedCsrfToken;
    }

    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      credentials: 'include',
      signal: controller.signal,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: typeof json?.error === 'string' ? json.error : `Lỗi HTTP ${res.status}`,
      };
    }
    return { ok: true, status: res.status, data: json as T };
  } catch {
    return { ok: false, status: 0, error: 'Backend Cloud chưa khởi chạy (đang ở chế độ Offline).' };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function checkBackendHealth(): Promise<{ online: boolean; security?: Record<string, unknown> }> {
  const maxAttempts = IS_REMOTE_API ? 5 : 1;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const res = await apiFetch<{ status: string; security?: Record<string, unknown> }>(
      '/api/health',
      {},
      IS_REMOTE_API ? 16000 : 1500
    );
    if (res.ok && res.data?.status === 'ok') {
      return { online: true, security: res.data.security };
    }
    // Retry automatically while Render Free Tier is booting (status 0 / 502 / 503 / 504)
    if (IS_REMOTE_API && (res.status === 0 || res.status >= 500) && attempt < maxAttempts - 1) {
      await new Promise((r) => setTimeout(r, 3000));
      continue;
    }
    break;
  }
  return { online: false };
}

export async function getCurrentUser(): Promise<CloudUser | null> {
  const maxAttempts = IS_REMOTE_API ? 3 : 1;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const res = await apiFetch<{ user: CloudUser; csrfToken: string; sessionToken?: string }>(
      '/api/auth/me',
      {},
      IS_REMOTE_API ? 16000 : 2500
    );
    if (res.ok && res.data) {
      cachedCsrfToken = res.data.csrfToken;
      if (res.data.sessionToken) saveSessionToken(res.data.sessionToken);
      return res.data.user;
    }
    if (res.status === 401 || res.status === 403) return null;
    if (IS_REMOTE_API && (res.status === 0 || res.status >= 500) && attempt < maxAttempts - 1) {
      await new Promise((r) => setTimeout(r, 2500));
      continue;
    }
    break;
  }
  return null;
}

export async function registerAccount(
  username: string,
  password: string
): Promise<{ ok: boolean; user?: CloudUser; error?: string }> {
  const res = await apiFetch<{ user: CloudUser; csrfToken: string; sessionToken?: string }>(
    '/api/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }
  );
  if (res.ok && res.data) {
    cachedCsrfToken = res.data.csrfToken;
    if (res.data.sessionToken) saveSessionToken(res.data.sessionToken);
    return { ok: true, user: res.data.user };
  }
  return { ok: false, error: res.error };
}

export async function loginAccount(
  username: string,
  password: string
): Promise<{ ok: boolean; user?: CloudUser; error?: string }> {
  const res = await apiFetch<{ user: CloudUser; csrfToken: string; sessionToken?: string }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }
  );
  if (res.ok && res.data) {
    cachedCsrfToken = res.data.csrfToken;
    if (res.data.sessionToken) saveSessionToken(res.data.sessionToken);
    return { ok: true, user: res.data.user };
  }
  return { ok: false, error: res.error };
}

export async function changeCloudPassword(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const res = await apiFetch<{ ok: boolean; csrfToken?: string; sessionToken?: string }>(
    '/api/auth/change-password',
    {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }
  );
  if (res.ok && res.data) {
    if (res.data.csrfToken) cachedCsrfToken = res.data.csrfToken;
    if (res.data.sessionToken) saveSessionToken(res.data.sessionToken);
    return { ok: true };
  }
  return { ok: false, error: res.error ?? 'Đổi mật khẩu thất bại.' };
}

export async function logoutAccount(): Promise<void> {
  await apiFetch('/api/auth/logout', { method: 'POST' });
  cachedCsrfToken = '';
  saveSessionToken('');
}

export async function listCloudSaves(): Promise<CloudSlotSummary[]> {
  const maxAttempts = IS_REMOTE_API ? 3 : 1;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const res = await apiFetch<{ slots: CloudSlotSummary[] }>(
      '/api/saves',
      {},
      IS_REMOTE_API ? 16000 : 5000
    );
    if (res.ok && res.data) return res.data.slots;
    if (res.status === 401 || res.status === 403) return [];
    if (IS_REMOTE_API && (res.status === 0 || res.status >= 500) && attempt < maxAttempts - 1) {
      await new Promise((r) => setTimeout(r, 2500));
      continue;
    }
    break;
  }
  return [];
}

export async function uploadCloudSave(
  slotId: SaveSlotId,
  payload: unknown
): Promise<{ ok: boolean; hash?: string; error?: string }> {
  const clientHash = await computeSha256Hex(canonicalJsonStringify(payload));
  const res = await apiFetch<{ ok: boolean; hash: string }>(
    `/api/saves/${slotId}`,
    {
      method: 'PUT',
      body: JSON.stringify({ payload, clientHash }),
    },
    25000
  );
  return res.ok && res.data ? { ok: true, hash: res.data.hash } : { ok: false, error: res.error };
}

export async function downloadCloudSave(
  slotId: SaveSlotId
): Promise<{ ok: boolean; payload?: unknown; hash?: string; error?: string }> {
  const res = await apiFetch<{ payload: unknown; hash: string }>(`/api/saves/${slotId}`, {}, 25000);
  if (!res.ok || !res.data) return { ok: false, error: res.error };
  const verifyCanonical = await computeSha256Hex(canonicalJsonStringify(res.data.payload));
  const verifyRaw = await computeSha256Hex(JSON.stringify(res.data.payload));
  if (
    res.data.hash &&
    verifyCanonical.length === 64 &&
    verifyCanonical !== res.data.hash &&
    verifyRaw !== res.data.hash
  ) {
    return { ok: false, error: 'Cảnh báo: Chữ ký kiểm tra tải về từ Cloud không khớp!' };
  }
  return { ok: true, payload: res.data.payload, hash: res.data.hash };
}

export async function deleteCloudSave(slotId: SaveSlotId): Promise<boolean> {
  const res = await apiFetch<{ ok: boolean }>(`/api/saves/${slotId}`, { method: 'DELETE' });
  return res.ok;
}

export async function getLeaderboard(): Promise<LeaderboardEntry[]> {
  const res = await apiFetch<{ entries: LeaderboardEntry[] }>('/api/leaderboard');
  return res.ok && res.data ? res.data.entries : [];
}

export async function submitLeaderboard(input: {
  managerName: string;
  clubName: string;
  seasonYear: number;
  trophiesCount: number;
  managerReputation: number;
}): Promise<{ ok: boolean; entries?: LeaderboardEntry[]; error?: string }> {
  const res = await apiFetch<{ ok: boolean; entries: LeaderboardEntry[] }>('/api/leaderboard', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.ok && res.data ? { ok: true, entries: res.data.entries } : { ok: false, error: res.error };
}

export async function listPvpSquads(): Promise<PvpSquadEntry[]> {
  const res = await apiFetch<{ squads: PvpSquadEntry[] }>('/api/pvp/squads');
  return res.ok && res.data ? res.data.squads : [];
}

export async function publishPvpSquad(input: {
  managerName: string;
  clubId: string;
  clubName: string;
  formationId: string;
  styleId: string;
  avgOvr: number;
  tactics: unknown;
}): Promise<{ ok: boolean; squad?: PvpSquadEntry; squads?: PvpSquadEntry[]; error?: string }> {
  const res = await apiFetch<{ ok: boolean; squad: PvpSquadEntry; squads: PvpSquadEntry[] }>(
    '/api/pvp/squad',
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  return res.ok && res.data
    ? { ok: true, squad: res.data.squad, squads: res.data.squads }
    : { ok: false, error: res.error };
}

export async function submitPvpResult(input: {
  opponentUserId: string;
  challengerGoals: number;
  opponentGoals: number;
}): Promise<{ ok: boolean; delta?: number; newElo?: number; squads?: PvpSquadEntry[]; error?: string }> {
  const res = await apiFetch<{ ok: boolean; delta: number; newElo: number; squads: PvpSquadEntry[] }>(
    '/api/pvp/result',
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  return res.ok && res.data
    ? { ok: true, delta: res.data.delta, newElo: res.data.newElo, squads: res.data.squads }
    : { ok: false, error: res.error };
}

export interface LivePvpRoomPlayer {
  userId: string;
  username: string;
  managerName: string;
  clubId: string;
  clubName: string;
  formationId: string;
  styleId: string;
  avgOvr: number;
  tactics: unknown;
}

export interface LivePvpRoom {
  code: string;
  status: 'waiting' | 'ready';
  createdAt: number;
  host: LivePvpRoomPlayer;
  guest: LivePvpRoomPlayer | null;
}

export async function createLivePvpRoom(input: {
  managerName: string;
  clubId: string;
  clubName: string;
  formationId: string;
  styleId: string;
  avgOvr: number;
  tactics: unknown;
}): Promise<{ ok: boolean; room?: LivePvpRoom; error?: string }> {
  const res = await apiFetch<{ ok: boolean; room: LivePvpRoom }>('/api/pvp/rooms', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.ok && res.data ? { ok: true, room: res.data.room } : { ok: false, error: res.error };
}

export async function joinLivePvpRoom(
  code: string,
  input: {
    managerName: string;
    clubId: string;
    clubName: string;
    formationId: string;
    styleId: string;
    avgOvr: number;
    tactics: unknown;
  }
): Promise<{ ok: boolean; room?: LivePvpRoom; error?: string }> {
  const cleanCode = code.trim().toUpperCase();
  const res = await apiFetch<{ ok: boolean; room: LivePvpRoom }>(
    `/api/pvp/rooms/${encodeURIComponent(cleanCode)}/join`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  return res.ok && res.data ? { ok: true, room: res.data.room } : { ok: false, error: res.error };
}

export async function getLivePvpRoom(
  code: string
): Promise<{ ok: boolean; room?: LivePvpRoom; error?: string }> {
  const cleanCode = code.trim().toUpperCase();
  const res = await apiFetch<{ ok: boolean; room: LivePvpRoom }>(
    `/api/pvp/rooms/${encodeURIComponent(cleanCode)}`
  );
  return res.ok && res.data ? { ok: true, room: res.data.room } : { ok: false, error: res.error };
}
