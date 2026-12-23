import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import api from '../server/api.js';

// In-memory SQLite initialized with server/schema.sql.
const sqlite = new DatabaseSync(':memory:');
sqlite.exec('PRAGMA foreign_keys = ON;');
sqlite.exec(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));

const DB = {
  prepare(sql) {
    const stmt = sqlite.prepare(sql);
    return {
      bind(...params) {
        return {
          async first() { return stmt.get(...params) ?? null; },
          async all() { return { results: stmt.all(...params) }; },
          async run() {
            const info = stmt.run(...params);
            return { meta: { changes: Number(info.changes ?? 0) } };
          },
        };
      },
    };
  },
};

const ORIGIN = 'https://app.example';
const call = (path, { method = 'GET', body, cookie, origin = ORIGIN, extraHeaders = {} } = {}) => {
  const headers = { ...extraHeaders };
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    headers.origin = origin;
  } else if (method !== 'GET' && method !== 'HEAD') {
    headers.origin = origin;
  }
  return api.fetch(new Request(ORIGIN + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  }), { DB });
};

const cookiePair = (res) => {
  const setCookie = res.headers.get('set-cookie') || '';
  assert.match(setCookie, /dayvolt_session=/);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.match(setCookie, /Secure/i);
  return setCookie.split(';')[0];
};

const sampleData = (name) => ({
  tasks: [],
  done: {},
  notes: [],
  goals: [],
  moods: {},
  timer: { minutes: 25, remaining: 1500 },
  profile: { name, onboarded: true },
  systems: [],
});

// 1. Public assets exist & unauthenticated API access returns 401
assert.ok((await readFile(new URL('../public/index.html', import.meta.url), 'utf8')).includes('DAYVOLT'));
assert.ok((await readFile(new URL('../public/style.css', import.meta.url), 'utf8')).includes('--lime'));
assert.ok((await readFile(new URL('../public/app.js', import.meta.url), 'utf8')).includes('BRAND_LOGO'));
assert.deepEqual(await (await call('/api/session')).json(), { authenticated: false, user: null, name: null });
assert.equal((await call('/api/workspace')).status, 401);

// 2. Spoofed legacy identity headers must be ignored
const spoofed = await call('/api/workspace', {
  extraHeaders: {
    'oai-authenticated-user-id': 'admin',
    'oai-authenticated-user-email': 'admin@example.test',
  },
});
assert.equal(spoofed.status, 401);

// 3. Signup validation & CSRF protection
assert.equal((await call('/api/auth/signup', { method: 'POST', body: { name: 'A', email: 'bad', password: 'password123' } })).status, 400);
assert.equal((await call('/api/auth/signup', { method: 'POST', body: { name: 'A', email: 'a@example.com', password: 'short' } })).status, 400);
assert.equal((await call('/api/auth/signup', { method: 'POST', body: { name: '', email: 'a@example.com', password: 'password123' } })).status, 400);
assert.equal((await call('/api/auth/signup', { method: 'POST', origin: 'https://evil.example', body: { name: 'Alice', email: 'alice@example.com', password: 'password123' } })).status, 403);

// 4. Alice signs up
const aliceSignup = await call('/api/auth/signup', {
  method: 'POST',
  body: { name: 'Alice', email: 'Alice@Example.com', password: 'strong-password-1' },
});
assert.equal(aliceSignup.status, 201);
const aliceCookie = cookiePair(aliceSignup);
const aliceInfo = await aliceSignup.json();
assert.equal(aliceInfo.authenticated, true);
assert.equal(aliceInfo.user.email, 'alice@example.com');
assert.equal(aliceInfo.user.name, 'Alice');

// Duplicate email rejected
assert.equal((await call('/api/auth/signup', {
  method: 'POST',
  body: { name: 'Alice2', email: 'alice@example.com', password: 'another-password' },
})).status, 409);

// Password stored as PBKDF2 hash, not plaintext
const storedAlice = sqlite.prepare('SELECT password_hash FROM users WHERE email = ?').get('alice@example.com');
assert.match(storedAlice.password_hash, /^pbkdf2_sha256\$100000\$/);
assert.ok(!storedAlice.password_hash.includes('strong-password-1'));

// 5. Session lookup works with cookie
const aliceSession = await (await call('/api/session', { cookie: aliceCookie })).json();
assert.equal(aliceSession.authenticated, true);
assert.equal(aliceSession.user.id, aliceInfo.user.id);

// 6. Wrong password rejected; right password works (case-insensitive email)
assert.equal((await call('/api/auth/login', {
  method: 'POST',
  body: { email: 'alice@example.com', password: 'wrong-password' },
})).status, 401);
assert.equal((await call('/api/auth/login', {
  method: 'POST',
  body: { email: 'nobody@example.com', password: 'wrong-password' },
})).status, 401);

const aliceLogin = await call('/api/auth/login', {
  method: 'POST',
  body: { email: 'ALICE@example.com', password: 'strong-password-1' },
});
assert.equal(aliceLogin.status, 200);
const aliceCookie2 = cookiePair(aliceLogin);

// 7. Bob signs up and data stays strictly isolated
const bobSignup = await call('/api/auth/signup', {
  method: 'POST',
  body: { name: 'Bob', email: 'bob@example.com', password: 'bob-password-123' },
});
assert.equal(bobSignup.status, 201);
const bobInfo = await bobSignup.json();
const bobCookie = cookiePair(bobSignup);

// Alice saves workspace
assert.deepEqual(await (await call('/api/workspace', { cookie: aliceCookie })).json(), { data: null, revision: 0 });
assert.equal((await call('/api/workspace', { method: 'PUT', origin: 'https://other.example', cookie: aliceCookie, body: { data: sampleData('Alice'), revision: 0 } })).status, 403);
assert.equal((await call('/api/workspace', { method: 'PUT', cookie: aliceCookie, body: { data: sampleData('Alice'), revision: 0 } })).status, 200);

// Bob cannot see Alice's workspace
assert.deepEqual(await (await call('/api/workspace', { cookie: bobCookie })).json(), { data: null, revision: 0 });

// Revision conflict check
assert.equal((await call('/api/workspace', { method: 'PUT', cookie: aliceCookie, body: { data: sampleData('Stale'), revision: 0 } })).status, 409);
assert.equal((await call('/api/workspace', { method: 'PUT', cookie: aliceCookie, body: { data: sampleData('Alice Updated'), revision: 1 } })).status, 200);
assert.equal((await (await call('/api/workspace', { cookie: aliceCookie2 })).json()).data.profile.name, 'Alice Updated');

// Bob saves his own workspace
assert.equal((await call('/api/workspace', { method: 'PUT', cookie: bobCookie, body: { data: sampleData('Bob'), revision: 0 } })).status, 200);
assert.equal((await (await call('/api/workspace', { cookie: bobCookie })).json()).data.profile.name, 'Bob');
assert.equal((await (await call('/api/workspace', { cookie: aliceCookie })).json()).data.profile.name, 'Alice Updated');

// 8. Profile update (display name + bio/avatarColor validation + email update)
const patchRes = await call('/api/auth/profile', { method: 'PATCH', cookie: aliceCookie, body: { name: 'Alice S.' } });
assert.equal(patchRes.status, 200);
assert.equal((await patchRes.json()).name, 'Alice S.');
const aliceSessionAfterPatch = await (await call('/api/session', { cookie: aliceCookie })).json();
assert.equal(aliceSessionAfterPatch.name, 'Alice S.');
assert.ok(aliceSessionAfterPatch.user.createdAt);
assert.equal(aliceSessionAfterPatch.activeSessions, 2);

// Workspace profile bio & avatarColor validation
assert.equal((await call('/api/workspace', { method: 'PUT', cookie: aliceCookie, body: { data: { ...sampleData('Alice S.'), profile: { name: 'Alice S.', bio: 'Building every day', avatarColor: '#c8fa68', onboarded: true } }, revision: 2 } })).status, 200);
assert.equal((await call('/api/workspace', { method: 'PUT', cookie: aliceCookie, body: { data: { ...sampleData('Alice S.'), profile: { name: 'Alice S.', avatarColor: 'not-a-color', onboarded: true } }, revision: 3 } })).status, 400);

// Email change requires currentPassword and rejects duplicates
assert.equal((await call('/api/auth/profile', { method: 'PATCH', cookie: aliceCookie, body: { email: 'alice.new@example.com' } })).status, 400);
assert.equal((await call('/api/auth/profile', { method: 'PATCH', cookie: aliceCookie, body: { email: 'alice.new@example.com', currentPassword: 'wrong' } })).status, 401);
assert.equal((await call('/api/auth/profile', { method: 'PATCH', cookie: aliceCookie, body: { email: 'bob@example.com', currentPassword: 'strong-password-1' } })).status, 409);
const emailRes = await call('/api/auth/profile', { method: 'PATCH', cookie: aliceCookie, body: { email: 'Alice.New@Example.com', currentPassword: 'strong-password-1' } });
assert.equal(emailRes.status, 200);
assert.equal((await emailRes.json()).user.email, 'alice.new@example.com');
assert.equal((await call('/api/auth/login', { method: 'POST', body: { email: 'alice@example.com', password: 'strong-password-1' } })).status, 401);
const aliceReLogin = await call('/api/auth/login', { method: 'POST', body: { email: 'alice.new@example.com', password: 'strong-password-1' } });
assert.equal(aliceReLogin.status, 200);
const aliceCookieRe = cookiePair(aliceReLogin);

// Log out all other devices keeps current session active
const loOthers = await call('/api/auth/logout-all', { method: 'POST', cookie: aliceCookieRe, body: { includeCurrent: false } });
assert.equal(loOthers.status, 200);
assert.equal((await loOthers.json()).activeSessions, 1);
assert.equal((await call('/api/workspace', { cookie: aliceCookie })).status, 401);
assert.equal((await call('/api/workspace', { cookie: aliceCookieRe })).status, 200);

// Re-create aliceCookie & aliceCookie2 for remaining tests
const aliceRe1 = await call('/api/auth/login', { method: 'POST', body: { email: 'alice.new@example.com', password: 'strong-password-1' } });
const aliceCookieFresh1 = cookiePair(aliceRe1);
const aliceRe2 = await call('/api/auth/login', { method: 'POST', body: { email: 'alice.new@example.com', password: 'strong-password-1' } });
const aliceCookieFresh2 = cookiePair(aliceRe2);

// 9. Logout revokes session on server and clears cookie
assert.equal((await call('/api/auth/logout', { method: 'POST', origin: 'https://evil.example', cookie: aliceCookieFresh1 })).status, 403);
const logoutRes = await call('/api/auth/logout', { method: 'POST', cookie: aliceCookieFresh1 });
assert.equal(logoutRes.status, 200);
assert.match(logoutRes.headers.get('set-cookie') || '', /Max-Age=0/);
assert.equal((await call('/api/workspace', { cookie: aliceCookieFresh1 })).status, 401);
// Second session remains valid until it logs out or expires
assert.equal((await call('/api/workspace', { cookie: aliceCookieFresh2 })).status, 200);

// 10. Password change revokes other sessions and switches credentials
assert.equal((await call('/api/auth/password', { method: 'POST', cookie: aliceCookieFresh2, body: { currentPassword: 'wrong', newPassword: 'new-password-99' } })).status, 401);
assert.equal((await call('/api/auth/password', { method: 'POST', cookie: aliceCookieFresh2, body: { currentPassword: 'strong-password-1', newPassword: 'short' } })).status, 400);
const aliceLogin3 = await call('/api/auth/login', { method: 'POST', body: { email: 'alice.new@example.com', password: 'strong-password-1' } });
const aliceCookie3 = cookiePair(aliceLogin3);
assert.equal((await call('/api/auth/password', { method: 'POST', cookie: aliceCookieFresh2, body: { currentPassword: 'strong-password-1', newPassword: 'new-password-99' } })).status, 200);
// Other session revoked, current session still active
assert.equal((await call('/api/workspace', { cookie: aliceCookie3 })).status, 401);
assert.equal((await call('/api/workspace', { cookie: aliceCookieFresh2 })).status, 200);
// Old password fails, new password succeeds
assert.equal((await call('/api/auth/login', { method: 'POST', body: { email: 'alice.new@example.com', password: 'strong-password-1' } })).status, 401);
const aliceLoginNew = await call('/api/auth/login', { method: 'POST', body: { email: 'alice.new@example.com', password: 'new-password-99' } });
assert.equal(aliceLoginNew.status, 200);
const aliceCookieNew = cookiePair(aliceLoginNew);

// 11. Expired session is rejected and removed
sqlite.prepare('UPDATE sessions SET expires_at = ? WHERE user_id = ?').run('2000-01-01T00:00:00.000Z', aliceInfo.user.id);
assert.equal((await call('/api/workspace', { cookie: aliceCookieFresh2 })).status, 401);
assert.equal((await call('/api/workspace', { cookie: aliceCookieNew })).status, 401);

// 12. Delete account removes user, sessions, and workspace data
assert.equal((await call('/api/auth/account', { method: 'DELETE', cookie: bobCookie, body: { password: 'wrong' } })).status, 401);
const delRes = await call('/api/auth/account', { method: 'DELETE', cookie: bobCookie, body: { password: 'bob-password-123' } });
assert.equal(delRes.status, 200);
assert.match(delRes.headers.get('set-cookie') || '', /Max-Age=0/);
assert.equal((await call('/api/workspace', { cookie: bobCookie })).status, 401);
assert.equal(sqlite.prepare('SELECT id FROM users WHERE email = ?').get('bob@example.com'), undefined);
assert.equal(sqlite.prepare('SELECT user_id FROM user_workspaces WHERE user_id = ?').get(bobInfo.user.id), undefined);
assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?').get(bobInfo.user.id).n, 0);

// ── NEW FEATURE E2E TESTS: Tour prefs, Guest merge, Idempotent XP, VOLT Arena, Privacy & Safety ──
const caraSignup = await call('/api/auth/signup', {
  method: 'POST',
  body: { name: 'Cara', email: 'cara@example.com', password: 'cara-password-1' },
});
assert.equal(caraSignup.status, 201);
const caraCookie = cookiePair(caraSignup);
const caraInfo = await caraSignup.json();

const danSignup = await call('/api/auth/signup', {
  method: 'POST',
  body: { name: 'Dan', email: 'dan@example.com', password: 'dan-password-1' },
});
assert.equal(danSignup.status, 201);
const danCookie = cookiePair(danSignup);
const danInfo = await danSignup.json();

// 13. Onboarding tour completion stored separately per registered user
const caraPrefs0 = await (await call('/api/preferences', { cookie: caraCookie })).json();
assert.equal(caraPrefs0.preferences.tourCompleted, false);
const caraPrefs1 = await (await call('/api/preferences', {
  method: 'PATCH', cookie: caraCookie, body: { tourCompleted: true, timezone: 'Asia/Kolkata', restDays: [0, 6] },
})).json();
assert.equal(caraPrefs1.preferences.tourCompleted, true);
assert.equal(caraPrefs1.preferences.timezone, 'Asia/Kolkata');
assert.deepEqual(caraPrefs1.preferences.restDays, [0, 6]);
// Dan's tour state remains independent
const danPrefs0 = await (await call('/api/preferences', { cookie: danCookie })).json();
assert.equal(danPrefs0.preferences.tourCompleted, false);
// Guests cannot access private preferences API
assert.equal((await call('/api/preferences')).status, 401);

// 14. Guest-to-account safe non-duplicating merge
const todayStr = new Date().toISOString().slice(0, 10);
const caraBaseWs = {
  ...sampleData('Cara'),
  tasks: [{ id: 't1', title: 'Study Python', category: 'study', minutes: 45, start: todayStr, repeat: true, days: [0, 1, 2, 3, 4, 5, 6] }],
  done: { [todayStr]: { t1: { title: 'Study Python', category: 'study', minutes: 45 } } },
  notes: [{ id: 'n1', title: 'Day 1', body: 'Hello', category: 'study', date: todayStr }],
  goals: [{ id: 'g1', title: 'Finish Course', category: 'study', current: 2, target: 10, unit: 'lessons', mode: 'manual' }],
};
assert.equal((await call('/api/workspace', { method: 'PUT', cookie: caraCookie, body: { data: caraBaseWs, revision: 0 } })).status, 200);

const guestWs = {
  ...sampleData('Guest'),
  tasks: [
    { id: 'gt-dup', title: 'Study Python', category: 'study', minutes: 45, start: todayStr, repeat: true, days: [0, 1, 2, 3, 4, 5, 6] },
    { id: 'gt-new', title: 'Evening Run', category: 'fitness', minutes: 30, start: todayStr, repeat: false },
  ],
  done: {
    [todayStr]: {
      'gt-dup': { title: 'Study Python', category: 'study', minutes: 45 }, // duplicate!
      'gt-new': { title: 'Evening Run', category: 'fitness', minutes: 30 },
    },
  },
  notes: [{ id: 'gn1', title: 'Workout note', body: 'Felt strong', category: 'fitness', date: todayStr }],
  goals: [{ id: 'gg1', title: 'Run 5K', category: 'fitness', current: 1, target: 5, unit: 'km', mode: 'manual' }],
};
const mergeRes = await call('/api/workspace/merge', { method: 'POST', cookie: caraCookie, body: { guestData: guestWs } });
assert.equal(mergeRes.status, 200);
const mergeJson = await mergeRes.json();
assert.equal(mergeJson.stats.tasksAdded, 1, 'Duplicate Study Python task must not be duplicated');
assert.equal(mergeJson.stats.completionsMerged, 1, 'Duplicate completion must not be duplicated');
assert.equal(mergeJson.stats.notesAdded, 1);
assert.equal(mergeJson.stats.goalsAdded, 1);
assert.equal(mergeJson.data.tasks.length, 2);

// Guests cannot access merge API
assert.equal((await call('/api/workspace/merge', { method: 'POST', body: { guestData: guestWs } })).status, 401);

// 15. Idempotent XP awarding & concurrent duplicate request protection
const xpPayload = { title: 'Deep Python Study', category: 'study', minutes: 60, activityDate: todayStr, idempotencyKey: 'session-unique-1' };
const [r1, r2] = await Promise.all([
  call('/api/xp/award', { method: 'POST', cookie: caraCookie, body: xpPayload }),
  call('/api/xp/award', { method: 'POST', cookie: caraCookie, body: xpPayload }),
]);
const [j1, j2] = await Promise.all([r1.json(), r2.json()]);
const awardedCount = [j1.awarded, j2.awarded].filter(Boolean).length;
assert.equal(awardedCount, 1, 'Concurrent duplicate XP requests must only award once');
const xpHist = await (await call('/api/xp/history', { cookie: caraCookie })).json();
assert.ok(xpHist.items.length >= 1);

// 16. Privacy defaults: private by default, explicit consent required to opt in
const caraPriv0 = await (await call('/api/arena/privacy', { cookie: caraCookie })).json();
assert.equal(caraPriv0.profile.leaderboardOptIn, false);
assert.equal(caraPriv0.profile.isPublic, false);
// Attempting opt-in without consentAccepted must fail
assert.equal((await call('/api/arena/privacy', {
  method: 'PUT', cookie: caraCookie, body: { username: 'cara_volt', displayName: 'Cara V', leaderboardOptIn: true, consentAccepted: false },
})).status, 400);
// Email in public bio must be rejected
assert.equal((await call('/api/arena/privacy', {
  method: 'PUT', cookie: caraCookie, body: { username: 'cara_volt', bioPublic: 'Reach me at cara@example.com' },
})).status, 400);
// Opt in with explicit consent succeeds
const caraOptIn = await call('/api/arena/privacy', {
  method: 'PUT', cookie: caraCookie,
  body: { username: 'cara_volt', displayName: 'Cara V', bioPublic: 'Consistent builder', leaderboardOptIn: true, consentAccepted: true },
});
assert.equal(caraOptIn.status, 200);
const danOptIn = await call('/api/arena/privacy', {
  method: 'PUT', cookie: danCookie,
  body: { username: 'dan_volt', displayName: 'Dan R', leaderboardOptIn: true, consentAccepted: true },
});
assert.equal(danOptIn.status, 200);

// Dan logs a workout so both appear on public leaderboard
await call('/api/workspace', {
  method: 'PUT', cookie: danCookie,
  body: { data: { ...sampleData('Dan'), done: { [todayStr]: { d1: { title: 'Workout', category: 'fitness', minutes: 40 } } } }, revision: 0 },
});

// Public leaderboard returns selfReported: true, NEVER exposes emails
const lbRes = await (await call('/api/arena/leaderboard?period=weekly&category=consistent&scope=public&page=1&limit=10', { cookie: caraCookie })).json();
assert.equal(lbRes.selfReported, true);
assert.equal(lbRes.total, 2);
assert.ok(!JSON.stringify(lbRes).includes('cara@example.com'), 'Emails must NEVER leak in leaderboard');
assert.ok(!JSON.stringify(lbRes).includes('dan@example.com'), 'Emails must NEVER leak in leaderboard');

// Instant opt-out removes Cara from public leaderboard immediately
await call('/api/arena/privacy', {
  method: 'PUT', cookie: caraCookie,
  body: { leaderboardOptIn: false },
});
const lbAfterOut = await (await call('/api/arena/leaderboard?period=weekly&category=consistent&scope=public')).json();
assert.equal(lbAfterOut.total, 1);
assert.equal(lbAfterOut.entries[0].username, 'dan_volt');

// Re-enable Cara for social tests
await call('/api/arena/privacy', {
  method: 'PUT', cookie: caraCookie,
  body: { leaderboardOptIn: true, consentAccepted: true },
});

// 17. Friends search, request, accept, IDOR check, and friends-only leaderboard
const searchRes = await (await call('/api/arena/users/search?q=dan_v', { cookie: caraCookie })).json();
assert.equal(searchRes.users.length, 1);
assert.equal(searchRes.users[0].username, 'dan_volt');
assert.ok(!JSON.stringify(searchRes).includes('dan@example.com'));

const frRes = await call('/api/arena/friends/request', { method: 'POST', cookie: caraCookie, body: { username: 'dan_volt' } });
assert.equal(frRes.status, 201);
const frId = (await frRes.json()).id;
// Cara cannot accept her own outgoing request (IDOR check)
assert.equal((await call('/api/arena/friends/respond', { method: 'POST', cookie: caraCookie, body: { requestId: frId, action: 'accept' } })).status, 403);
// Dan accepts
assert.equal((await call('/api/arena/friends/respond', { method: 'POST', cookie: danCookie, body: { requestId: frId, action: 'accept' } })).status, 200);
const friendsLb = await (await call('/api/arena/leaderboard?scope=friends', { cookie: caraCookie })).json();
assert.equal(friendsLb.total, 2);

// 18. VOLT Squads: create, join via invite code, squad leaderboard & IDOR check
const sqRes = await call('/api/arena/squads', { method: 'POST', cookie: caraCookie, body: { name: '5 AM Builders', description: 'Daily crew' } });
assert.equal(sqRes.status, 201);
const squad = (await sqRes.json()).squad;
// Non-member Dan cannot read squad leaderboard
assert.equal((await call(`/api/arena/leaderboard?scope=squad&squadId=${squad.id}`, { cookie: danCookie })).status, 403);
// Dan joins with invite code
assert.equal((await call('/api/arena/squads/join', { method: 'POST', cookie: danCookie, body: { inviteCode: squad.invite_code } })).status, 200);
const sqLb = await (await call(`/api/arena/leaderboard?scope=squad&squadId=${squad.id}`, { cookie: danCookie })).json();
assert.equal(sqLb.total, 2);

// 19. Community & custom private squad challenges
const chList = await (await call('/api/arena/challenges', { cookie: caraCookie })).json();
assert.ok(chList.challenges.some((c) => c.slug === 'seven-day-consistency'));
assert.equal((await call('/api/arena/challenges/sys-7day-consistency/join', { method: 'POST', cookie: caraCookie })).status, 200);
const customCh = await call('/api/arena/challenges', {
  method: 'POST', cookie: caraCookie,
  body: { title: 'Weekend Sprint', squadId: squad.id, kind: 'active_days', category: 'all', targetValue: 2, durationDays: 7 },
});
assert.equal(customCh.status, 201);

// 20. Report & block removes friendship & hides user from search/leaderboard
assert.equal((await call('/api/arena/report', {
  method: 'POST', cookie: caraCookie, body: { targetUserId: danInfo.user.id, reason: 'spam', details: 'Test report' },
})).status, 201);
assert.equal((await call('/api/arena/block', { method: 'POST', cookie: caraCookie, body: { targetUserId: danInfo.user.id } })).status, 200);
const afterBlockFriends = await (await call('/api/arena/friends', { cookie: caraCookie })).json();
assert.equal(afterBlockFriends.friends.length, 0);
const afterBlockSearch = await (await call('/api/arena/users/search?q=dan_v', { cookie: caraCookie })).json();
assert.equal(afterBlockSearch.users.length, 0);

// Clean up Cara & Dan (verifying full cascade delete)
assert.equal((await call('/api/auth/account', { method: 'DELETE', cookie: caraCookie, body: { password: 'cara-password-1' } })).status, 200);
assert.equal((await call('/api/auth/account', { method: 'DELETE', cookie: danCookie, body: { password: 'dan-password-1' } })).status, 200);
assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM public_profiles WHERE user_id IN (?, ?)').get(caraInfo.user.id, danInfo.user.id).n, 0);

console.log('All DAYVOLT tests passed: assets, auth, sessions, CSRF, isolation, onboarding preferences, guest merge, idempotent XP, Arena privacy/opt-in/out, leaderboards, friends, squads, challenges, block/report, and cascade deletion.');
