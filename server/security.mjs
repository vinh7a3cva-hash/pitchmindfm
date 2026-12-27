import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const PBKDF2_ITERS = 120_000;
const PBKDF2_KEYLEN = 64;
const PBKDF2_DIGEST = 'sha512';
export const VALID_SLOT_RE = /^slot_[1-5]$/;
export const VALID_USERNAME_RE = /^[a-zA-Z0-9_.-]{3,24}$/;

export function stripUnsafeKeys(input, depth = 0) {
  if (depth > 25 || input === null || typeof input !== 'object') return input;
  if (Array.isArray(input)) {
    return input.map((item) => stripUnsafeKeys(item, depth + 1));
  }
  const clean = Object.create(null);
  for (const [k, v] of Object.entries(input)) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    clean[k] = stripUnsafeKeys(v, depth + 1);
  }
  return Object.assign({}, clean);
}

export function sanitizePlainText(val, maxLen = 40, fallback = '') {
  if (typeof val !== 'string') return fallback;
  const out = val
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>`]/g, '')
    .trim()
    .slice(0, maxLen);
  return out || fallback;
}

export function sha256Hex(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * Deterministic canonical JSON stringify (sorts object keys recursively).
 * Required because PostgreSQL JSONB reorders object keys on storage.
 */
export function canonicalJsonStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => (item === undefined ? 'null' : canonicalJsonStringify(item))).join(',') + ']';
  }
  const keys = Object.keys(value).sort();
  const parts = [];
  for (const k of keys) {
    const v = value[k];
    if (v === undefined) continue;
    parts.push(JSON.stringify(k) + ':' + canonicalJsonStringify(v));
  }
  return '{' + parts.join(',') + '}';
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .pbkdf2Sync(password, salt, PBKDF2_ITERS, PBKDF2_KEYLEN, PBKDF2_DIGEST)
    .toString('hex');
  return `pbkdf2$${PBKDF2_ITERS}$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iters = Number(parts[1]);
  const salt = parts[2];
  const expectedHex = parts[3];
  if (!Number.isInteger(iters) || iters < 10_000 || !salt || !expectedHex) return false;
  const actualBuf = crypto.pbkdf2Sync(password, salt, iters, expectedHex.length / 2, PBKDF2_DIGEST);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function signSessionToken(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token, secret) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = stripUnsafeKeys(JSON.parse(Buffer.from(body, 'base64url').toString('utf8')));
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    if (typeof parsed.userId !== 'string' || typeof parsed.username !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function timingSafeStringEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function parseCookies(cookieHeader) {
  const out = Object.create(null);
  if (typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key && !FORBIDDEN_KEYS.has(key)) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function buildSessionCookie(token, isSecure, clear = false) {
  const name = isSecure ? '__Host-pm_session' : 'pm_session';
  const attrs = [
    `${name}=${clear ? '' : encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    isSecure ? 'SameSite=None' : 'SameSite=Lax',
    clear ? 'Max-Age=0' : 'Max-Age=604800',
  ];
  if (isSecure) {
    attrs.push('Secure');
    attrs.push('Partitioned');
  }
  return attrs.join('; ');
}

export function createRateLimiter({ windowMs, maxRequests }) {
  const buckets = new Map();
  return {
    check(key) {
      const now = Date.now();
      let arr = buckets.get(key);
      if (!arr) {
        arr = [];
        buckets.set(key, arr);
      }
      // Prune expired timestamps
      while (arr.length > 0 && now - arr[0] > windowMs) {
        arr.shift();
      }
      if (arr.length >= maxRequests) {
        const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - arr[0])) / 1000));
        return { allowed: false, retryAfterSec };
      }
      arr.push(now);
      // Guard against memory bloat from thousands of random IPs
      if (buckets.size > 5000) {
        const firstKey = buckets.keys().next().value;
        if (firstKey) buckets.delete(firstKey);
      }
      return { allowed: true, retryAfterSec: 0 };
    },
  };
}

export function applySecurityHeaders(res, origin, allowedOrigins) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
  );
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Origin, Sec-Fetch-Dest, Sec-Fetch-Mode, Sec-Fetch-Site');

  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token, Authorization');
  }
}

export function isFetchMetadataAllowed(req, allowedOrigins) {
  const site = req.headers['sec-fetch-site'];
  if (!site) return true; // Non-browser / legacy client fallback
  if (site === 'same-origin' || site === 'same-site' || site === 'none') return true;
  // Allow standard top-level GET browser navigation (e.g. clicking / or /api/health link)
  if (
    site === 'cross-site' &&
    req.method === 'GET' &&
    req.headers['sec-fetch-mode'] === 'navigate' &&
    !['object', 'embed'].includes(String(req.headers['sec-fetch-dest'] ?? ''))
  ) {
    return true;
  }
  // Explicitly allow cross-origin API calls ONLY from strictly allowlisted frontend origins
  const origin = req.headers.origin;
  if (origin && allowedOrigins.has(origin)) return true;
  return false;
}

export async function readJsonBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      total += chunk.length;
      if (total > maxBytes) {
        aborted = true;
        reject(Object.assign(new Error('PAYLOAD_TOO_LARGE'), { statusCode: 413 }));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (aborted) return;
      if (total === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(stripUnsafeKeys(parsed));
      } catch {
        reject(Object.assign(new Error('INVALID_JSON'), { statusCode: 400 }));
      }
    });

    req.on('error', () => {
      if (!aborted) reject(Object.assign(new Error('STREAM_ERROR'), { statusCode: 400 }));
    });
  });
}

export async function loadOrCreateSecret(dataDir, envSecret) {
  if (envSecret && envSecret.length >= 32) return envSecret;
  await fs.mkdir(dataDir, { recursive: true });
  const keyPath = path.join(dataDir, '.secret.key');
  try {
    const existing = (await fs.readFile(keyPath, 'utf8')).trim();
    if (existing.length >= 32) return existing;
  } catch {
    // create fresh secret below
  }
  const fresh = crypto.randomBytes(48).toString('hex');
  await fs.writeFile(keyPath, fresh, { mode: 0o600 });
  return fresh;
}

export async function appendAuditLog(dataDir, entry) {
  try {
    await fs.mkdir(dataDir, { recursive: true });
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      ...entry,
    });
    await fs.appendFile(path.join(dataDir, 'audit.log'), `${line}\n`, 'utf8');
  } catch {
    // non-fatal audit write error
  }
}

export function resolveSafeSavePath(dataDir, userId, slotId) {
  if (!/^[a-f0-9-]{8,64}$/.test(userId) || !VALID_SLOT_RE.test(slotId)) {
    throw new Error('INVALID_PATH_COMPONENT');
  }
  const baseDir = path.resolve(dataDir, 'saves', userId);
  const fullPath = path.resolve(baseDir, `${slotId}.json`);
  if (!fullPath.startsWith(baseDir + path.sep)) {
    throw new Error('PATH_TRAVERSAL_BLOCKED');
  }
  return { baseDir, fullPath };
}
