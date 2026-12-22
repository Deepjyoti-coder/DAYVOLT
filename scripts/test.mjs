import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';

const src = await readFile(new URL('../dist/server/index.js', import.meta.url), 'utf8');
const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));

// In-memory SQLite initialized with the real D1 migration files.
const sqlite = new DatabaseSync(':memory:');
sqlite.exec('PRAGMA foreign_keys = ON;');
sqlite.exec(await readFile(new URL('../drizzle/0000_accounts.sql', import.meta.url), 'utf8'));
sqlite.exec(await readFile(new URL('../drizzle/0001_auth.sql', import.meta.url), 'utf8'));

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
  return worker.fetch(new Request(ORIGIN + path, {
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

// 1. Assets & unauthenticated access
assert.equal((await call('/')).status, 200);
assert.equal((await call('/style.css')).status, 200);
assert.equal((await call('/app.js')).status, 200);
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

console.log('All DAYVOLT tests passed: assets, PBKDF2 password hashing, session cookies, CSRF checks, header-spoofing rejection, signup/login/logout, profile updates, password change, account deletion, account isolation, revision conflicts, and session expiry.');
