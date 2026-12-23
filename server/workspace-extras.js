// DAYVOLT Workspace Extras: Onboarding Tour Preferences, Safe Guest Merge & Idempotent XP Ledger.

const XP_PER_COMPLETION = 20;
const isRecord = (x) => x && typeof x === 'object' && !Array.isArray(x);
const isValidDateKey = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

function safeTimezone(tz) {
  if (typeof tz !== 'string' || !tz.trim() || tz.length > 64) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz.trim() }).format(new Date());
    return tz.trim();
  } catch {
    return 'UTC';
  }
}

function localDateKey(input = new Date(), timeZone = 'UTC') {
  const tz = safeTimezone(timeZone);
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return localDateKey(new Date(), 'UTC');
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(d);
  return `${parts.find((p) => p.type === 'year')?.value}-${parts.find((p) => p.type === 'month')?.value}-${parts.find((p) => p.type === 'day')?.value}`;
}

function normalizeTitle(title) {
  return String(title || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
}

function buildIdempotencyKey(userId, dateKey, keyPart) {
  const clean = String(keyPart || '').trim().toLowerCase().replace(/[^a-z0-9:_-]/g, '_').slice(0, 100);
  return `xp:${userId}:${dateKey}:${clean}`;
}

export async function ensureUserPreferences(DB, userId) {
  const row = await DB.prepare('SELECT * FROM user_preferences WHERE user_id = ?').bind(userId).first();
  if (row) {
    return {
      tourCompleted: Boolean(row.tour_completed),
      tourCompletedAt: row.tour_completed_at || null,
      tourVersion: Number(row.tour_version || 1),
      timezone: safeTimezone(row.timezone),
    };
  }
  const now = new Date().toISOString();
  await DB.prepare(
    'INSERT OR IGNORE INTO user_preferences (user_id, tour_completed, tour_version, timezone, updated_at) VALUES (?, 0, 1, ?, ?)'
  ).bind(userId, 'UTC', now).run();
  return { tourCompleted: false, tourCompletedAt: null, tourVersion: 1, timezone: 'UTC' };
}

/**
 * Safely merges a guest workspace into an existing account workspace without duplication.
 */
export function mergeWorkspaces(existing, guest) {
  const base = existing && isRecord(existing) ? structuredClone(existing) : {
    tasks: [], done: {}, notes: [], goals: [], moods: {},
    timer: { minutes: 25, remaining: 1500, end: null, category: 'study', label: 'Focus session' },
    started: localDateKey(new Date(), 'UTC'),
    profile: { name: 'Friend', onboarded: true, bio: '', avatarColor: '#b7a3ff' },
    systems: [],
    focusSessions: [],
    activityLogs: [],
  };

  const stats = { tasksAdded: 0, completionsMerged: 0, notesAdded: 0, goalsAdded: 0, systemsAdded: 0, focusAdded: 0 };

  // 1. Systems
  base.systems = Array.isArray(base.systems) ? base.systems : [];
  const sysIds = new Set(base.systems.map((s) => s.id));
  const sysNames = new Set(base.systems.map((s) => String(s.name || '').trim().toLowerCase()));
  const sysIdRemap = new Map();
  for (const s of (guest.systems || [])) {
    if (!s || typeof s.id !== 'string' || typeof s.name !== 'string') continue;
    const nm = s.name.trim().toLowerCase();
    const existingSys = base.systems.find((x) => x.id === s.id || String(x.name || '').trim().toLowerCase() === nm);
    if (existingSys) { sysIdRemap.set(s.id, existingSys.id); continue; }
    if (base.systems.length < 30 && !sysIds.has(s.id) && !sysNames.has(nm)) {
      base.systems.push({ ...s });
      sysIds.add(s.id);
      sysNames.add(nm);
      stats.systemsAdded++;
    }
  }
  const mapCat = (c) => sysIdRemap.get(c) || c || 'life';

  // 2. Tasks
  base.tasks = Array.isArray(base.tasks) ? base.tasks : [];
  const taskIds = new Set(base.tasks.map((t) => t.id));
  const taskFingerprints = new Map();
  for (const t of base.tasks) {
    taskFingerprints.set(`${normalizeTitle(t.title)}|${t.category}|${t.start}|${t.repeat ? 'r' : 'o'}`, t.id);
  }
  const taskIdRemap = new Map();
  for (const t of (guest.tasks || [])) {
    if (!t || typeof t.id !== 'string' || typeof t.title !== 'string') continue;
    const cat = mapCat(t.category);
    const fp = `${normalizeTitle(t.title)}|${cat}|${t.start}|${t.repeat ? 'r' : 'o'}`;
    if (taskIds.has(t.id)) { taskIdRemap.set(t.id, t.id); continue; }
    if (taskFingerprints.has(fp)) { taskIdRemap.set(t.id, taskFingerprints.get(fp)); continue; }
    if (base.tasks.length < 3000) {
      base.tasks.push({ ...t, category: cat });
      taskIds.add(t.id);
      taskFingerprints.set(fp, t.id);
      taskIdRemap.set(t.id, t.id);
      stats.tasksAdded++;
    }
  }

  // 3. Done / completions
  base.done = isRecord(base.done) ? base.done : {};
  for (const [date, logs] of Object.entries(guest.done || {})) {
    if (!isValidDateKey(date) || !isRecord(logs)) continue;
    base.done[date] = isRecord(base.done[date]) ? base.done[date] : {};
    const existingNorms = new Set(Object.values(base.done[date]).map((l) => normalizeTitle(l?.title)));
    for (const [tid, l] of Object.entries(logs)) {
      if (!isRecord(l) || typeof l.title !== 'string') continue;
      const mappedId = taskIdRemap.get(tid) || tid;
      const norm = normalizeTitle(l.title);
      if (base.done[date][mappedId] || (norm && existingNorms.has(norm))) continue;
      base.done[date][mappedId] = { ...l, category: mapCat(l.category) };
      if (norm) existingNorms.add(norm);
      stats.completionsMerged++;
    }
  }

  // 4. Notes
  base.notes = Array.isArray(base.notes) ? base.notes : [];
  const noteIds = new Set(base.notes.map((n) => n.id));
  const noteFps = new Set(base.notes.map((n) => `${n.date}|${normalizeTitle(n.title)}|${String(n.body || '').slice(0, 80).trim().toLowerCase()}`));
  for (const n of (guest.notes || [])) {
    if (!n || typeof n.id !== 'string') continue;
    const fp = `${n.date}|${normalizeTitle(n.title)}|${String(n.body || '').slice(0, 80).trim().toLowerCase()}`;
    if (noteIds.has(n.id) || noteFps.has(fp)) continue;
    if (base.notes.length < 2000) {
      base.notes.push({ ...n, category: mapCat(n.category) });
      noteIds.add(n.id);
      noteFps.add(fp);
      stats.notesAdded++;
    }
  }

  // 5. Goals
  base.goals = Array.isArray(base.goals) ? base.goals : [];
  const goalIds = new Set(base.goals.map((g) => g.id));
  const goalFps = new Set(base.goals.map((g) => `${normalizeTitle(g.title)}|${g.category}`));
  for (const g of (guest.goals || [])) {
    if (!g || typeof g.id !== 'string') continue;
    const cat = mapCat(g.category);
    const fp = `${normalizeTitle(g.title)}|${cat}`;
    if (goalIds.has(g.id) || goalFps.has(fp)) continue;
    if (base.goals.length < 1000) {
      base.goals.push({ ...g, category: cat });
      goalIds.add(g.id);
      goalFps.add(fp);
      stats.goalsAdded++;
    }
  }

  // 6. Moods
  base.moods = isRecord(base.moods) ? base.moods : {};
  for (const [date, mood] of Object.entries(guest.moods || {})) {
    if (isValidDateKey(date) && !base.moods[date] && ['low', 'normal', 'high'].includes(mood)) {
      base.moods[date] = mood;
    }
  }

  // 7. Focus sessions
  base.focusSessions = Array.isArray(base.focusSessions) ? base.focusSessions : [];
  const focusIds = new Set(base.focusSessions.map((f) => f.id));
  for (const f of (Array.isArray(guest.focusSessions) ? guest.focusSessions : [])) {
    if (!f || typeof f.id !== 'string' || focusIds.has(f.id)) continue;
    if (base.focusSessions.length < 2000) {
      base.focusSessions.push({ ...f, category: mapCat(f.category) });
      focusIds.add(f.id);
      stats.focusAdded++;
    }
  }

  // 8. Activity logs
  base.activityLogs = Array.isArray(base.activityLogs) ? base.activityLogs : [];
  const actIds = new Set(base.activityLogs.map((a) => a.id));
  for (const a of (Array.isArray(guest.activityLogs) ? guest.activityLogs : [])) {
    if (!a || typeof a.id !== 'string' || actIds.has(a.id)) continue;
    if (base.activityLogs.length < 3000) {
      base.activityLogs.push({ ...a, category: mapCat(a.category) });
      actIds.add(a.id);
    }
  }

  if (isValidDateKey(guest.started) && (!isValidDateKey(base.started) || guest.started < base.started)) {
    base.started = guest.started;
  }
  base.profile = isRecord(base.profile) ? base.profile : { name: 'Friend', onboarded: true, bio: '', avatarColor: '#b7a3ff' };
  base.profile.onboarded = true;
  if (!base.profile.bio && guest.profile?.bio) base.profile.bio = String(guest.profile.bio).slice(0, 200);

  return { merged: base, stats };
}

/**
 * Mirrors activity logs, idempotent XP transactions & focus sessions on workspace save.
 */
export async function syncWorkspaceArtifacts(DB, user, workspaceData) {
  if (!workspaceData || !isRecord(workspaceData)) return;
  const now = new Date().toISOString();
  const doneObj = isRecord(workspaceData.done) ? workspaceData.done : {};

  for (const [dateStr, logs] of Object.entries(doneObj)) {
    if (!isValidDateKey(dateStr) || !isRecord(logs)) continue;
    const seenNormToday = new Set();
    for (const [taskId, entry] of Object.entries(logs)) {
      if (!isRecord(entry) || typeof entry.title !== 'string') continue;
      const norm = normalizeTitle(entry.title);
      if (!norm) continue;
      const minutes = Math.max(0, Math.min(1440, Number(entry.minutes) || 0));
      const category = String(entry.category || 'life').slice(0, 40);
      const idempKey = buildIdempotencyKey(user.id, dateStr, `task:${taskId}`);
      const isDuplicateTitle = seenNormToday.has(norm);
      seenNormToday.add(norm);

      await DB.prepare(
        `INSERT OR IGNORE INTO activity_logs
         (id, user_id, task_id, activity_date, title, normalized_title, category, minutes, source, idempotency_key, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        crypto.randomUUID(), user.id, taskId, dateStr,
        entry.title.slice(0, 200), norm, category, minutes,
        entry.source || 'workspace', idempKey, now,
      ).run();

      await DB.prepare(
        `INSERT OR IGNORE INTO xp_transactions
         (id, user_id, idempotency_key, amount, reason, category, activity_date, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        crypto.randomUUID(), user.id, idempKey,
        isDuplicateTitle ? 0 : XP_PER_COMPLETION,
        entry.title.slice(0, 140), category, dateStr, now,
      ).run();
    }
  }

  for (const fs of (Array.isArray(workspaceData.focusSessions) ? workspaceData.focusSessions.slice(0, 500) : [])) {
    if (!fs || typeof fs.id !== 'string' || !isValidDateKey(fs.date)) continue;
    const idempKey = `focus:${user.id}:${fs.id}`;
    await DB.prepare(
      `INSERT OR IGNORE INTO focus_sessions
       (id, user_id, label, category, minutes, session_date, idempotency_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      fs.id, user.id, String(fs.label || 'Focus session').slice(0, 140),
      String(fs.category || 'study').slice(0, 40),
      Math.max(1, Math.min(1440, Number(fs.minutes) || 1)),
      fs.date, idempKey, fs.createdAt || now,
    ).run();
  }
}

export async function handleExtraRoutes({ request, url, path, env, user, deps }) {
  const { json, isSameOrigin, readJsonBody, isRateLimited, recordAttempt, validData } = deps;
  const DB = env?.DB;
  if (!DB) return json({ error: 'Database unavailable.', code: 'DB_UNAVAILABLE' }, 503);

  // ── PREFERENCES / ONBOARDING TOUR ─────────────────────────────────────────
  if (path === '/api/preferences') {
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    if (request.method === 'GET') {
      const prefs = await ensureUserPreferences(DB, user.id);
      return json({ preferences: prefs });
    }
    if (request.method === 'PATCH') {
      if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
      const parsed = await readJsonBody(request, 8192);
      if (parsed.error) return parsed.error;
      const body = parsed.body || {};
      const current = await ensureUserPreferences(DB, user.id);
      const tourCompleted = body.tourCompleted !== undefined ? Boolean(body.tourCompleted) : current.tourCompleted;
      const tourCompletedAt = tourCompleted ? (current.tourCompletedAt || new Date().toISOString()) : null;
      const timezone = body.timezone !== undefined ? safeTimezone(body.timezone) : current.timezone;
      const now = new Date().toISOString();

      await DB.prepare(
        'UPDATE user_preferences SET tour_completed = ?, tour_completed_at = ?, timezone = ?, updated_at = ? WHERE user_id = ?'
      ).bind(tourCompleted ? 1 : 0, tourCompletedAt, timezone, now, user.id).run();

      return json({
        preferences: { tourCompleted, tourCompletedAt, tourVersion: current.tourVersion, timezone },
      });
    }
    return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
  }

  // ── GUEST-TO-ACCOUNT SAFE MERGE ───────────────────────────────────────────
  if (path === '/api/workspace/merge') {
    if (request.method !== 'POST') return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
    if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const parsed = await readJsonBody(request, 750000);
    if (parsed.error) return parsed.error;
    const guestData = parsed.body?.guestData;
    if (!validData(guestData)) return json({ error: 'Invalid guest workspace data.', code: 'VALIDATION_ERROR' }, 400);

    const row = await DB.prepare('SELECT data, revision FROM user_workspaces WHERE user_id = ?').bind(user.id).first();
    const existing = row ? JSON.parse(row.data) : null;
    const currentRev = Number(row?.revision || 0);
    const { merged, stats } = mergeWorkspaces(existing, guestData);
    const now = new Date().toISOString();
    const serialized = JSON.stringify(merged);

    let res;
    if (currentRev === 0) {
      res = await DB.prepare('INSERT OR IGNORE INTO user_workspaces (user_id, data, revision, updated_at) VALUES (?, ?, 1, ?)')
        .bind(user.id, serialized, now).run();
    } else {
      res = await DB.prepare('UPDATE user_workspaces SET data = ?, revision = revision + 1, updated_at = ? WHERE user_id = ? AND revision = ?')
        .bind(serialized, now, user.id, currentRev).run();
    }
    if (!res?.meta?.changes) {
      return json({ error: 'Workspace updated concurrently. Please retry.', code: 'CONFLICT' }, 409);
    }

    await syncWorkspaceArtifacts(DB, user, merged);
    return json({ data: merged, revision: currentRev + 1, stats });
  }

  // ── IDEMPOTENT XP AWARD & HISTORY ─────────────────────────────────────────
  if (path === '/api/xp/award') {
    if (request.method !== 'POST') return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
    if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const rateKey = `xp:${user.id}`;
    if (isRateLimited(rateKey)) return json({ error: 'Too many reward requests. Slow down a bit.', code: 'RATE_LIMITED' }, 429);
    recordAttempt(rateKey);

    const parsed = await readJsonBody(request, 8192);
    if (parsed.error) return parsed.error;
    const body = parsed.body || {};
    const prefs = await ensureUserPreferences(DB, user.id);
    const tz = safeTimezone(body.timezone || prefs.timezone);
    const activityDate = isValidDateKey(body.activityDate) ? body.activityDate : localDateKey(new Date(), tz);
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
    const category = typeof body.category === 'string' ? body.category.trim().slice(0, 40) : 'life';
    const rawKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';

    if (!title || !rawKey || rawKey.length > 140) {
      return json({ error: 'Missing required activity title or idempotencyKey.', code: 'VALIDATION_ERROR' }, 400);
    }

    const norm = normalizeTitle(title);
    const idempKey = buildIdempotencyKey(user.id, activityDate, rawKey);
    const existing = await DB.prepare('SELECT id, amount FROM xp_transactions WHERE idempotency_key = ?').bind(idempKey).first();
    if (existing) {
      return json({ awarded: false, duplicate: true, amount: 0, transactionId: existing.id });
    }

    const dupTitle = await DB.prepare(
      'SELECT id FROM activity_logs WHERE user_id = ? AND activity_date = ? AND normalized_title = ?'
    ).bind(user.id, activityDate, norm).first();

    const amount = dupTitle ? 0 : XP_PER_COMPLETION;
    const now = new Date().toISOString();
    const txId = crypto.randomUUID();

    await DB.prepare(
      `INSERT OR IGNORE INTO xp_transactions
       (id, user_id, idempotency_key, amount, reason, category, activity_date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(txId, user.id, idempKey, amount, title, category, activityDate, now).run();

    await DB.prepare(
      `INSERT OR IGNORE INTO activity_logs
       (id, user_id, task_id, activity_date, title, normalized_title, category, minutes, source, idempotency_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(), user.id, body.taskId || null, activityDate, title, norm,
      category, Math.max(0, Math.min(1440, Number(body.minutes) || 0)), body.source || 'api', idempKey, now,
    ).run();

    return json({ awarded: amount > 0, duplicate: Boolean(dupTitle), amount, transactionId: txId }, 201);
  }

  if (path === '/api/xp/history') {
    if (request.method !== 'GET') return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 25));
    const offset = (page - 1) * limit;
    const totalRow = await DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total_xp FROM xp_transactions WHERE user_id = ?')
      .bind(user.id).first();
    const res = await DB.prepare(
      'SELECT id, amount, reason, category, activity_date, created_at FROM xp_transactions WHERE user_id = ? ORDER BY activity_date DESC, created_at DESC LIMIT ? OFFSET ?'
    ).bind(user.id, limit, offset).all();
    return json({
      items: (res.results || []).map((r) => ({
        id: r.id,
        amount: Number(r.amount),
        reason: r.reason,
        category: r.category,
        date: r.activity_date,
        createdAt: r.created_at,
      })),
      total: Number(totalRow?.n || 0),
      totalXp: Number(totalRow?.total_xp || 0),
      page,
      limit,
    });
  }

  return null;
}
