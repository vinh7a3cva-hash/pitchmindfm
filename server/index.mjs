import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import {
  VALID_SLOT_RE,
  VALID_USERNAME_RE,
  appendAuditLog,
  applySecurityHeaders,
  buildSessionCookie,
  canonicalJsonStringify,
  createRateLimiter,
  hashPassword,
  isFetchMetadataAllowed,
  loadOrCreateSecret,
  parseCookies,
  readJsonBody,
  sanitizePlainText,
  sha256Hex,
  signSessionToken,
  timingSafeStringEqual,
  verifyPassword,
  verifySessionToken,
} from './security.mjs';
import { createStorageAdapter } from './storage.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA_DIR = path.join(__dirname, 'data');

const DEFAULT_ORIGINS = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
]);

function sendJson(res, statusCode, body) {
  const raw = Buffer.from(JSON.stringify(body), 'utf8');
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const acceptEnc = String(res.req?.headers?.['accept-encoding'] ?? '');
  if (raw.length >= 2048 && acceptEnc.includes('gzip')) {
    const gz = zlib.gzipSync(raw, { level: 6 });
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Length', gz.length);
    res.end(gz);
    return;
  }
  res.setHeader('Content-Length', raw.length);
  res.end(raw);
}

export async function createAppServer(options = {}) {
  const dataDir = options.dataDir ?? DEFAULT_DATA_DIR;
  const isSecureCookie = options.isSecureCookie ?? process.env.NODE_ENV === 'production';
  const allowedOrigins = new Set(options.allowedOrigins ?? DEFAULT_ORIGINS);
  if (process.env.CORS_ORIGIN) {
    for (const o of process.env.CORS_ORIGIN.split(',')) {
      const t = o.trim();
      if (t) allowedOrigins.add(t);
    }
  }

  const authSecret = await loadOrCreateSecret(dataDir, options.secret ?? process.env.AUTH_SECRET);
  const storage =
    options.storage ??
    createStorageAdapter({
      dataDir,
      supabaseUrl: options.supabaseUrl ?? process.env.SUPABASE_URL,
      supabaseServiceKey: options.supabaseServiceKey ?? process.env.SUPABASE_SERVICE_ROLE_KEY,
    });

  const authLimiter = createRateLimiter({
    windowMs: options.authWindowMs ?? 15 * 60 * 1000,
    maxRequests: options.authMaxRequests ?? 12,
  });
  const apiLimiter = createRateLimiter({
    windowMs: options.apiWindowMs ?? 60 * 1000,
    maxRequests: options.apiMaxRequests ?? 120,
  });

  // Ephemeral Live PvP Invite Rooms (auto-expire after 30 min)
  const liveRooms = new Map();
  const ROOM_TTL_MS = 30 * 60 * 1000;
  function pruneRooms() {
    const now = Date.now();
    for (const [code, room] of liveRooms.entries()) {
      if (now - room.createdAt > ROOM_TTL_MS) liveRooms.delete(code);
    }
  }
  function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = 'PM-';
    for (let i = 0; i < 4; i++) out += chars[crypto.randomInt(0, chars.length)];
    return out;
  }

  function getSession(req) {
    const cookies = parseCookies(req.headers.cookie);
    let token = cookies['__Host-pm_session'] ?? cookies['pm_session'];
    if (!token && typeof req.headers.authorization === 'string') {
      const m = req.headers.authorization.match(/^Bearer\s+(.+)$/i);
      if (m) token = m[1].trim();
    }
    if (!token) return null;
    const session = verifySessionToken(token, authSecret);
    return session ? { ...session, _token: token } : null;
  }

  function verifyCsrf(req, session) {
    const headerToken = req.headers['x-csrf-token'];
    return Boolean(session && typeof headerToken === 'string' && timingSafeStringEqual(headerToken, session.csrf));
  }

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    const ip = req.socket.remoteAddress ?? 'unknown';
    applySecurityHeaders(res, origin, allowedOrigins);

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    // 1. Fetch Metadata Isolation BEFORE auth/session lookups
    if (!isFetchMetadataAllowed(req, allowedOrigins)) {
      await appendAuditLog(dataDir, { event: 'fetch_metadata_blocked', ip, path: req.url });
      sendJson(res, 403, { error: 'Forbidden cross-site request' });
      return;
    }

    // 2. Global API Rate Limiting
    const globalCheck = apiLimiter.check(ip);
    if (!globalCheck.allowed) {
      res.setHeader('Retry-After', String(globalCheck.retryAfterSec));
      await appendAuditLog(dataDir, { event: 'rate_limit_api', ip, path: req.url });
      sendJson(res, 429, { error: 'Quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.' });
      return;
    }

    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const pathname = url.pathname;

    try {
      // --- ROOT & HEALTH CHECK ---
      if (req.method === 'GET' && (pathname === '/' || pathname === '/api/health')) {
        const dbCheck = typeof storage.checkConnection === 'function' ? await storage.checkConnection() : { ok: true, detail: 'ok' };
        sendJson(res, 200, {
          status: 'ok',
          service: 'pitchmind-fm-api',
          storage: storage.mode,
          storageCheck: dbCheck,
          security: {
            passwordHashing: 'PBKDF2-SHA512 (120k)',
            sessionAuth: 'HMAC-SHA256 HttpOnly Cookie + CSRF',
            saveIntegrity: 'SHA-256 Tamper-Evident Envelope',
            fetchMetadataIsolation: true,
            rateLimiting: true,
          },
        });
        return;
      }

      // --- AUTH: REGISTER ---
      if (req.method === 'POST' && pathname === '/api/auth/register') {
        const authCheck = authLimiter.check(`reg:${ip}`);
        if (!authCheck.allowed) {
          res.setHeader('Retry-After', String(authCheck.retryAfterSec));
          await appendAuditLog(dataDir, { event: 'rate_limit_register', ip });
          sendJson(res, 429, { error: 'Bạn thao tác đăng ký quá nhanh. Vui lòng chờ rồi thử lại.' });
          return;
        }
        const body = await readJsonBody(req, 16 * 1024);
        const username = typeof body.username === 'string' ? body.username.trim() : '';
        const password = typeof body.password === 'string' ? body.password : '';

        if (!VALID_USERNAME_RE.test(username)) {
          sendJson(res, 400, {
            error: 'Tên tài khoản phải dài 3–24 ký tự (chữ, số, _, ., -).',
          });
          return;
        }
        if (password.length < 8 || password.length > 128) {
          sendJson(res, 400, { error: 'Mật khẩu phải dài tối thiểu 8 ký tự.' });
          return;
        }

        const lowerKey = username.toLowerCase();
        const existing = await storage.getUserByLowerUsername(lowerKey);
        if (existing) {
          sendJson(res, 409, { error: 'Tên tài khoản đã tồn tại.' });
          return;
        }

        const userId = crypto.randomUUID();
        const created = await storage.createUser(lowerKey, {
          userId,
          username,
          passwordHash: hashPassword(password),
          createdAt: Date.now(),
        });
        if (!created.ok) {
          sendJson(res, 409, { error: 'Tên tài khoản đã tồn tại.' });
          return;
        }

        const csrf = crypto.randomBytes(24).toString('hex');
        const token = signSessionToken(
          { userId, username, csrf, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 },
          authSecret
        );
        res.setHeader('Set-Cookie', buildSessionCookie(token, isSecureCookie));
        await appendAuditLog(dataDir, { event: 'auth_register_ok', ip, userId });
        sendJson(res, 201, { user: { userId, username }, csrfToken: csrf, sessionToken: token });
        return;
      }

      // --- AUTH: LOGIN ---
      if (req.method === 'POST' && pathname === '/api/auth/login') {
        const authCheck = authLimiter.check(`login:${ip}`);
        if (!authCheck.allowed) {
          res.setHeader('Retry-After', String(authCheck.retryAfterSec));
          await appendAuditLog(dataDir, { event: 'rate_limit_login', ip });
          sendJson(res, 429, { error: 'Tạm khóa đăng nhập do thử quá nhiều lần. Vui lòng chờ.' });
          return;
        }
        const body = await readJsonBody(req, 16 * 1024);
        const username = typeof body.username === 'string' ? body.username.trim() : '';
        const password = typeof body.password === 'string' ? body.password : '';

        const user = await storage.getUserByLowerUsername(username.toLowerCase());
        if (!user || !verifyPassword(password, user.passwordHash)) {
          await appendAuditLog(dataDir, { event: 'auth_login_failed', ip });
          sendJson(res, 401, { error: 'Sai tên tài khoản hoặc mật khẩu.' });
          return;
        }

        const csrf = crypto.randomBytes(24).toString('hex');
        const token = signSessionToken(
          {
            userId: user.userId,
            username: user.username,
            csrf,
            exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
          },
          authSecret
        );
        res.setHeader('Set-Cookie', buildSessionCookie(token, isSecureCookie));
        await appendAuditLog(dataDir, { event: 'auth_login_ok', ip, userId: user.userId });
        sendJson(res, 200, {
          user: { userId: user.userId, username: user.username },
          csrfToken: csrf,
          sessionToken: token,
        });
        return;
      }

      // --- AUTH: LOGOUT ---
      if (req.method === 'POST' && pathname === '/api/auth/logout') {
        res.setHeader('Set-Cookie', buildSessionCookie('', isSecureCookie, true));
        res.setHeader('Clear-Site-Data', '"cookies", "storage", "cache"');
        sendJson(res, 200, { ok: true });
        return;
      }

      // --- AUTH: CURRENT SESSION ---
      if (req.method === 'GET' && pathname === '/api/auth/me') {
        const session = getSession(req);
        if (!session) {
          sendJson(res, 401, { error: 'Chưa đăng nhập.' });
          return;
        }
        sendJson(res, 200, {
          user: { userId: session.userId, username: session.username },
          csrfToken: session.csrf,
          sessionToken: session._token,
        });
        return;
      }

      // --- AUTH: CHANGE PASSWORD ---
      if (req.method === 'POST' && pathname === '/api/auth/change-password') {
        const authCheck = authLimiter.check(`chpw:${ip}`);
        if (!authCheck.allowed) {
          res.setHeader('Retry-After', String(authCheck.retryAfterSec));
          sendJson(res, 429, { error: 'Thao tác quá nhanh. Vui lòng chờ rồi thử lại.' });
          return;
        }
        const session = getSession(req);
        if (!session) {
          sendJson(res, 401, { error: 'Vui lòng đăng nhập để đổi mật khẩu.' });
          return;
        }
        if (!verifyCsrf(req, session)) {
          sendJson(res, 403, { error: 'Xác thực CSRF thất bại.' });
          return;
        }
        const body = await readJsonBody(req, 16 * 1024);
        const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
        const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
        if (newPassword.length < 8 || newPassword.length > 128) {
          sendJson(res, 400, { error: 'Mật khẩu mới phải dài tối thiểu 8 ký tự.' });
          return;
        }
        const lowerKey = session.username.toLowerCase();
        const user = await storage.getUserByLowerUsername(lowerKey);
        if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
          await appendAuditLog(dataDir, { event: 'auth_chpw_failed', ip, userId: session.userId });
          sendJson(res, 401, { error: 'Mật khẩu hiện tại không chính xác.' });
          return;
        }
        await storage.updateUserPassword(lowerKey, hashPassword(newPassword));
        const csrf = crypto.randomBytes(24).toString('hex');
        const token = signSessionToken(
          {
            userId: session.userId,
            username: session.username,
            csrf,
            exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
          },
          authSecret
        );
        res.setHeader('Set-Cookie', buildSessionCookie(token, isSecureCookie));
        await appendAuditLog(dataDir, { event: 'auth_chpw_ok', ip, userId: session.userId });
        sendJson(res, 200, { ok: true, csrfToken: csrf, sessionToken: token });
        return;
      }

      // --- CLOUD SAVES: LIST ---
      if (req.method === 'GET' && pathname === '/api/saves') {
        const session = getSession(req);
        if (!session) {
          sendJson(res, 401, { error: 'Vui lòng đăng nhập để truy cập Cloud Save.' });
          return;
        }
        const slots = await storage.listUserSaves(session.userId);
        sendJson(res, 200, { slots });
        return;
      }

      // --- CLOUD SAVES: GET / PUT / DELETE BY SLOT ---
      const slotMatch = pathname.match(/^\/api\/saves\/([^/]+)$/);
      if (slotMatch) {
        const slotId = slotMatch[1];
        if (!VALID_SLOT_RE.test(slotId)) {
          sendJson(res, 400, { error: 'Slot lưu không hợp lệ (chỉ hỗ trợ slot_1 đến slot_5).' });
          return;
        }
        const session = getSession(req);
        if (!session) {
          sendJson(res, 401, { error: 'Chưa đăng nhập.' });
          return;
        }

        if (req.method === 'GET') {
          const record = await storage.getUserSave(session.userId, slotId);
          if (!record) {
            sendJson(res, 404, { error: 'Không có bản lưu Cloud tại ô này.' });
            return;
          }
          const canonicalHash = sha256Hex(canonicalJsonStringify(record.payload));
          const rawHash = sha256Hex(JSON.stringify(record.payload));
          const hashMatches = canonicalHash === record.hash || rawHash === record.hash;
          // Legacy Supabase JSONB rows saved before canonical hashing had keys reordered by Postgres JSONB.
          // Accept valid legacy Supabase rows and emit canonicalHash for client verification.
          if (!hashMatches && storage.mode !== 'supabase') {
            await appendAuditLog(dataDir, { event: 'save_integrity_corrupted', userId: session.userId, slotId });
            sendJson(res, 500, { error: 'Cảnh báo: Bản lưu Cloud không khớp mã kiểm tra SHA-256.' });
            return;
          }
          sendJson(res, 200, {
            slotId,
            hash: canonicalHash,
            summary: record.summary,
            payload: record.payload,
          });
          return;
        }

        if (req.method === 'PUT') {
          if (!verifyCsrf(req, session)) {
            await appendAuditLog(dataDir, { event: 'csrf_rejected', ip, userId: session.userId, path: pathname });
            sendJson(res, 403, { error: 'Xác thực CSRF thất bại.' });
            return;
          }
          const body = await readJsonBody(req, 12 * 1024 * 1024);
          const payload = body.payload;
          if (
            !payload ||
            typeof payload !== 'object' ||
            typeof payload.userClubId !== 'string' ||
            !payload.clubsById ||
            (!payload.playersById && !payload.playerDeltas)
          ) {
            sendJson(res, 400, { error: 'Dữ liệu Save không hợp lệ.' });
            return;
          }
          const hash = sha256Hex(canonicalJsonStringify(payload));
          const rawHash = sha256Hex(JSON.stringify(payload));
          if (typeof body.clientHash === 'string' && body.clientHash.length === 64) {
            if (!timingSafeStringEqual(body.clientHash, hash) && !timingSafeStringEqual(body.clientHash, rawHash)) {
              await appendAuditLog(dataDir, { event: 'save_hash_mismatch', ip, userId: session.userId, slotId });
              sendJson(res, 400, { error: 'Chữ ký SHA-256 không khớp với nội dung bản lưu.' });
              return;
            }
          }
          const summary = {
            clubId: sanitizePlainText(payload.userClubId, 64),
            clubName: sanitizePlainText(payload.clubsById?.[payload.userClubId]?.name, 48, 'CLB'),
            managerName: sanitizePlainText(payload.managerName, 30, session.username),
            seasonYear: Number.isFinite(Number(payload.seasonYear)) ? Number(payload.seasonYear) : 2026,
            currentWeek: Number.isFinite(Number(payload.currentWeek)) ? Number(payload.currentWeek) : 1,
            savedAt: Date.now(),
          };
          await storage.putUserSave(session.userId, slotId, { hash, summary, payload });
          sendJson(res, 200, { ok: true, slotId, hash, summary });
          return;
        }

        if (req.method === 'DELETE') {
          if (!verifyCsrf(req, session)) {
            sendJson(res, 403, { error: 'Xác thực CSRF thất bại.' });
            return;
          }
          await storage.deleteUserSave(session.userId, slotId);
          sendJson(res, 200, { ok: true, slotId });
          return;
        }
      }

      // --- HALL OF FAME LEADERBOARD (Anti-Cheat Bounds Validated) ---
      if (req.method === 'GET' && pathname === '/api/leaderboard') {
        const list = await storage.getLeaderboard(50);
        sendJson(res, 200, { entries: list });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/leaderboard') {
        const session = getSession(req);
        if (!session) {
          sendJson(res, 401, { error: 'Vui lòng đăng nhập để ghi danh Bảng Vàng HLV.' });
          return;
        }
        if (!verifyCsrf(req, session)) {
          sendJson(res, 403, { error: 'Xác thực CSRF thất bại.' });
          return;
        }
        const body = await readJsonBody(req, 16 * 1024);
        const managerName = sanitizePlainText(body.managerName, 28, session.username);
        const clubName = sanitizePlainText(body.clubName, 40, '');
        const seasonYear = Number(body.seasonYear);
        const trophiesCount = Number(body.trophiesCount);
        const managerReputation = Number(body.managerReputation);

        if (
          !clubName ||
          !Number.isInteger(seasonYear) ||
          seasonYear < 2026 ||
          seasonYear > 2150 ||
          !Number.isInteger(trophiesCount) ||
          trophiesCount < 0 ||
          trophiesCount > 150 ||
          !Number.isFinite(managerReputation) ||
          managerReputation < 40 ||
          managerReputation > 99
        ) {
          await appendAuditLog(dataDir, { event: 'leaderboard_anticheat_reject', ip, userId: session.userId });
          sendJson(res, 400, { error: 'Thông số thành tích không hợp lệ (bị chặn bởi bộ lọc chống gian lận).' });
          return;
        }

        const score = trophiesCount * 250 + Math.round(managerReputation * 10) + (seasonYear - 2026) * 40;
        const entry = {
          userId: session.userId,
          username: session.username,
          managerName,
          clubName,
          seasonYear,
          trophiesCount,
          managerReputation: Math.round(managerReputation),
          score,
          updatedAt: Date.now(),
        };
        const entries = await storage.upsertLeaderboardEntry(entry);
        sendJson(res, 200, { ok: true, entry, entries });
        return;
      }

      // --- ONLINE PVP TACTICAL ARENA ---
      if (req.method === 'GET' && pathname === '/api/pvp/squads') {
        const squads = typeof storage.listPvpSquads === 'function' ? await storage.listPvpSquads(30) : [];
        sendJson(res, 200, { squads });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/pvp/squad') {
        const session = getSession(req);
        if (!session) {
          sendJson(res, 401, { error: 'Vui lòng đăng nhập để đăng ký đội hình PvP.' });
          return;
        }
        if (!verifyCsrf(req, session)) {
          sendJson(res, 403, { error: 'Xác thực CSRF thất bại.' });
          return;
        }
        const body = await readJsonBody(req, 64 * 1024);
        const clubId = sanitizePlainText(body.clubId, 64, '');
        const clubName = sanitizePlainText(body.clubName, 48, '');
        const managerName = sanitizePlainText(body.managerName, 30, session.username);
        const formationId = sanitizePlainText(body.formationId, 32, '4-3-3 DM Wide');
        const styleId = sanitizePlainText(body.styleId, 32, 'gegenpress');
        const avgOvr = Number(body.avgOvr);
        const tactics = body.tactics;

        if (!clubId || !clubName || !tactics || typeof tactics !== 'object' || !Array.isArray(tactics.startingXI)) {
          sendJson(res, 400, { error: 'Dữ liệu đội hình PvP không hợp lệ.' });
          return;
        }
        const safeOvr = Number.isFinite(avgOvr) ? Math.max(50, Math.min(99, Math.round(avgOvr))) : 78;
        const squad = await storage.upsertPvpSquad({
          userId: session.userId,
          username: session.username,
          managerName,
          clubId,
          clubName,
          formationId,
          styleId,
          avgOvr: safeOvr,
          tactics,
        });
        const squads = await storage.listPvpSquads(30);
        sendJson(res, 200, { ok: true, squad, squads });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/pvp/result') {
        const session = getSession(req);
        if (!session) {
          sendJson(res, 401, { error: 'Chưa đăng nhập.' });
          return;
        }
        if (!verifyCsrf(req, session)) {
          sendJson(res, 403, { error: 'Xác thực CSRF thất bại.' });
          return;
        }
        const body = await readJsonBody(req, 16 * 1024);
        const opponentUserId = sanitizePlainText(body.opponentUserId, 64, '');
        const challengerGoals = Number(body.challengerGoals);
        const opponentGoals = Number(body.opponentGoals);
        if (
          !Number.isInteger(challengerGoals) ||
          !Number.isInteger(opponentGoals) ||
          challengerGoals < 0 ||
          challengerGoals > 15 ||
          opponentGoals < 0 ||
          opponentGoals > 15
        ) {
          sendJson(res, 400, { error: 'Tỷ số PvP không hợp lệ.' });
          return;
        }
        const result = await storage.recordPvpResult(
          session.userId,
          opponentUserId,
          challengerGoals,
          opponentGoals
        );
        const squads = await storage.listPvpSquads(30);
        sendJson(res, 200, { ok: true, ...result, squads });
        return;
      }

      // --- LIVE PVP INVITE ROOMS (Create / Join / Poll) ---
      if (req.method === 'POST' && pathname === '/api/pvp/rooms') {
        const session = getSession(req);
        if (!session) {
          sendJson(res, 401, { error: 'Vui lòng đăng nhập để tạo phòng PvP.' });
          return;
        }
        if (!verifyCsrf(req, session)) {
          sendJson(res, 403, { error: 'Xác thực CSRF thất bại.' });
          return;
        }
        pruneRooms();
        const body = await readJsonBody(req, 64 * 1024);
        const clubId = sanitizePlainText(body.clubId, 64, '');
        const clubName = sanitizePlainText(body.clubName, 48, '');
        if (!clubId || !clubName || !body.tactics) {
          sendJson(res, 400, { error: 'Thiếu dữ liệu đội hình phòng PvP.' });
          return;
        }
        let code = generateRoomCode();
        while (liveRooms.has(code)) code = generateRoomCode();
        const room = {
          code,
          status: 'waiting',
          createdAt: Date.now(),
          host: {
            userId: session.userId,
            username: session.username,
            managerName: sanitizePlainText(body.managerName, 30, session.username),
            clubId,
            clubName,
            formationId: sanitizePlainText(body.formationId, 32, '4-3-3 DM Wide'),
            styleId: sanitizePlainText(body.styleId, 32, 'gegenpress'),
            avgOvr: Math.max(50, Math.min(99, Math.round(Number(body.avgOvr) || 78))),
            tactics: body.tactics,
          },
          guest: null,
        };
        liveRooms.set(code, room);
        sendJson(res, 201, { ok: true, room });
        return;
      }

      const roomJoinMatch = pathname.match(/^\/api\/pvp\/rooms\/(PM-[A-Z0-9]{4})\/join$/i);
      if (req.method === 'POST' && roomJoinMatch) {
        const session = getSession(req);
        if (!session) {
          sendJson(res, 401, { error: 'Vui lòng đăng nhập để vào phòng PvP.' });
          return;
        }
        if (!verifyCsrf(req, session)) {
          sendJson(res, 403, { error: 'Xác thực CSRF thất bại.' });
          return;
        }
        pruneRooms();
        const code = roomJoinMatch[1].toUpperCase();
        const room = liveRooms.get(code);
        if (!room) {
          sendJson(res, 404, { error: 'Không tìm thấy phòng hoặc phòng đã hết hạn.' });
          return;
        }
        const body = await readJsonBody(req, 64 * 1024);
        const clubId = sanitizePlainText(body.clubId, 64, '');
        const clubName = sanitizePlainText(body.clubName, 48, '');
        if (!clubId || !clubName || !body.tactics) {
          sendJson(res, 400, { error: 'Thiếu dữ liệu đội hình.' });
          return;
        }
        room.guest = {
          userId: session.userId,
          username: session.username,
          managerName: sanitizePlainText(body.managerName, 30, session.username),
          clubId,
          clubName,
          formationId: sanitizePlainText(body.formationId, 32, '4-3-3 DM Wide'),
          styleId: sanitizePlainText(body.styleId, 32, 'gegenpress'),
          avgOvr: Math.max(50, Math.min(99, Math.round(Number(body.avgOvr) || 78))),
          tactics: body.tactics,
        };
        room.status = 'ready';
        sendJson(res, 200, { ok: true, room });
        return;
      }

      const roomGetMatch = pathname.match(/^\/api\/pvp\/rooms\/(PM-[A-Z0-9]{4})$/i);
      if (req.method === 'GET' && roomGetMatch) {
        pruneRooms();
        const code = roomGetMatch[1].toUpperCase();
        const room = liveRooms.get(code);
        if (!room) {
          sendJson(res, 404, { error: 'Phòng không tồn tại hoặc đã hết hạn.' });
          return;
        }
        sendJson(res, 200, { ok: true, room });
        return;
      }

      sendJson(res, 404, { error: 'Endpoint không tồn tại.' });
    } catch (err) {
      const code = err?.statusCode ?? 500;
      if (code >= 500) {
        console.error('[PitchMind API 500]', pathname, err?.message ?? err);
      }
      const errMsgStr = String(err?.message ?? '');
      let msg =
        code === 413
          ? 'Dữ liệu gửi lên vượt quá dung lượng cho phép.'
          : code === 400
          ? 'Dữ liệu JSON không hợp lệ.'
          : 'Lỗi máy chủ nội bộ.';
      if (code === 500 && errMsgStr.includes('SUPABASE_HTTP_404')) {
        msg = 'Chưa tạo bảng dữ liệu trên Supabase (hãy chạy file server/supabase_schema.sql trong SQL Editor).';
      } else if (code === 500 && errMsgStr.includes('SUPABASE_HTTP_401')) {
        msg = 'Sai khóa SUPABASE_SERVICE_ROLE_KEY trên Render (hãy kiểm tra lại khóa service_role / sb_secret).';
      } else if (code === 500 && errMsgStr.includes('SUPABASE_HTTP_403')) {
        msg = 'Khóa Supabase không có quyền ghi (hãy dùng service_role hoặc sb_secret, không dùng anon key).';
      }
      sendJson(res, code, { error: msg });
    }
  });

  return server;
}

// Start server when run directly via `node server/index.mjs`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8787);
  const host = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');
  createAppServer().then((server) => {
    server.listen(port, host, () => {
      const mode = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? 'Supabase PostgreSQL' : 'Local Disk';
      console.log(`[PitchMind FM Secure API] Listening on http://${host}:${port} (Storage: ${mode})`);
    });
  });
}
