import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';

import {
  createSignedSaveJson,
  parseAndVerifySaveJson,
  sanitizeHexColor,
  sanitizeImageUrl,
  sanitizeNumber,
  sanitizeText,
  stripUnsafeKeys,
} from '../src/security/saveSecurity.ts';
import {
  canonicalJsonStringify,
  hashPassword,
  resolveSafeSavePath,
  sha256Hex,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from '../server/security.mjs';
import { createAppServer } from '../server/index.mjs';
import { createSupabaseStorage } from '../server/storage.mjs';
import { hydrateSavePayload, serializeCompactSave } from '../src/store/saveHelpers.ts';
import type { Club, Player } from '../src/types/game.ts';

test('Client Security: blocks Prototype Pollution, XSS URLs, and CSS Color Injection', () => {
  const malicious = JSON.parse('{"name":"Safe","__proto__":{"polluted":true},"nested":{"constructor":{"prototype":{"x":1}}}}');
  const clean = stripUnsafeKeys(malicious);
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(clean, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(clean.nested, 'constructor'), false);

  // Strict URL sanitizer
  assert.equal(sanitizeImageUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeImageUrl('data:text/html,<script>alert(1)</script>'), undefined);
  assert.equal(sanitizeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), undefined);
  assert.equal(sanitizeImageUrl('//evil.example.com/steal.png'), undefined);
  assert.equal(sanitizeImageUrl('http://insecure.example.com/a.png'), undefined);
  assert.equal(sanitizeImageUrl('/icons/icon.svg'), '/icons/icon.svg');
  assert.equal(
    sanitizeImageUrl('https://cdn.sofifa.net/players/231/747/26_120.png'),
    'https://cdn.sofifa.net/players/231/747/26_120.png'
  );

  // Strict Hex color & text/number sanitizers
  assert.equal(sanitizeHexColor('#10b981'), '#10b981');
  assert.equal(sanitizeHexColor('red; background-image: url(evil)'), '#059669');
  assert.equal(sanitizeText('<script>HLV</script>\u0000', 20), 'scriptHLV/script');
  assert.equal(sanitizeNumber(Infinity, 1, 99, 50), 50);
  assert.equal(sanitizeNumber(999, 1, 99, 50), 99);
});

test('Client Security: SHA-256 Signed Save detects tampering immediately', async () => {
  const payload = {
    userClubId: 'club_rm',
    activeLeagueId: 'lg_laliga_ea_sports',
    seasonYear: 2026,
    currentWeek: 5,
    maxWeeks: 38,
    managerName: 'HLV Minh',
    clubsById: { club_rm: { id: 'club_rm', name: 'Real Madrid', transferBudgetEur: 120_000_000 } },
    playersById: { p1: { id: 'p1', name: 'Kylian Mbappé' } },
  };

  const signedJson = await createSignedSaveJson(payload);
  const validRes = await parseAndVerifySaveJson(signedJson);
  assert.equal(validRes.ok, true);
  assert.equal(validRes.integrityVerified, true);

  // Tamper with transfer budget inside the signed JSON!
  const tamperedJson = signedJson.replace('120000000', '999999999');
  const tamperRes = await parseAndVerifySaveJson(tamperedJson);
  assert.equal(tamperRes.ok, false);
  assert.equal(tamperRes.integrityVerified, false);
  assert.ok(tamperRes.error?.includes('SHA-256'));
});

test('Server Crypto: PBKDF2-SHA512 password, HMAC-SHA256 tokens & Path Traversal block', () => {
  const hash = hashPassword('SuperStrongPass!2026');
  assert.equal(verifyPassword('SuperStrongPass!2026', hash), true);
  assert.equal(verifyPassword('WrongPass!2026', hash), false);

  const secret = 'test-secret-key-at-least-32-characters-long-12345';
  const token = signSessionToken(
    { userId: 'u-123', username: 'coach', csrf: 'abc', exp: Date.now() + 60_000 },
    secret
  );
  const verified = verifySessionToken(token, secret);
  assert.ok(verified);
  assert.equal(verified.username, 'coach');

  // Forged signature rejected
  assert.equal(verifySessionToken(`${token}tampered`, secret), null);
  assert.equal(verifySessionToken(token, 'different-secret-key-at-least-32-chars!!'), null);

  // Path traversal blocked
  assert.throws(() => resolveSafeSavePath('/tmp/data', '../../../etc', 'slot_1'));
  assert.throws(() => resolveSafeSavePath('/tmp/data', '12345678-aaaa', '../evil'));
});

test('Backend API Integration: Auth, Security Headers, CSRF, Fetch Metadata, Cloud Save, Anti-Cheat & Rate Limit', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pitchmind-sec-test-'));
  const server = await createAppServer({
    dataDir: tmpDir,
    isSecureCookie: false,
    authMaxRequests: 4, // low cap to verify 429 rate limiting quickly
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Health & Security Headers
    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('cache-control'), 'no-store');
    assert.ok(healthRes.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"));

    // 2. Fetch Metadata blocks malicious cross-site requests BEFORE auth
    const evilCrossSite = await fetch(`${base}/api/saves`, {
      headers: {
        'Sec-Fetch-Site': 'cross-site',
        Origin: 'https://evil-attacker.example',
      },
    });
    assert.equal(evilCrossSite.status, 403);

    // 3. Register Manager Account -> HttpOnly Cookie + CSRF Token
    const regRes = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'coach_vinh', password: 'StrongPassword2026!' }),
    });
    assert.equal(regRes.status, 201);
    const setCookie = regRes.headers.get('set-cookie') ?? '';
    assert.ok(setCookie.includes('HttpOnly'));
    assert.ok(setCookie.includes('SameSite=Lax'));
    const cookiePair = setCookie.split(';')[0];
    const regJson = (await regRes.json()) as { csrfToken: string; user: { username: string } };
    assert.equal(regJson.user.username, 'coach_vinh');
    assert.ok(regJson.csrfToken.length >= 32);

    // 4. CSRF Protection blocks PUT without X-CSRF-Token
    const samplePayload = {
      userClubId: 'club_1',
      seasonYear: 2026,
      currentWeek: 3,
      managerName: 'Coach Vinh',
      clubsById: { club_1: { id: 'club_1', name: 'Arsenal' } },
      playersById: { p1: { id: 'p1', name: 'Saka' } },
    };
    const noCsrfRes = await fetch(`${base}/api/saves/slot_1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookiePair },
      body: JSON.stringify({ payload: samplePayload }),
    });
    assert.equal(noCsrfRes.status, 403);

    // 5. Upload Cloud Save WITH CSRF + canonical SHA-256 verification (JSONB key-order invariant!)
    const clientHash = sha256Hex(canonicalJsonStringify(samplePayload));
    const putOk = await fetch(`${base}/api/saves/slot_1`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        'X-CSRF-Token': regJson.csrfToken,
      },
      body: JSON.stringify({ payload: samplePayload, clientHash }),
    });
    assert.equal(putOk.status, 200);

    // Tampered hash rejected
    const putBadHash = await fetch(`${base}/api/saves/slot_1`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        'X-CSRF-Token': regJson.csrfToken,
      },
      body: JSON.stringify({ payload: samplePayload, clientHash: '0'.repeat(64) }),
    });
    assert.equal(putBadHash.status, 400);

    // Download Cloud Save back
    const getSave = await fetch(`${base}/api/saves/slot_1`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal(getSave.status, 200);
    const saveJson = (await getSave.json()) as { hash: string; summary: { clubName: string } };
    assert.equal(saveJson.hash, clientHash);
    assert.equal(saveJson.summary.clubName, 'Arsenal');

    // 6. Anti-Cheat Leaderboard blocks impossible reputation (999)
    const cheatRes = await fetch(`${base}/api/leaderboard`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        'X-CSRF-Token': regJson.csrfToken,
      },
      body: JSON.stringify({
        managerName: 'Hacker',
        clubName: 'Arsenal',
        seasonYear: 2026,
        trophiesCount: 1,
        managerReputation: 999,
      }),
    });
    assert.equal(cheatRes.status, 400);

    const legitLb = await fetch(`${base}/api/leaderboard`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        'X-CSRF-Token': regJson.csrfToken,
      },
      body: JSON.stringify({
        managerName: 'Coach Vinh',
        clubName: 'Arsenal',
        seasonYear: 2027,
        trophiesCount: 2,
        managerReputation: 91,
      }),
    });
    assert.equal(legitLb.status, 200);

    // 7. Brute-force Login Rate Limiting -> 429 Too Many Requests
    let got429 = false;
    for (let i = 0; i < 6; i++) {
      const r = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'coach_vinh', password: 'wrongpassword' }),
      });
      if (r.status === 429) {
        got429 = true;
        assert.ok(Number(r.headers.get('retry-after')) >= 1);
        break;
      }
    }
    assert.equal(got429, true, 'Login brute force should trigger 429 rate limit');

    // 8. Logout emits Clear-Site-Data header
    const logoutRes = await fetch(`${base}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookiePair },
    });
    assert.equal(logoutRes.status, 200);
    assert.ok(logoutRes.headers.get('clear-site-data')?.includes('"cookies"'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Supabase Storage Adapter sends authenticated REST queries and maps rows cleanly', async () => {
  const calls: { url: string; method: string; headers: Record<string, string>; body?: string }[] = [];
  const fakeFetch = async (url: string, init: RequestInit = {}) => {
    calls.push({
      url,
      method: init.method ?? 'GET',
      headers: (init.headers ?? {}) as Record<string, string>,
      body: typeof init.body === 'string' ? init.body : undefined,
    });
    if (url.includes('/rest/v1/pm_users?')) {
      return new Response(
        JSON.stringify([
          {
            user_id: 'u-sb-1',
            username: 'CoachSB',
            password_hash: 'pbkdf2$120000$aa$bb',
            created_at: 1700000000000,
          },
        ]),
        { status: 200 }
      );
    }
    if (url.includes('/rest/v1/pm_saves?') && (init.method ?? 'GET') === 'GET') {
      return new Response(
        JSON.stringify([
          {
            slot_id: 'slot_1',
            hash: 'abc123',
            summary: { clubId: 'c1', clubName: 'Real Madrid', managerName: 'CoachSB', seasonYear: 2026, currentWeek: 4, savedAt: 1700000001000 },
          },
        ]),
        { status: 200 }
      );
    }
    return new Response('', { status: 201 });
  };

  // 1. Legacy 3-part JWT service_role key sends BOTH apikey + Authorization: Bearer
  const sb = createSupabaseStorage('https://demo.supabase.co', 'eyJhbGci.eyJyb2xl.c2ln', fakeFetch);
  assert.equal(sb.mode, 'supabase');

  const user = await sb.getUserByLowerUsername('coachsb');
  assert.ok(user);
  assert.equal(user.userId, 'u-sb-1');
  assert.equal(calls[0].headers.Authorization, 'Bearer eyJhbGci.eyJyb2xl.c2ln');
  assert.equal(calls[0].headers.apikey, 'eyJhbGci.eyJyb2xl.c2ln');

  // 2. Modern sb_secret_... key sends apikey ONLY (no invalid Bearer JWT header)
  const sbModern = createSupabaseStorage('https://demo.supabase.co', 'sb_secret_demo123456', fakeFetch);
  await sbModern.getUserByLowerUsername('coachsb');
  assert.equal(calls[1].headers.apikey, 'sb_secret_demo123456');
  assert.equal(calls[1].headers.Authorization, undefined);

  await sb.putUserSave('u-sb-1', 'slot_1', {
    hash: 'abc123',
    summary: { clubName: 'Real Madrid' },
    payload: { userClubId: 'c1' },
  });
  assert.ok(calls[2].url.includes('on_conflict=user_id,slot_id'));

  const saves = await sb.listUserSaves('u-sb-1');
  assert.equal(saves.length, 1);
  assert.equal(saves[0].clubName, 'Real Madrid');
});

test('Compact Delta Save shrinks payload massively and hydrates with 100% fidelity', () => {
  const baseClubs: Record<string, Club> = {
    c1: {
      id: 'c1',
      name: 'Manchester United',
      leagueId: 'pl',
      leagueName: 'Premier League',
      reputation: 88,
      avgOvrTop11: 82,
      balanceEur: 120_000_000,
      transferBudgetEur: 80_000_000,
      wageBudgetWeeklyEur: 3_500_000,
      stadiumName: 'Old Trafford',
      stadiumSeats: 74000,
      logoUrl: 'https://example.com/mu.png',
    } as Club,
  };
  const basePlayers: Record<string, Player> = {};
  for (let i = 0; i < 500; i++) {
    basePlayers[`p${i}`] = {
      id: `p${i}`,
      name: `Player ${i}`,
      age: 24,
      nation: 'England',
      clubId: 'c1',
      clubName: 'Manchester United',
      leagueId: 'pl',
      position: 'CM',
      positionGroup: 'MID',
      ca: 78,
      pa: 82,
      marketValueEur: 15_000_000,
      weeklyWageEur: 60_000,
      stamina: 100,
      morale: 78,
      goals: 0,
      assists: 0,
      appearances: 0,
      recentRatings: [],
      traits: ['Box-to-Box'],
      attributes: { passing: 80, vision: 78, tackling: 75, stamina: 82 },
    } as unknown as Player;
  }

  const currentPlayers: Record<string, Player> = structuredClone(basePlayers);
  // Modify only 2 players + add 1 newgen
  currentPlayers['p0'].goals = 14;
  currentPlayers['p0'].morale = 92;
  currentPlayers['p1'].clubId = 'c2';
  currentPlayers['newgen_1'] = {
    ...basePlayers['p0'],
    id: 'newgen_1',
    name: 'Academy Star',
    age: 17,
    ca: 68,
    pa: 91,
  };

  const fullPayload = { userClubId: 'c1', clubsById: baseClubs, playersById: currentPlayers };
  const compact = serializeCompactSave(fullPayload, basePlayers);

  const fullLen = JSON.stringify(fullPayload).length;
  const compactLen = JSON.stringify(compact).length;
  assert.equal(compact.formatVersion, 2);
  assert.equal(Object.keys(compact.playerDeltas).length, 2);
  assert.equal(Object.keys(compact.customPlayers).length, 1);
  assert.ok(compactLen < fullLen * 0.1, `Expected >90% reduction, got ${compactLen} vs ${fullLen}`);

  const hydrated = hydrateSavePayload(compact, baseClubs, basePlayers);
  assert.equal(Object.keys(hydrated.playersById).length, 501);
  assert.equal(hydrated.playersById['p0'].goals, 14);
  assert.equal(hydrated.playersById['p0'].morale, 92);
  assert.equal(hydrated.playersById['p1'].clubId, 'c2');
  assert.equal(hydrated.playersById['p250'].name, 'Player 250');
  assert.equal(hydrated.playersById['newgen_1'].name, 'Academy Star');
});

test('Cross-Browser Bearer Auth, Compact Delta Cloud Save & Change Password work end-to-end', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pm-bearer-'));
  const server = await createAppServer({ dataDir: tmpDir, isSecureCookie: false });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;

  try {
    // Browser 1 registers and gets Bearer sessionToken (no cookies sent in subsequent requests!)
    const regRes = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'acevinh_test', password: 'InitialPassword123!' }),
    });
    assert.equal(regRes.status, 201);
    const reg = (await regRes.json()) as { csrfToken: string; sessionToken: string };
    assert.ok(reg.sessionToken && reg.sessionToken.includes('.'));

    // Browser 1 uploads a v2 Compact Delta Save using Authorization: Bearer ONLY
    const compactPayload = {
      formatVersion: 2,
      userClubId: 'club_mu',
      clubsById: { club_mu: { id: 'club_mu', name: 'Manchester United' } },
      playerDeltas: { p1: { morale: 90, goals: 5 } },
      customPlayers: {},
      seasonYear: 2026,
      currentWeek: 3,
      managerName: 'acevinh_test',
    };
    const putRes = await fetch(`${base}/api/saves/slot_1`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${reg.sessionToken}`,
        'X-CSRF-Token': reg.csrfToken,
      },
      body: JSON.stringify({ payload: compactPayload }),
    });
    assert.equal(putRes.status, 200);

    // Browser 2 logs in fresh (zero cookies from Browser 1) and sees Ô #1 immediately!
    const login2Res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'acevinh_test', password: 'InitialPassword123!' }),
    });
    assert.equal(login2Res.status, 200);
    const login2 = (await login2Res.json()) as { csrfToken: string; sessionToken: string };

    const listRes = await fetch(`${base}/api/saves`, {
      headers: { Authorization: `Bearer ${login2.sessionToken}` },
    });
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as { slots: { slotId: string; clubName: string }[] };
    assert.equal(listJson.slots.length, 1);
    assert.equal(listJson.slots[0].clubName, 'Manchester United');

    // Change Password: wrong current password rejected (401)
    const badChpw = await fetch(`${base}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${login2.sessionToken}`,
        'X-CSRF-Token': login2.csrfToken,
      },
      body: JSON.stringify({ currentPassword: 'WrongPassword!', newPassword: 'NewStrongPassword99!' }),
    });
    assert.equal(badChpw.status, 401);

    // Change Password: valid current password succeeds (200) and new password logs in!
    const okChpw = await fetch(`${base}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${login2.sessionToken}`,
        'X-CSRF-Token': login2.csrfToken,
      },
      body: JSON.stringify({ currentPassword: 'InitialPassword123!', newPassword: 'NewStrongPassword99!' }),
    });
    assert.equal(okChpw.status, 200);

    const loginNewRes = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'acevinh_test', password: 'NewStrongPassword99!' }),
    });
    assert.equal(loginNewRes.status, 200);

    // Online PvP Tactical Arena: publish squad, list squads, submit match result & verify ELO update
    const pubRes = await fetch(`${base}/api/pvp/squad`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${login2.sessionToken}`,
        'X-CSRF-Token': login2.csrfToken,
      },
      body: JSON.stringify({
        managerName: 'Coach Vinh',
        clubId: 'club_mu',
        clubName: 'Manchester United',
        formationId: '4-3-3 DM Wide',
        styleId: 'gegenpress',
        avgOvr: 84,
        tactics: { formationId: '4-3-3 DM Wide', startingXI: [] },
      }),
    });
    assert.equal(pubRes.status, 200);

    const pvpListRes = await fetch(`${base}/api/pvp/squads`);
    assert.equal(pvpListRes.status, 200);
    const pvpList = (await pvpListRes.json()) as { squads: { clubName: string; elo: number }[] };
    assert.equal(pvpList.squads.length, 1);
    assert.equal(pvpList.squads[0].elo, 1000);

    // Anti-cheat rejects impossible PvP score (99 goals)
    const badPvp = await fetch(`${base}/api/pvp/result`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${login2.sessionToken}`,
        'X-CSRF-Token': login2.csrfToken,
      },
      body: JSON.stringify({ opponentUserId: 'ai_boss_0', challengerGoals: 99, opponentGoals: 0 }),
    });
    assert.equal(badPvp.status, 400);

    // Legit PvP win increases ELO > 1000
    const okPvp = await fetch(`${base}/api/pvp/result`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${login2.sessionToken}`,
        'X-CSRF-Token': login2.csrfToken,
      },
      body: JSON.stringify({ opponentUserId: 'ai_boss_0', challengerGoals: 2, opponentGoals: 1 }),
    });
    assert.equal(okPvp.status, 200);
    const okPvpJson = (await okPvp.json()) as { newElo: number; delta: number };
    assert.ok(okPvpJson.newElo > 1000 && okPvpJson.delta > 0);

    // Live PvP Invite Room: create 6-char room code -> friend joins -> poll returns ready!
    const createRoomRes = await fetch(`${base}/api/pvp/rooms`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${login2.sessionToken}`,
        'X-CSRF-Token': login2.csrfToken,
      },
      body: JSON.stringify({
        managerName: 'Host Vinh',
        clubId: 'club_mu',
        clubName: 'Manchester United',
        formationId: '4-3-3 DM Wide',
        styleId: 'gegenpress',
        avgOvr: 83,
        tactics: { formationId: '4-3-3 DM Wide', startingXI: [] },
      }),
    });
    assert.equal(createRoomRes.status, 201);
    const createdRoom = (await createRoomRes.json()) as { room: { code: string; status: string } };
    assert.match(createdRoom.room.code, /^PM-[A-Z0-9]{4}$/);
    assert.equal(createdRoom.room.status, 'waiting');

    const joinRoomRes = await fetch(`${base}/api/pvp/rooms/${createdRoom.room.code}/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${login2.sessionToken}`,
        'X-CSRF-Token': login2.csrfToken,
      },
      body: JSON.stringify({
        managerName: 'Friend FC',
        clubId: 'club_rm',
        clubName: 'Real Madrid',
        formationId: '4-2-3-1 Wide',
        styleId: 'tiki_taka',
        avgOvr: 87,
        tactics: { formationId: '4-2-3-1 Wide', startingXI: [] },
      }),
    });
    assert.equal(joinRoomRes.status, 200);
    const joinedRoom = (await joinRoomRes.json()) as { room: { status: string; guest: { clubName: string } } };
    assert.equal(joinedRoom.room.status, 'ready');
    assert.equal(joinedRoom.room.guest.clubName, 'Real Madrid');

    const pollRoomRes = await fetch(`${base}/api/pvp/rooms/${createdRoom.room.code}`);
    assert.equal(pollRoomRes.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
