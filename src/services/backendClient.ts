import { computeSha256Hex } from '../security/saveSecurity';
import type { SaveSlotId } from '../store/persistence';

const API_BASE =
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_URL) ||
  'http://127.0.0.1:8787';

let cachedCsrfToken = '';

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

const IS_REMOTE_API = API_BASE.startsWith('https://');

async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = IS_REMOTE_API ? 25000 : 5000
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
  const res = await apiFetch<{ status: string; security?: Record<string, unknown> }>(
    '/api/health',
    {},
    IS_REMOTE_API ? 12000 : 1500
  );
  return { online: res.ok && res.data?.status === 'ok', security: res.data?.security };
}

export async function getCurrentUser(): Promise<CloudUser | null> {
  const res = await apiFetch<{ user: CloudUser; csrfToken: string }>(
    '/api/auth/me',
    {},
    IS_REMOTE_API ? 12000 : 2500
  );
  if (res.ok && res.data) {
    cachedCsrfToken = res.data.csrfToken;
    return res.data.user;
  }
  return null;
}

export async function registerAccount(
  username: string,
  password: string
): Promise<{ ok: boolean; user?: CloudUser; error?: string }> {
  const res = await apiFetch<{ user: CloudUser; csrfToken: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  if (res.ok && res.data) {
    cachedCsrfToken = res.data.csrfToken;
    return { ok: true, user: res.data.user };
  }
  return { ok: false, error: res.error };
}

export async function loginAccount(
  username: string,
  password: string
): Promise<{ ok: boolean; user?: CloudUser; error?: string }> {
  const res = await apiFetch<{ user: CloudUser; csrfToken: string }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  if (res.ok && res.data) {
    cachedCsrfToken = res.data.csrfToken;
    return { ok: true, user: res.data.user };
  }
  return { ok: false, error: res.error };
}

export async function logoutAccount(): Promise<void> {
  await apiFetch('/api/auth/logout', { method: 'POST' });
  cachedCsrfToken = '';
}

export async function listCloudSaves(): Promise<CloudSlotSummary[]> {
  const res = await apiFetch<{ slots: CloudSlotSummary[] }>('/api/saves');
  return res.ok && res.data ? res.data.slots : [];
}

export async function uploadCloudSave(
  slotId: SaveSlotId,
  payload: unknown
): Promise<{ ok: boolean; hash?: string; error?: string }> {
  const clientHash = await computeSha256Hex(JSON.stringify(payload));
  const res = await apiFetch<{ ok: boolean; hash: string }>(`/api/saves/${slotId}`, {
    method: 'PUT',
    body: JSON.stringify({ payload, clientHash }),
  }, 15000);
  return res.ok && res.data ? { ok: true, hash: res.data.hash } : { ok: false, error: res.error };
}

export async function downloadCloudSave(
  slotId: SaveSlotId
): Promise<{ ok: boolean; payload?: unknown; hash?: string; error?: string }> {
  const res = await apiFetch<{ payload: unknown; hash: string }>(`/api/saves/${slotId}`, {}, 15000);
  if (!res.ok || !res.data) return { ok: false, error: res.error };
  const verifyHash = await computeSha256Hex(JSON.stringify(res.data.payload));
  if (res.data.hash && verifyHash.length === 64 && verifyHash !== res.data.hash) {
    return { ok: false, error: 'Cảnh báo: Chữ ký SHA-256 tải về từ Cloud không khớp!' };
  }
  return { ok: true, payload: res.data.payload, hash: res.data.hash };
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
