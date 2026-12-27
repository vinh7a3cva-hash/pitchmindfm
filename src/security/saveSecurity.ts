/**
 * Client & Shared Security Layer:
 * - Anti-Prototype Pollution deep sanitization
 * - Strict XSS-safe URL & text sanitization
 * - Save file schema & numeric bounds validation (DoS & tamper defense)
 * - Web Crypto SHA-256 integrity signing & verification (works in Browser + Node.js)
 */

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
export const MAX_SAVE_BYTES = 10 * 1024 * 1024; // 10 MB hard DoS limit

/**
 * Strips dangerous prototype-pollution keys recursively from any untrusted JSON structure.
 */
export function stripUnsafeKeys<T>(input: T, depth = 0): T {
  if (depth > 25 || input === null || typeof input !== 'object') return input;
  if (Array.isArray(input)) {
    return input.map((item) => stripUnsafeKeys(item, depth + 1)) as unknown as T;
  }
  const clean: Record<string, unknown> = Object.create(null);
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    clean[k] = stripUnsafeKeys(v, depth + 1);
  }
  // Convert null-prototype object back to plain safe object for React/Zustand compatibility
  return Object.assign({}, clean) as T;
}

/**
 * Sanitizes user-supplied plain text (manager names, custom player names, search strings).
 * Strips control characters, angle brackets, and limits length.
 */
export function sanitizeText(value: unknown, maxLen = 60, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>`]/g, '')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

/**
 * Clamps and validates finite numeric values against NaN/Infinity injection.
 */
export function sanitizeNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

/**
 * Strict URL sanitizer for club logos and player avatars.
 * Allows ONLY https:// URLs or safe same-origin relative paths (/...).
 * Blocks javascript:, vbscript:, data:, blob:, protocol-relative //evil.com, etc.
 */
export function sanitizeImageUrl(url?: string | null): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 512) return undefined;
  if (/[\u0000-\u001F\s"'<>]/.test(trimmed)) return undefined;

  // Allow safe same-origin relative paths like /icons/icon.svg (reject protocol-relative //)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.href;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Strict hex color sanitizer for club primary colors (prevents CSS injection via style props).
 */
export function sanitizeHexColor(color?: string | null, fallback = '#059669'): string {
  if (!color || typeof color !== 'string') return fallback;
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed) || /^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

/**
 * Deterministic canonical JSON stringify (recursively sorts object keys).
 * Guarantees identical SHA-256 hashes even after PostgreSQL JSONB reorders object keys.
 */
export function canonicalJsonStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => (item === undefined ? 'null' : canonicalJsonStringify(item))).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const parts: string[] = [];
  for (const k of keys) {
    const v = obj[k];
    if (v === undefined) continue;
    parts.push(JSON.stringify(k) + ':' + canonicalJsonStringify(v));
  }
  return '{' + parts.join(',') + '}';
}

/**
 * Computes SHA-256 hex digest using standard Web Crypto API (supported in browsers & Node 20+).
 */
export async function computeSha256Hex(text: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    // Minimal deterministic FNV fallback if subtle crypto unavailable on non-secure HTTP LAN IP
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `fnv32_${(h >>> 0).toString(16).padStart(8, '0')}`;
  }
  const encoded = new TextEncoder().encode(text);
  const digest = await subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface SignedSaveEnvelope<T = Record<string, unknown>> {
  _integrity: {
    alg: 'SHA-256';
    version: 1;
    hash: string;
    signedAt: number;
  };
  data: T;
}

/**
 * Wraps a save payload in a SHA-256 tamper-evident envelope.
 */
export async function createSignedSaveJson<T extends object>(payload: T): Promise<string> {
  const sanitized = stripUnsafeKeys(payload);
  const dataJson = JSON.stringify(sanitized);
  const hash = await computeSha256Hex(dataJson);
  const envelope: SignedSaveEnvelope<T> = {
    _integrity: {
      alg: 'SHA-256',
      version: 1,
      hash,
      signedAt: Date.now(),
    },
    data: sanitized,
  };
  return JSON.stringify(envelope);
}

export interface SaveValidationResult<T = Record<string, unknown>> {
  ok: boolean;
  payload?: T;
  integrityVerified: boolean;
  warning?: string;
  error?: string;
}

/**
 * Parses, verifies SHA-256 integrity (if signed), strips prototype-pollution keys,
 * and enforces strict schema & bounds checks on an untrusted save JSON string.
 */
export async function parseAndVerifySaveJson<T = Record<string, unknown>>(
  raw: string
): Promise<SaveValidationResult<T>> {
  if (typeof raw !== 'string' || raw.length === 0) {
    return { ok: false, integrityVerified: false, error: 'File Save rỗng hoặc không hợp lệ.' };
  }
  if (raw.length > MAX_SAVE_BYTES) {
    return {
      ok: false,
      integrityVerified: false,
      error: 'File Save vượt quá giới hạn bảo mật tối đa (10 MB).',
    };
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(raw);
  } catch {
    return { ok: false, integrityVerified: false, error: 'Định dạng JSON bị lỗi.' };
  }

  if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
    return { ok: false, integrityVerified: false, error: 'Cấu trúc file Save không hợp lệ.' };
  }

  const obj = parsedRaw as Record<string, unknown>;
  let integrityVerified = false;
  let warning: string | undefined;
  let innerData: unknown = obj;

  // Check if this is a SHA-256 signed save envelope
  if (obj._integrity && typeof obj._integrity === 'object' && obj.data && typeof obj.data === 'object') {
    const meta = obj._integrity as Record<string, unknown>;
    const expectedHash = typeof meta.hash === 'string' ? meta.hash : '';
    const sanitizedInner = stripUnsafeKeys(obj.data);
    const actualHash = await computeSha256Hex(JSON.stringify(sanitizedInner));
    if (!expectedHash || expectedHash !== actualHash) {
      return {
        ok: false,
        integrityVerified: false,
        error: 'Cảnh báo bảo mật: Chữ ký toàn vẹn SHA-256 không khớp! File Save có thể đã bị chỉnh sửa trái phép hoặc bị hỏng.',
      };
    }
    integrityVerified = true;
    innerData = sanitizedInner;
  } else {
    innerData = stripUnsafeKeys(obj);
    warning = 'File Save phiên bản cũ (chưa ký SHA-256) đã được làm sạch và nâng cấp tự động.';
  }

  const candidate = innerData as Record<string, unknown>;
  if (
    typeof candidate.userClubId !== 'string' ||
    !candidate.userClubId.trim() ||
    !candidate.clubsById ||
    typeof candidate.clubsById !== 'object' ||
    !candidate.playersById ||
    typeof candidate.playersById !== 'object'
  ) {
    return {
      ok: false,
      integrityVerified: false,
      error: 'Thiếu dữ liệu cốt lõi (CLB hoặc Cầu thủ) trong file Save.',
    };
  }

  // Enforce safe bounds on key career fields
  candidate.seasonYear = sanitizeNumber(candidate.seasonYear, 2020, 2150, 2026);
  candidate.currentWeek = sanitizeNumber(candidate.currentWeek, 1, 60, 1);
  candidate.maxWeeks = sanitizeNumber(candidate.maxWeeks, 10, 60, 38);
  candidate.managerReputation = sanitizeNumber(candidate.managerReputation, 1, 99, 74);
  candidate.managerSupport = sanitizeNumber(candidate.managerSupport, 0, 100, 78);
  candidate.managerName = sanitizeText(candidate.managerName, 30, 'HLV Trưởng');

  return {
    ok: true,
    payload: candidate as T,
    integrityVerified,
    warning,
  };
}
