import {
  changeCloudPassword,
  checkBackendHealth,
  deleteCloudSave,
  downloadCloudSave,
  getCurrentUser,
  listCloudSaves,
  loginAccount,
  logoutAccount,
  registerAccount,
  uploadCloudSave,
  wakeBackendIfRemote,
  type CloudSlotSummary,
} from './backendClient';
import type { SaveSlotId } from '../store/persistence';

export interface AccountProfile {
  userId: string;
  username: string;
  mode: 'cloud' | 'local';
}

interface LocalAccountRecord {
  userId: string;
  username: string;
  saltHex: string;
  hashHex: string;
  createdAt: number;
}

const LOCAL_ACCOUNTS_KEY = 'pitchmind_local_accounts_v1';
const LOCAL_SESSION_KEY = 'pitchmind_local_session_v1';
const VALID_USERNAME_RE = /^[a-zA-Z0-9_.-]{3,24}$/;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(Math.floor(hex.length / 2));
  const out = new Uint8Array(buf);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function deriveLocalPasswordHash(password: string, saltHex: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    // Minimal deterministic fallback if crypto.subtle unavailable on insecure LAN HTTP
    let h = 2166136261;
    const raw = `${saltHex}:${password}`;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `fnv_${(h >>> 0).toString(16).padStart(8, '0')}`;
  }
  const keyMat = await subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMat,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

function readLocalAccounts(): Record<string, LocalAccountRecord> {
  try {
    const raw = window.localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalAccounts(accounts: Record<string, LocalAccountRecord>): void {
  try {
    window.localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore quota error
  }
}

function saveLocalSession(user: { userId: string; username: string } | null): void {
  try {
    if (!user) window.localStorage.removeItem(LOCAL_SESSION_KEY);
    else window.localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(user));
  } catch {
    // ignore
  }
}

function readLocalSession(): { userId: string; username: string } | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.userId === 'string' && typeof parsed.username === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function restoreAccountSession(): Promise<{
  backendOnline: boolean;
  account: AccountProfile | null;
}> {
  wakeBackendIfRemote();
  const health = await checkBackendHealth();
  if (health.online) {
    const cloudUser = await getCurrentUser();
    if (cloudUser) {
      return {
        backendOnline: true,
        account: { userId: cloudUser.userId, username: cloudUser.username, mode: 'cloud' },
      };
    }
    return { backendOnline: true, account: null };
  }

  // Static / offline mode fallback: restore local browser account session
  const local = readLocalSession();
  return {
    backendOnline: false,
    account: local ? { userId: local.userId, username: local.username, mode: 'local' } : null,
  };
}

export async function registerWithAccount(
  usernameInput: string,
  password: string
): Promise<{ ok: boolean; account?: AccountProfile; error?: string }> {
  const username = usernameInput.trim();
  if (!VALID_USERNAME_RE.test(username)) {
    return { ok: false, error: 'Tên tài khoản phải dài 3–24 ký tự (chữ cái, số, _, ., -).' };
  }
  if (password.length < 8 || password.length > 128) {
    return { ok: false, error: 'Mật khẩu phải dài tối thiểu 8 ký tự.' };
  }

  const health = await checkBackendHealth();
  if (health.online) {
    const res = await registerAccount(username, password);
    if (!res.ok || !res.user) return { ok: false, error: res.error ?? 'Đăng ký thất bại.' };
    return {
      ok: true,
      account: { userId: res.user.userId, username: res.user.username, mode: 'cloud' },
    };
  }

  // Local PBKDF2-SHA256 Account Vault (when hosted on static web without backend)
  const accounts = readLocalAccounts();
  const key = username.toLowerCase();
  if (accounts[key]) {
    return { ok: false, error: 'Tên tài khoản đã tồn tại trên trình duyệt này.' };
  }
  const saltBytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(saltBytes);
  const saltHex = bytesToHex(saltBytes);
  const hashHex = await deriveLocalPasswordHash(password, saltHex);
  const userId =
    globalThis.crypto?.randomUUID?.() ?? `loc_${Date.now()}_${saltHex.slice(0, 8)}`;

  accounts[key] = { userId, username, saltHex, hashHex, createdAt: Date.now() };
  writeLocalAccounts(accounts);
  saveLocalSession({ userId, username });
  return { ok: true, account: { userId, username, mode: 'local' } };
}

export async function loginWithAccount(
  usernameInput: string,
  password: string
): Promise<{ ok: boolean; account?: AccountProfile; error?: string }> {
  const username = usernameInput.trim();
  if (!username || !password) {
    return { ok: false, error: 'Vui lòng nhập đầy đủ tên tài khoản và mật khẩu.' };
  }

  const health = await checkBackendHealth();
  if (health.online) {
    const res = await loginAccount(username, password);
    if (!res.ok || !res.user) return { ok: false, error: res.error ?? 'Sai tài khoản hoặc mật khẩu.' };
    return {
      ok: true,
      account: { userId: res.user.userId, username: res.user.username, mode: 'cloud' },
    };
  }

  const accounts = readLocalAccounts();
  const rec = accounts[username.toLowerCase()];
  if (!rec) {
    return { ok: false, error: 'Sai tên tài khoản hoặc mật khẩu.' };
  }
  const candidateHash = await deriveLocalPasswordHash(password, rec.saltHex);
  if (candidateHash !== rec.hashHex) {
    return { ok: false, error: 'Sai tên tài khoản hoặc mật khẩu.' };
  }
  saveLocalSession({ userId: rec.userId, username: rec.username });
  return { ok: true, account: { userId: rec.userId, username: rec.username, mode: 'local' } };
}

export async function logoutFromAccount(account: AccountProfile | null): Promise<void> {
  if (account?.mode === 'cloud') {
    await logoutAccount();
  }
  saveLocalSession(null);
}

export async function fetchCloudSlotList(account: AccountProfile | null): Promise<CloudSlotSummary[]> {
  if (!account || account.mode !== 'cloud') return [];
  return listCloudSaves();
}

export async function syncSlotToCloudIfOnline(
  account: AccountProfile | null,
  slotId: SaveSlotId,
  payload: unknown
): Promise<boolean> {
  if (!account || account.mode !== 'cloud') return false;
  const res = await uploadCloudSave(slotId, payload);
  return res.ok;
}

export async function fetchSlotFromCloudIfOnline(
  account: AccountProfile | null,
  slotId: SaveSlotId
): Promise<unknown | null> {
  if (!account || account.mode !== 'cloud') return null;
  const res = await downloadCloudSave(slotId);
  return res.ok ? res.payload ?? null : null;
}

export async function changeAccountPassword(
  account: AccountProfile | null,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  if (!account) return { ok: false, error: 'Bạn chưa đăng nhập.' };
  if (newPassword.length < 8 || newPassword.length > 128) {
    return { ok: false, error: 'Mật khẩu mới phải dài tối thiểu 8 ký tự.' };
  }
  if (account.mode === 'cloud') {
    return changeCloudPassword(currentPassword, newPassword);
  }
  const accounts = readLocalAccounts();
  const key = account.username.toLowerCase();
  const rec = accounts[key];
  if (!rec) return { ok: false, error: 'Không tìm thấy tài khoản cục bộ.' };
  const candidateHash = await deriveLocalPasswordHash(currentPassword, rec.saltHex);
  if (candidateHash !== rec.hashHex) {
    return { ok: false, error: 'Mật khẩu hiện tại không chính xác.' };
  }
  const saltBytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(saltBytes);
  const saltHex = bytesToHex(saltBytes);
  const hashHex = await deriveLocalPasswordHash(newPassword, saltHex);
  accounts[key] = { ...rec, saltHex, hashHex };
  writeLocalAccounts(accounts);
  return { ok: true };
}

export async function deleteSlotOnCloudIfOnline(
  account: AccountProfile | null,
  slotId: SaveSlotId
): Promise<void> {
  if (!account || account.mode !== 'cloud') return;
  await deleteCloudSave(slotId).catch(() => false);
}
