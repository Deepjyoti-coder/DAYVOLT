// DAYVOLT Arena, Social, Onboarding Preferences, XP Ledger & Guest Merge handlers.
import {
  computeVoltScore,
  compareLeaderboardEntries,
  localDateKey,
  shiftDateKey,
  normalizeTitle,
  buildIdempotencyKey,
  periodKeyFor,
  previousPeriodKey,
  safeTimezone,
  sanitizeRestDays,
  isValidDateKey,
  matchesLeaderboardCategory,
  XP_PER_COMPLETION,
  MAX_DAILY_SCORED_ACTIVITIES,
  LEADERBOARD_PERIODS,
  LEADERBOARD_CATEGORIES,
} from './scoring.js';
import { ensureSystemChallenges } from './migrate.js';

const RESERVED_USERNAMES = new Set([
  'admin', 'root', 'dayvolt', 'volt', 'system', 'support', 'help', 'api', 'null', 'undefined', 'mod', 'moderator', 'staff',
]);

const REPORT_REASONS = new Set([
  'impersonation', 'harassment', 'inappropriate_name', 'spam', 'cheating', 'other',
]);

const isRecord = (x) => x && typeof x === 'object' && !Array.isArray(x);
const validHex = (s) => typeof s === 'string' && /^#[a-fA-F0-9]{6}$/.test(s);
const validUsername = (s) => typeof s === 'string' && /^[a-z0-9_]{3,24}$/.test(s) && !RESERVED_USERNAMES.has(s);

function randomInviteCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

function defaultUsername(name, userId) {
  const base = String(name || 'volt')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 14) || 'volt';
  const suffix = String(userId || crypto.randomUUID()).replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase();
  const candidate = `${base}_${suffix}`.slice(0, 24);
  return candidate.length >= 3 ? candidate : `volt_${suffix}`;
}

export async function ensureUserPreferences(DB, userId) {
  const row = await DB.prepare('SELECT * FROM user_preferences WHERE user_id = ?').bind(userId).first();
  if (row) {
    let restDays = [];
    try { restDays = sanitizeRestDays(JSON.parse(row.rest_days || '[]')); } catch { restDays = []; }
    return {
      tourCompleted: Boolean(row.tour_completed),
      tourCompletedAt: row.tour_completed_at || null,
      tourVersion: Number(row.tour_version || 1),
      timezone: safeTimezone(row.timezone),
      restDays,
    };
  }
  const now = new Date().toISOString();
  await DB.prepare(
    'INSERT OR IGNORE INTO user_preferences (user_id, tour_completed, tour_version, timezone, rest_days, updated_at) VALUES (?, 0, 1, ?, ?, ?)'
  ).bind(userId, 'UTC', '[]', now).run();
  return { tourCompleted: false, tourCompletedAt: null, tourVersion: 1, timezone: 'UTC', restDays: [] };
}

export async function ensurePublicProfile(DB, user) {
  const row = await DB.prepare('SELECT * FROM public_profiles WHERE user_id = ?').bind(user.id).first();
  if (row) {
    let restDays = [];
    try { restDays = sanitizeRestDays(JSON.parse(row.rest_days || '[]')); } catch { restDays = []; }
    return {
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      avatarColor: row.avatar_color,
      bioPublic: row.bio_public || '',
      isPublic: Boolean(row.is_public),
      leaderboardOptIn: Boolean(row.leaderboard_opt_in),
      consentAt: row.consent_at || null,
      timezone: safeTimezone(row.timezone),
      restDays,
    };
  }
  const now = new Date().toISOString();
  let username = defaultUsername(user.name, user.id);
  const exists = await DB.prepare('SELECT user_id FROM public_profiles WHERE username = ?').bind(username).first();
  if (exists) username = `v_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
  await DB.prepare(
    `INSERT OR IGNORE INTO public_profiles
     (user_id, username, display_name, avatar_color, bio_public, is_public, leaderboard_opt_in, consent_at, timezone, rest_days, updated_at)
     VALUES (?, ?, ?, '#b7a3ff', '', 0, 0, NULL, 'UTC', '[]', ?)`
  ).bind(user.id, username, String(user.name || 'DAYVOLT').slice(0, 80), now).run();
  return {
    userId: user.id,
    username,
    displayName: String(user.name || 'DAYVOLT').slice(0, 80),
    avatarColor: '#b7a3ff',
    bioPublic: '',
    isPublic: false,
    leaderboardOptIn: false,
    consentAt: null,
    timezone: 'UTC',
    restDays: [],
  };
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

  // 1. Systems (dedupe by id or lowercase name)
  base.systems = Array.isArray(base.systems) ? base.systems : [];
  const sysIds = new Set(base.systems.map((s) => s.id));
  const sysNames = new Set(base.systems.map((s) => String(s.name || '').trim().toLowerCase()));
  const sysIdRemap = new Map();
  for (const s of (guest.systems || [])) {
    if (!s || typeof s.id !== 'string' || typeof s.name !== 'string') continue;
    const nm = s.name.trim().toLowerCase();
    const existingSys = base.systems.find((x) => x.id === s.id || String(x.name || '').trim().toLowerCase() === nm);
    if (existingSys) {
      sysIdRemap.set(s.id, existingSys.id);
      continue;
    }
    if (base.systems.length < 30 && !sysIds.has(s.id) && !sysNames.has(nm)) {
      base.systems.push({ ...s });
      sysIds.add(s.id);
      sysNames.add(nm);
      stats.systemsAdded++;
    }
  }
  const mapCat = (c) => sysIdRemap.get(c) || c || 'life';

  // 2. Tasks (dedupe by id or normalized title + category + start + repeat)
  base.tasks = Array.isArray(base.tasks) ? base.tasks : [];
  const taskIds = new Set(base.tasks.map((t) => t.id));
  const taskFingerprints = new Map();
  for (const t of base.tasks) {
    const fp = `${normalizeTitle(t.title)}|${t.category}|${t.start}|${t.repeat ? 'r' : 'o'}`;
    taskFingerprints.set(fp, t.id);
  }
  const taskIdRemap = new Map();
  for (const t of (guest.tasks || [])) {
    if (!t || typeof t.id !== 'string' || typeof t.title !== 'string') continue;
    const cat = mapCat(t.category);
    const fp = `${normalizeTitle(t.title)}|${cat}|${t.start}|${t.repeat ? 'r' : 'o'}`;
    if (taskIds.has(t.id)) {
      taskIdRemap.set(t.id, t.id);
      continue;
    }
    if (taskFingerprints.has(fp)) {
      taskIdRemap.set(t.id, taskFingerprints.get(fp));
      continue;
    }
    if (base.tasks.length < 3000) {
      base.tasks.push({ ...t, category: cat });
      taskIds.add(t.id);
      taskFingerprints.set(fp, t.id);
      taskIdRemap.set(t.id, t.id);
      stats.tasksAdded++;
    }
  }

  // 3. Done / completions (dedupe by remapped taskId OR normalized title per date)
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

  // 4. Notes (dedupe by id or title+date+body snippet)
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

  // 5. Goals (dedupe by id or normalized title+category)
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

  // 6. Moods (preserve existing account mood for a given date)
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

  // 9. Keep earliest start date & account profile identity
  if (isValidDateKey(guest.started) && (!isValidDateKey(base.started) || guest.started < base.started)) {
    base.started = guest.started;
  }
  base.profile = isRecord(base.profile) ? base.profile : { name: 'Friend', onboarded: true, bio: '', avatarColor: '#b7a3ff' };
  base.profile.onboarded = true;
  if (!base.profile.bio && guest.profile?.bio) base.profile.bio = String(guest.profile.bio).slice(0, 200);

  return { merged: base, stats };
}

/**
 * Mirrors workspace tasks, completions, idempotent XP transactions, focus sessions,
 * and recalculates the user's current period score snapshots (never modifying locked historical snapshots).
 */
export async function syncWorkspaceArtifacts(DB, user, workspaceData, { timezone = 'UTC', restDays = [] } = {}) {
  if (!workspaceData || !isRecord(workspaceData)) return;
  const now = new Date().toISOString();
  const tz = safeTimezone(timezone);
  const todayKey = localDateKey(new Date(), tz);

  // Upsert public profile display name & avatar color (preserving privacy opt-in flags!)
  const prof = isRecord(workspaceData.profile) ? workspaceData.profile : {};
  const displayName = String(prof.name || user.name || 'DAYVOLT').slice(0, 80);
  const avatarColor = validHex(prof.avatarColor) ? prof.avatarColor : '#b7a3ff';
  const pub = await ensurePublicProfile(DB, user);
  await DB.prepare(
    'UPDATE public_profiles SET display_name = ?, avatar_color = ?, updated_at = ? WHERE user_id = ?'
  ).bind(displayName, avatarColor, now, user.id).run();

  // Sync recent activity logs & idempotent XP transactions (respect daily cap & dedupe titles)
  const doneObj = isRecord(workspaceData.done) ? workspaceData.done : {};
  const existingCountsRes = await DB.prepare(
    'SELECT activity_date, COUNT(*) AS cnt FROM xp_transactions WHERE user_id = ? AND counts_for_ranking = 1 GROUP BY activity_date'
  ).bind(user.id).all();
  const rankedCountByDate = new Map((existingCountsRes.results || []).map((r) => [r.activity_date, Number(r.cnt || 0)]));

  for (const [dateStr, logs] of Object.entries(doneObj)) {
    if (!isValidDateKey(dateStr) || !isRecord(logs)) continue;
    const seenNormToday = new Set();
    let rankedCount = rankedCountByDate.get(dateStr) || 0;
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

      const countsForRanking = !isDuplicateTitle && rankedCount < MAX_DAILY_SCORED_ACTIVITIES ? 1 : 0;
      const xpRes = await DB.prepare(
        `INSERT OR IGNORE INTO xp_transactions
         (id, user_id, idempotency_key, amount, reason, category, activity_date, counts_for_ranking, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        crypto.randomUUID(), user.id, idempKey,
        isDuplicateTitle ? 0 : XP_PER_COMPLETION,
        entry.title.slice(0, 140), category, dateStr, countsForRanking, now,
      ).run();

      if (xpRes?.meta?.changes && countsForRanking) {
        rankedCount++;
        rankedCountByDate.set(dateStr, rankedCount);
      }
    }
  }

  // Sync focus sessions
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

  // Recompute current active period score snapshots (historical locked snapshots are NEVER overwritten)
  const effectiveTz = pub.timezone || tz;
  const effectiveRest = pub.restDays?.length ? pub.restDays : restDays;
  for (const periodType of LEADERBOARD_PERIODS) {
    for (const category of LEADERBOARD_CATEGORIES) {
      const s = computeVoltScore({
        tasks: workspaceData.tasks || [],
        done: doneObj,
        goals: workspaceData.goals || [],
        periodType,
        category,
        timezone: effectiveTz,
        restDays: effectiveRest,
        createdAt: user.createdAt || now,
        referenceDate: todayKey,
      });

      const existing = await DB.prepare(
        'SELECT locked FROM score_snapshots WHERE user_id = ? AND period_type = ? AND period_key = ? AND category = ?'
      ).bind(user.id, periodType, s.periodKey, category).first();
      if (existing && existing.locked) continue;

      await DB.prepare(
        `INSERT INTO score_snapshots
         (id, user_id, period_type, period_key, category, volt_score, completion_score, consistency_score, goal_score, streak_score, earned_xp, active_days, rank_position, rank_delta, confidence, locked, computed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, 0, ?)
         ON CONFLICT(user_id, period_type, period_key, category) DO UPDATE SET
           volt_score = excluded.volt_score,
           completion_score = excluded.completion_score,
           consistency_score = excluded.consistency_score,
           goal_score = excluded.goal_score,
           streak_score = excluded.streak_score,
           earned_xp = excluded.earned_xp,
           active_days = excluded.active_days,
           confidence = excluded.confidence,
           computed_at = excluded.computed_at`
      ).bind(
        crypto.randomUUID(), user.id, periodType, s.periodKey, category,
        s.voltScore, s.completionScore, s.consistencyScore, s.goalScore, s.streakScore,
        s.earnedXp, s.activeDays, s.confidence, now,
      ).run();
    }
  }

  // Update progress for joined challenges
  await refreshUserChallengeProgress(DB, user.id, workspaceData, effectiveTz);
}

async function refreshUserChallengeProgress(DB, userId, workspaceData, timezone = 'UTC') {
  const joinedRes = await DB.prepare(
    `SELECT c.* FROM challenges c
     JOIN challenge_participants cp ON cp.challenge_id = c.id
     WHERE cp.user_id = ?`
  ).bind(userId).all();
  const challenges = joinedRes.results || [];
  if (!challenges.length) return;

  const doneObj = isRecord(workspaceData?.done) ? workspaceData.done : {};
  const todayKey = localDateKey(new Date(), timezone);
  const now = new Date().toISOString();

  for (const ch of challenges) {
    const startKey = shiftDateKey(todayKey, -(Math.max(1, Number(ch.duration_days || 7)) - 1));
    const dates = Object.keys(doneObj).filter((d) => isValidDateKey(d) && d >= startKey && d <= todayKey && d >= ch.start_date);
    let progress = 0;

    if (ch.kind === 'active_days') {
      progress = dates.filter((d) => {
        const vals = Object.values(doneObj[d] || {});
        return vals.some((l) => ch.category === 'all' || matchesLeaderboardCategory(l.category, l.title, ch.category));
      }).length;
    } else if (ch.kind === 'category_wins') {
      const seen = new Set();
      for (const d of dates) {
        for (const l of Object.values(doneObj[d] || {})) {
          if (ch.category === 'all' || matchesLeaderboardCategory(l.category, l.title, ch.category)) {
            const key = `${d}:${normalizeTitle(l.title)}`;
            if (!seen.has(key)) { seen.add(key); progress++; }
          }
        }
      }
    } else if (ch.kind === 'category_minutes') {
      for (const d of dates) {
        for (const l of Object.values(doneObj[d] || {})) {
          if (ch.category === 'all' || matchesLeaderboardCategory(l.category, l.title, ch.category)) {
            progress += Math.max(0, Math.min(240, Number(l.minutes) || 0));
          }
        }
      }
    }

    const completedAt = progress >= Number(ch.target_value) ? now : null;
    await DB.prepare(
      `UPDATE challenge_participants
       SET progress = ?, completed_at = COALESCE(completed_at, ?)
       WHERE challenge_id = ? AND user_id = ?`
    ).bind(progress, completedAt, ch.id, userId).run();
  }
}

async function getBlockedUserSet(DB, userId) {
  const res = await DB.prepare(
    'SELECT blocked_id AS other FROM user_blocks WHERE blocker_id = ? UNION SELECT blocker_id AS other FROM user_blocks WHERE blocked_id = ?'
  ).bind(userId, userId).all();
  return new Set((res.results || []).map((r) => r.other));
}

async function buildRankedEntries(DB, { userIds, periodType, category, currentUserId, requireOptIn = true }) {
  if (!userIds || !userIds.length) return [];
  const placeholders = userIds.map(() => '?').join(',');
  const optClause = requireOptIn ? 'AND pp.leaderboard_opt_in = 1 AND pp.is_public = 1' : '';
  const rowsRes = await DB.prepare(
    `SELECT u.id AS user_id, u.created_at AS joined_at,
            pp.username, pp.display_name, pp.avatar_color, pp.bio_public,
            pp.is_public, pp.leaderboard_opt_in, pp.timezone, pp.rest_days,
            w.data AS workspace_json
     FROM users u
     JOIN public_profiles pp ON pp.user_id = u.id
     LEFT JOIN user_workspaces w ON w.user_id = u.id
     WHERE u.id IN (${placeholders}) ${optClause}`
  ).bind(...userIds).all();

  const rows = rowsRes.results || [];
  const prevKeyCache = new Map();
  const entries = [];

  for (const r of rows) {
    let ws = null;
    try { ws = r.workspace_json ? JSON.parse(r.workspace_json) : null; } catch { ws = null; }
    let restDays = [];
    try { restDays = sanitizeRestDays(JSON.parse(r.rest_days || '[]')); } catch { restDays = []; }
    const tz = safeTimezone(r.timezone);
    const todayKey = localDateKey(new Date(), tz);
    const pKey = periodKeyFor(periodType, todayKey);
    const prevKey = previousPeriodKey(periodType, todayKey);

    const score = computeVoltScore({
      tasks: ws?.tasks || [],
      done: ws?.done || {},
      goals: ws?.goals || [],
      periodType,
      category,
      timezone: tz,
      restDays,
      createdAt: r.joined_at,
      referenceDate: todayKey,
    });

    // Previous period snapshot for rank movement delta
    let prevSnap = null;
    if (prevKey !== pKey) {
      prevSnap = await DB.prepare(
        'SELECT rank_position, volt_score FROM score_snapshots WHERE user_id = ? AND period_type = ? AND period_key = ? AND category = ?'
      ).bind(r.user_id, periodType, prevKey, category).first();
    }

    prevKeyCache.set(r.user_id, prevSnap);
    entries.push({
      userId: r.user_id,
      username: r.username,
      displayName: r.display_name,
      avatarColor: r.avatar_color,
      bioPublic: r.bio_public || '',
      joinedAt: r.joined_at,
      voltScore: score.voltScore,
      completionScore: score.completionScore,
      consistencyScore: score.consistencyScore,
      goalScore: score.goalScore,
      streakScore: score.streakScore,
      earnedXp: score.earnedXp,
      activeDays: score.activeDays,
      currentStreak: score.currentStreak,
      confidence: score.confidence,
      isMe: r.user_id === currentUserId,
      prevRank: prevSnap?.rank_position ?? null,
    });
  }

  entries.sort(compareLeaderboardEntries);
  return entries.map((e, i) => {
    const rank = i + 1;
    const rankDelta = e.prevRank ? e.prevRank - rank : 0;
    return {
      rank,
      rankDelta,
      userId: e.userId,
      username: e.username,
      displayName: e.displayName,
      avatarColor: e.avatarColor,
      bioPublic: e.bioPublic,
      voltScore: e.voltScore,
      breakdown: {
        completion: e.completionScore,
        consistency: e.consistencyScore,
        goals: e.goalScore,
        streak: e.streakScore,
      },
      earnedXp: e.earnedXp,
      activeDays: e.activeDays,
      currentStreak: e.currentStreak,
      confidence: e.confidence,
      isMe: e.isMe,
    };
  });
}

export async function handleArenaRoutes({ request, url, path, env, user, deps }) {
  const { json, isSameOrigin, readJsonBody, isRateLimited, recordAttempt, validData } = deps;
  const DB = env?.DB;
  if (!DB) return json({ error: 'Database unavailable.', code: 'DB_UNAVAILABLE' }, 503);

  await ensureSystemChallenges(DB);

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
      const tourCompletedAt = tourCompleted
        ? (current.tourCompletedAt || new Date().toISOString())
        : null;
      const timezone = body.timezone !== undefined ? safeTimezone(body.timezone) : current.timezone;
      const restDays = body.restDays !== undefined ? sanitizeRestDays(body.restDays) : current.restDays;
      const now = new Date().toISOString();

      await DB.prepare(
        `UPDATE user_preferences
         SET tour_completed = ?, tour_completed_at = ?, timezone = ?, rest_days = ?, updated_at = ?
         WHERE user_id = ?`
      ).bind(tourCompleted ? 1 : 0, tourCompletedAt, timezone, JSON.stringify(restDays), now, user.id).run();

      await DB.prepare(
        'UPDATE public_profiles SET timezone = ?, rest_days = ?, updated_at = ? WHERE user_id = ?'
      ).bind(timezone, JSON.stringify(restDays), now, user.id).run();

      return json({
        preferences: {
          tourCompleted,
          tourCompletedAt,
          tourVersion: current.tourVersion,
          timezone,
          restDays,
        },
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

    const prefs = await ensureUserPreferences(DB, user.id);
    await syncWorkspaceArtifacts(DB, user, merged, prefs);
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
    const existing = await DB.prepare('SELECT id, amount, counts_for_ranking FROM xp_transactions WHERE idempotency_key = ?')
      .bind(idempKey).first();
    if (existing) {
      return json({ awarded: false, duplicate: true, amount: 0, transactionId: existing.id, countsForRanking: Boolean(existing.counts_for_ranking) });
    }

    const dupTitle = await DB.prepare(
      'SELECT id FROM activity_logs WHERE user_id = ? AND activity_date = ? AND normalized_title = ?'
    ).bind(user.id, activityDate, norm).first();

    const dailyCountRow = await DB.prepare(
      'SELECT COUNT(*) AS cnt FROM xp_transactions WHERE user_id = ? AND activity_date = ? AND counts_for_ranking = 1'
    ).bind(user.id, activityDate).first();
    const dailyCount = Number(dailyCountRow?.cnt || 0);
    const countsForRanking = !dupTitle && dailyCount < MAX_DAILY_SCORED_ACTIVITIES ? 1 : 0;
    const amount = dupTitle ? 0 : XP_PER_COMPLETION;
    const now = new Date().toISOString();
    const txId = crypto.randomUUID();

    await DB.prepare(
      `INSERT OR IGNORE INTO xp_transactions
       (id, user_id, idempotency_key, amount, reason, category, activity_date, counts_for_ranking, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(txId, user.id, idempKey, amount, title, category, activityDate, countsForRanking, now).run();

    await DB.prepare(
      `INSERT OR IGNORE INTO activity_logs
       (id, user_id, task_id, activity_date, title, normalized_title, category, minutes, source, idempotency_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(), user.id, body.taskId || null, activityDate, title, norm,
      category, Math.max(0, Math.min(1440, Number(body.minutes) || 0)), body.source || 'api', idempKey, now,
    ).run();

    return json({
      awarded: amount > 0,
      duplicate: Boolean(dupTitle),
      amount,
      transactionId: txId,
      countsForRanking: Boolean(countsForRanking),
      capped: dailyCount >= MAX_DAILY_SCORED_ACTIVITIES,
    }, 201);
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
      'SELECT id, amount, reason, category, activity_date, counts_for_ranking, created_at FROM xp_transactions WHERE user_id = ? ORDER BY activity_date DESC, created_at DESC LIMIT ? OFFSET ?'
    ).bind(user.id, limit, offset).all();
    return json({
      items: (res.results || []).map((r) => ({
        id: r.id,
        amount: Number(r.amount),
        reason: r.reason,
        category: r.category,
        date: r.activity_date,
        countsForRanking: Boolean(r.counts_for_ranking),
        createdAt: r.created_at,
      })),
      total: Number(totalRow?.n || 0),
      totalXp: Number(totalRow?.total_xp || 0),
      page,
      limit,
    });
  }

  // ── ARENA PRIVACY & PUBLIC PROFILE ────────────────────────────────────────
  if (path === '/api/arena/privacy') {
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    if (request.method === 'GET') {
      const pub = await ensurePublicProfile(DB, user);
      return json({ profile: pub });
    }
    if (request.method === 'PUT') {
      if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
      const parsed = await readJsonBody(request, 8192);
      if (parsed.error) return parsed.error;
      const body = parsed.body || {};
      const current = await ensurePublicProfile(DB, user);

      const username = body.username !== undefined
        ? String(body.username).trim().toLowerCase().replace(/^@/, '')
        : current.username;
      if (!validUsername(username)) {
        return json({ error: 'Username must be 3–24 lowercase letters, numbers, or underscores.', code: 'VALIDATION_ERROR' }, 400);
      }
      const taken = await DB.prepare('SELECT user_id FROM public_profiles WHERE username = ? AND user_id != ?')
        .bind(username, user.id).first();
      if (taken) return json({ error: 'That username is already taken.', code: 'USERNAME_TAKEN' }, 409);

      const displayName = body.displayName !== undefined
        ? String(body.displayName).trim().slice(0, 80)
        : current.displayName;
      if (!displayName) return json({ error: 'Display name is required.', code: 'VALIDATION_ERROR' }, 400);

      const bioPublic = body.bioPublic !== undefined
        ? String(body.bioPublic).trim().slice(0, 140)
        : current.bioPublic;
      // Never allow emails to leak into public bios
      if (/\S+@\S+\.\S+/.test(bioPublic)) {
        return json({ error: 'Please do not include email addresses in your public bio.', code: 'PRIVACY_ERROR' }, 400);
      }

      const avatarColor = body.avatarColor !== undefined && validHex(body.avatarColor)
        ? body.avatarColor
        : current.avatarColor;
      const timezone = body.timezone !== undefined ? safeTimezone(body.timezone) : current.timezone;
      const restDays = body.restDays !== undefined ? sanitizeRestDays(body.restDays) : current.restDays;

      const optIn = body.leaderboardOptIn !== undefined ? Boolean(body.leaderboardOptIn) : current.leaderboardOptIn;
      const isPublic = optIn || (body.isPublic !== undefined ? Boolean(body.isPublic) : current.isPublic);
      if (optIn && !current.leaderboardOptIn && !body.consentAccepted) {
        return json({ error: 'Explicit consent is required to join public rankings.', code: 'CONSENT_REQUIRED' }, 400);
      }
      const consentAt = optIn ? (current.consentAt || new Date().toISOString()) : null;
      const now = new Date().toISOString();

      await DB.prepare(
        `UPDATE public_profiles
         SET username = ?, display_name = ?, avatar_color = ?, bio_public = ?,
             is_public = ?, leaderboard_opt_in = ?, consent_at = ?,
             timezone = ?, rest_days = ?, updated_at = ?
         WHERE user_id = ?`
      ).bind(
        username, displayName, avatarColor, bioPublic,
        optIn ? 1 : (body.isPublic === false ? 0 : (isPublic ? 1 : 0)),
        optIn ? 1 : 0, consentAt,
        timezone, JSON.stringify(restDays), now, user.id,
      ).run();

      await DB.prepare(
        'UPDATE user_preferences SET timezone = ?, rest_days = ?, updated_at = ? WHERE user_id = ?'
      ).bind(timezone, JSON.stringify(restDays), now, user.id).run();

      return json({
        profile: {
          userId: user.id,
          username,
          displayName,
          avatarColor,
          bioPublic,
          isPublic: optIn || (body.isPublic !== false && isPublic),
          leaderboardOptIn: optIn,
          consentAt,
          timezone,
          restDays,
        },
      });
    }
    return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
  }

  // ── LEADERBOARD (Public / Friends / Squad) ────────────────────────────────
  if (path === '/api/arena/leaderboard') {
    if (request.method !== 'GET') return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
    const period = LEADERBOARD_PERIODS.includes(url.searchParams.get('period'))
      ? url.searchParams.get('period')
      : 'weekly';
    const category = LEADERBOARD_CATEGORIES.includes(url.searchParams.get('category'))
      ? url.searchParams.get('category')
      : 'consistent';
    const scope = ['public', 'friends', 'squad'].includes(url.searchParams.get('scope'))
      ? url.searchParams.get('scope')
      : 'public';
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit')) || 20));
    const offset = (page - 1) * limit;

    let blocked = new Set();
    let optedIn = false;
    if (user) {
      blocked = await getBlockedUserSet(DB, user.id);
      const pub = await ensurePublicProfile(DB, user);
      optedIn = pub.leaderboardOptIn && pub.isPublic;
    }

    let userIds = [];
    let requireOptIn = true;

    if (scope === 'friends') {
      if (!user) return json({ error: 'Please sign in to view friends rankings.', code: 'UNAUTHORIZED' }, 401);
      const fRes = await DB.prepare('SELECT friend_id FROM friendships WHERE user_id = ?').bind(user.id).all();
      userIds = [user.id, ...(fRes.results || []).map((r) => r.friend_id)].filter((id) => !blocked.has(id));
      requireOptIn = false;
    } else if (scope === 'squad') {
      if (!user) return json({ error: 'Please sign in to view squad rankings.', code: 'UNAUTHORIZED' }, 401);
      const squadId = url.searchParams.get('squadId') || '';
      if (!squadId) return json({ error: 'squadId is required.', code: 'VALIDATION_ERROR' }, 400);
      const member = await DB.prepare('SELECT user_id FROM squad_members WHERE squad_id = ? AND user_id = ?').bind(squadId, user.id).first();
      if (!member) return json({ error: 'You are not a member of this squad.', code: 'FORBIDDEN' }, 403);
      const mRes = await DB.prepare('SELECT user_id FROM squad_members WHERE squad_id = ?').bind(squadId).all();
      userIds = (mRes.results || []).map((r) => r.user_id).filter((id) => !blocked.has(id));
      requireOptIn = false;
    } else {
      const pRes = await DB.prepare(
        'SELECT user_id FROM public_profiles WHERE leaderboard_opt_in = 1 AND is_public = 1'
      ).bind().all();
      userIds = (pRes.results || []).map((r) => r.user_id).filter((id) => !blocked.has(id));
      requireOptIn = true;
    }

    const ranked = await buildRankedEntries(DB, {
      userIds,
      periodType: period,
      category,
      currentUserId: user?.id || null,
      requireOptIn,
    });

    const topThree = ranked.slice(0, 3);
    const paged = ranked.slice(offset, offset + limit);
    const myRank = user ? (ranked.find((e) => e.userId === user.id) || null) : null;

    return json({
      period,
      category,
      scope,
      selfReported: true,
      disclaimer: 'Activity records are self-reported unless independently verified.',
      optedIn,
      topThree,
      entries: paged,
      myRank,
      total: ranked.length,
      page,
      limit,
      hasMore: offset + limit < ranked.length,
    });
  }

  // ── USER SEARCH (Public opted-in usernames only; never email) ─────────────
  if (path === '/api/arena/users/search') {
    if (request.method !== 'GET') return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const q = (url.searchParams.get('q') || '').trim().toLowerCase().replace(/^@/, '').slice(0, 32);
    if (q.length < 2) return json({ users: [], total: 0 });
    const blocked = await getBlockedUserSet(DB, user.id);
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    const res = await DB.prepare(
      `SELECT user_id, username, display_name, avatar_color, bio_public
       FROM public_profiles
       WHERE is_public = 1 AND user_id != ?
         AND (LOWER(username) LIKE ? ESCAPE '\\' OR LOWER(display_name) LIKE ? ESCAPE '\\')
       ORDER BY username ASC
       LIMIT 20`
    ).bind(user.id, like, like).all();

    const users = (res.results || [])
      .filter((r) => !blocked.has(r.user_id))
      .map((r) => ({
        userId: r.user_id,
        username: r.username,
        displayName: r.display_name,
        avatarColor: r.avatar_color,
        bioPublic: r.bio_public || '',
      }));
    return json({ users, total: users.length });
  }

  // ── FRIENDS & REQUESTS ────────────────────────────────────────────────────
  if (path === '/api/arena/friends') {
    if (request.method !== 'GET') return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);

    const friendsRes = await DB.prepare(
      `SELECT pp.user_id, pp.username, pp.display_name, pp.avatar_color, pp.bio_public, f.created_at
       FROM friendships f
       JOIN public_profiles pp ON pp.user_id = f.friend_id
       WHERE f.user_id = ?
       ORDER BY pp.display_name ASC`
    ).bind(user.id).all();

    const incomingRes = await DB.prepare(
      `SELECT fr.id, fr.from_user_id AS user_id, fr.created_at, pp.username, pp.display_name, pp.avatar_color
       FROM friend_requests fr
       JOIN public_profiles pp ON pp.user_id = fr.from_user_id
       WHERE fr.to_user_id = ? AND fr.status = 'pending'
       ORDER BY fr.created_at DESC`
    ).bind(user.id).all();

    const outgoingRes = await DB.prepare(
      `SELECT fr.id, fr.to_user_id AS user_id, fr.created_at, pp.username, pp.display_name, pp.avatar_color
       FROM friend_requests fr
       JOIN public_profiles pp ON pp.user_id = fr.to_user_id
       WHERE fr.from_user_id = ? AND fr.status = 'pending'
       ORDER BY fr.created_at DESC`
    ).bind(user.id).all();

    const blockedRes = await DB.prepare(
      `SELECT ub.blocked_id AS user_id, ub.created_at, pp.username, pp.display_name
       FROM user_blocks ub
       JOIN public_profiles pp ON pp.user_id = ub.blocked_id
       WHERE ub.blocker_id = ?
       ORDER BY ub.created_at DESC`
    ).bind(user.id).all();

    return json({
      friends: friendsRes.results || [],
      incoming: incomingRes.results || [],
      outgoing: outgoingRes.results || [],
      blocked: blockedRes.results || [],
    });
  }

  if (path === '/api/arena/friends/request') {
    if (request.method !== 'POST') return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
    if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const rateKey = `fr:${user.id}`;
    if (isRateLimited(rateKey)) return json({ error: 'Too many friend requests. Please wait a few minutes.', code: 'RATE_LIMITED' }, 429);

    const parsed = await readJsonBody(request, 4096);
    if (parsed.error) return parsed.error;
    const body = parsed.body || {};
    let target = null;
    if (typeof body.username === 'string' && body.username.trim()) {
      const un = body.username.trim().toLowerCase().replace(/^@/, '');
      target = await DB.prepare('SELECT user_id, is_public FROM public_profiles WHERE username = ?').bind(un).first();
    } else if (typeof body.userId === 'string' && body.userId.trim()) {
      target = await DB.prepare('SELECT user_id, is_public FROM public_profiles WHERE user_id = ?').bind(body.userId.trim()).first();
    }
    if (!target || !target.is_public) return json({ error: 'User not found or profile is private.', code: 'NOT_FOUND' }, 404);
    if (target.user_id === user.id) return json({ error: 'You cannot add yourself as a friend.', code: 'VALIDATION_ERROR' }, 400);

    const blocked = await getBlockedUserSet(DB, user.id);
    if (blocked.has(target.user_id)) return json({ error: 'Unable to send request to this user.', code: 'BLOCKED' }, 403);

    const alreadyFriend = await DB.prepare('SELECT 1 AS ok FROM friendships WHERE user_id = ? AND friend_id = ?')
      .bind(user.id, target.user_id).first();
    if (alreadyFriend) return json({ error: 'You are already friends.', code: 'ALREADY_FRIENDS' }, 409);

    const existingReq = await DB.prepare(
      'SELECT id, from_user_id, status FROM friend_requests WHERE (from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?)'
    ).bind(user.id, target.user_id, target.user_id, user.id).first();
    if (existingReq && existingReq.status === 'pending') {
      return json({ error: existingReq.from_user_id === user.id ? 'Friend request already sent.' : 'This user already sent you a request.', code: 'ALREADY_PENDING' }, 409);
    }

    recordAttempt(rateKey);
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    if (existingReq) {
      await DB.prepare('UPDATE friend_requests SET from_user_id = ?, to_user_id = ?, status = ?, updated_at = ? WHERE id = ?')
        .bind(user.id, target.user_id, 'pending', now, existingReq.id).run();
      return json({ id: existingReq.id, status: 'pending' }, 201);
    }
    await DB.prepare(
      'INSERT INTO friend_requests (id, from_user_id, to_user_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(id, user.id, target.user_id, 'pending', now, now).run();
    return json({ id, status: 'pending' }, 201);
  }

  if (path === '/api/arena/friends/respond') {
    if (request.method !== 'POST') return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
    if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const parsed = await readJsonBody(request, 4096);
    if (parsed.error) return parsed.error;
    const { requestId, action } = parsed.body || {};
    if (!requestId || !['accept', 'decline', 'cancel'].includes(action)) {
      return json({ error: 'Invalid request response.', code: 'VALIDATION_ERROR' }, 400);
    }
    const reqRow = await DB.prepare('SELECT * FROM friend_requests WHERE id = ?').bind(String(requestId)).first();
    if (!reqRow || reqRow.status !== 'pending') return json({ error: 'Friend request not found.', code: 'NOT_FOUND' }, 404);

    const now = new Date().toISOString();
    if (action === 'cancel') {
      if (reqRow.from_user_id !== user.id) return json({ error: 'Not authorized.', code: 'FORBIDDEN' }, 403);
      await DB.prepare('DELETE FROM friend_requests WHERE id = ?').bind(reqRow.id).run();
      return json({ ok: true, status: 'cancelled' });
    }
    if (reqRow.to_user_id !== user.id) return json({ error: 'Not authorized.', code: 'FORBIDDEN' }, 403);
    if (action === 'decline') {
      await DB.prepare('UPDATE friend_requests SET status = ?, updated_at = ? WHERE id = ?').bind('declined', now, reqRow.id).run();
      return json({ ok: true, status: 'declined' });
    }
    // Accept -> bidirectional friendship
    await DB.prepare('UPDATE friend_requests SET status = ?, updated_at = ? WHERE id = ?').bind('accepted', now, reqRow.id).run();
    await DB.prepare('INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)').bind(reqRow.from_user_id, reqRow.to_user_id, now).run();
    await DB.prepare('INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)').bind(reqRow.to_user_id, reqRow.from_user_id, now).run();
    return json({ ok: true, status: 'accepted' });
  }

  const friendDelMatch = path.match(/^\/api\/arena\/friends\/([^/]+)$/);
  if (friendDelMatch && request.method === 'DELETE') {
    if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const friendId = decodeURIComponent(friendDelMatch[1]);
    await DB.prepare('DELETE FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)')
      .bind(user.id, friendId, friendId, user.id).run();
    return json({ ok: true });
  }

  // ── BLOCK & REPORT ────────────────────────────────────────────────────────
  if (path === '/api/arena/block') {
    if (request.method !== 'POST') return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
    if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const parsed = await readJsonBody(request, 4096);
    if (parsed.error) return parsed.error;
    const targetUserId = String(parsed.body?.targetUserId || '').trim();
    if (!targetUserId || targetUserId === user.id) return json({ error: 'Invalid user to block.', code: 'VALIDATION_ERROR' }, 400);
    const now = new Date().toISOString();
    await DB.prepare('INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)').bind(user.id, targetUserId, now).run();
    await DB.prepare('DELETE FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)')
      .bind(user.id, targetUserId, targetUserId, user.id).run();
    await DB.prepare('DELETE FROM friend_requests WHERE (from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?)')
      .bind(user.id, targetUserId, targetUserId, user.id).run();
    return json({ ok: true });
  }

  const unblockMatch = path.match(/^\/api\/arena\/block\/([^/]+)$/);
  if (unblockMatch && request.method === 'DELETE') {
    if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const blockedId = decodeURIComponent(unblockMatch[1]);
    await DB.prepare('DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?').bind(user.id, blockedId).run();
    return json({ ok: true });
  }

  if (path === '/api/arena/report') {
    if (request.method !== 'POST') return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
    if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const rateKey = `rep:${user.id}`;
    if (isRateLimited(rateKey)) return json({ error: 'Too many reports submitted. Please try later.', code: 'RATE_LIMITED' }, 429);
    const parsed = await readJsonBody(request, 4096);
    if (parsed.error) return parsed.error;
    const { targetUserId, reason, details } = parsed.body || {};
    if (!targetUserId || targetUserId === user.id || !REPORT_REASONS.has(reason)) {
      return json({ error: 'Please provide a valid user and reason.', code: 'VALIDATION_ERROR' }, 400);
    }
    recordAttempt(rateKey);
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await DB.prepare(
      'INSERT INTO user_reports (id, reporter_id, target_user_id, reason, details, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(id, user.id, String(targetUserId), reason, String(details || '').trim().slice(0, 500), now).run();
    return json({ ok: true, id }, 201);
  }

  // ── VOLT SQUADS ───────────────────────────────────────────────────────────
  if (path === '/api/arena/squads') {
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    if (request.method === 'GET') {
      const res = await DB.prepare(
        `SELECT s.id, s.name, s.description, s.owner_id, s.invite_code, s.is_private, s.created_at,
                sm.role,
                (SELECT COUNT(*) FROM squad_members sm2 WHERE sm2.squad_id = s.id) AS member_count
         FROM squads s
         JOIN squad_members sm ON sm.squad_id = s.id
         WHERE sm.user_id = ?
         ORDER BY s.created_at DESC`
      ).bind(user.id).all();
      return json({ squads: res.results || [] });
    }
    if (request.method === 'POST') {
      if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
      const parsed = await readJsonBody(request, 4096);
      if (parsed.error) return parsed.error;
      const name = typeof parsed.body?.name === 'string' ? parsed.body.name.trim().slice(0, 60) : '';
      const description = typeof parsed.body?.description === 'string' ? parsed.body.description.trim().slice(0, 200) : '';
      if (name.length < 2) return json({ error: 'Squad name must be at least 2 characters.', code: 'VALIDATION_ERROR' }, 400);
      await ensurePublicProfile(DB, user);
      const id = crypto.randomUUID();
      const inviteCode = randomInviteCode();
      const now = new Date().toISOString();
      await DB.prepare(
        'INSERT INTO squads (id, name, description, owner_id, invite_code, is_private, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)'
      ).bind(id, name, description, user.id, inviteCode, now).run();
      await DB.prepare(
        'INSERT INTO squad_members (squad_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)'
      ).bind(id, user.id, 'owner', now).run();
      return json({
        squad: { id, name, description, owner_id: user.id, invite_code: inviteCode, is_private: 1, role: 'owner', member_count: 1, created_at: now },
      }, 201);
    }
    return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
  }

  if (path === '/api/arena/squads/join') {
    if (request.method !== 'POST') return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
    if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const parsed = await readJsonBody(request, 2048);
    if (parsed.error) return parsed.error;
    const code = typeof parsed.body?.inviteCode === 'string' ? parsed.body.inviteCode.trim().toUpperCase() : '';
    if (!code) return json({ error: 'Invite code is required.', code: 'VALIDATION_ERROR' }, 400);
    const squad = await DB.prepare('SELECT id, name FROM squads WHERE invite_code = ?').bind(code).first();
    if (!squad) return json({ error: 'Invalid or expired squad invite code.', code: 'NOT_FOUND' }, 404);
    await ensurePublicProfile(DB, user);
    await DB.prepare(
      'INSERT OR IGNORE INTO squad_members (squad_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)'
    ).bind(squad.id, user.id, 'member', new Date().toISOString()).run();
    return json({ ok: true, squad });
  }

  const squadLeaveMatch = path.match(/^\/api\/arena\/squads\/([^/]+)\/leave$/);
  if (squadLeaveMatch && request.method === 'POST') {
    if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const squadId = decodeURIComponent(squadLeaveMatch[1]);
    await DB.prepare('DELETE FROM squad_members WHERE squad_id = ? AND user_id = ?').bind(squadId, user.id).run();
    const remain = await DB.prepare('SELECT user_id FROM squad_members WHERE squad_id = ? ORDER BY joined_at ASC LIMIT 1').bind(squadId).first();
    if (!remain) {
      await DB.prepare('DELETE FROM squads WHERE id = ?').bind(squadId).run();
    } else {
      const sq = await DB.prepare('SELECT owner_id FROM squads WHERE id = ?').bind(squadId).first();
      if (sq?.owner_id === user.id) {
        await DB.prepare('UPDATE squads SET owner_id = ? WHERE id = ?').bind(remain.user_id, squadId).run();
        await DB.prepare('UPDATE squad_members SET role = ? WHERE squad_id = ? AND user_id = ?').bind('owner', squadId, remain.user_id).run();
      }
    }
    return json({ ok: true });
  }

  const squadRotateMatch = path.match(/^\/api\/arena\/squads\/([^/]+)\/rotate-invite$/);
  if (squadRotateMatch && request.method === 'POST') {
    if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const squadId = decodeURIComponent(squadRotateMatch[1]);
    const sq = await DB.prepare('SELECT owner_id FROM squads WHERE id = ?').bind(squadId).first();
    if (!sq || sq.owner_id !== user.id) return json({ error: 'Only the squad owner can rotate the invite code.', code: 'FORBIDDEN' }, 403);
    const inviteCode = randomInviteCode();
    await DB.prepare('UPDATE squads SET invite_code = ? WHERE id = ?').bind(inviteCode, squadId).run();
    return json({ inviteCode });
  }

  const squadKickMatch = path.match(/^\/api\/arena\/squads\/([^/]+)\/members\/([^/]+)$/);
  if (squadKickMatch && request.method === 'DELETE') {
    if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const squadId = decodeURIComponent(squadKickMatch[1]);
    const memberId = decodeURIComponent(squadKickMatch[2]);
    const sq = await DB.prepare('SELECT owner_id FROM squads WHERE id = ?').bind(squadId).first();
    if (!sq || sq.owner_id !== user.id) return json({ error: 'Only the squad owner can remove members.', code: 'FORBIDDEN' }, 403);
    if (memberId === user.id) return json({ error: 'Use Leave Squad to exit.', code: 'VALIDATION_ERROR' }, 400);
    await DB.prepare('DELETE FROM squad_members WHERE squad_id = ? AND user_id = ?').bind(squadId, memberId).run();
    return json({ ok: true });
  }

  // ── COMMUNITY & SQUAD CHALLENGES ──────────────────────────────────────────
  if (path === '/api/arena/challenges') {
    if (request.method === 'GET') {
      const uid = user?.id || '';
      const res = await DB.prepare(
        `SELECT c.*,
                s.name AS squad_name,
                (SELECT COUNT(*) FROM challenge_participants cp WHERE cp.challenge_id = c.id) AS participant_count,
                cp_me.progress AS my_progress,
                cp_me.completed_at AS my_completed_at,
                cp_me.joined_at AS my_joined_at
         FROM challenges c
         LEFT JOIN squads s ON s.id = c.squad_id
         LEFT JOIN challenge_participants cp_me ON cp_me.challenge_id = c.id AND cp_me.user_id = ?
         WHERE c.is_system = 1
            OR c.squad_id IN (SELECT squad_id FROM squad_members WHERE user_id = ?)
         ORDER BY c.is_system DESC, c.created_at DESC`
      ).bind(uid, uid).all();

      const items = (res.results || []).map((c) => ({
        id: c.id,
        slug: c.slug,
        title: c.title,
        description: c.description,
        kind: c.kind,
        category: c.category,
        targetValue: Number(c.target_value),
        durationDays: Number(c.duration_days),
        badgeName: c.badge_name,
        badgeIcon: c.badge_icon,
        squadId: c.squad_id,
        squadName: c.squad_name || null,
        isSystem: Boolean(c.is_system),
        participantCount: Number(c.participant_count || 0),
        joined: Boolean(c.my_joined_at),
        progress: Number(c.my_progress || 0),
        completedAt: c.my_completed_at || null,
      }));
      return json({ challenges: items });
    }
    if (request.method === 'POST') {
      if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
      if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
      const parsed = await readJsonBody(request, 4096);
      if (parsed.error) return parsed.error;
      const b = parsed.body || {};
      const title = typeof b.title === 'string' ? b.title.trim().slice(0, 80) : '';
      const description = typeof b.description === 'string' ? b.description.trim().slice(0, 200) : '';
      const squadId = typeof b.squadId === 'string' ? b.squadId.trim() : '';
      const kind = ['active_days', 'category_wins', 'category_minutes'].includes(b.kind) ? b.kind : 'active_days';
      const category = typeof b.category === 'string' ? b.category.trim().slice(0, 32) : 'all';
      const targetValue = Math.max(1, Math.min(10000, Math.round(Number(b.targetValue) || 7)));
      const durationDays = Math.max(1, Math.min(90, Math.round(Number(b.durationDays) || 7)));
      const badgeName = typeof b.badgeName === 'string' && b.badgeName.trim() ? b.badgeName.trim().slice(0, 40) : 'Squad Finisher';

      if (title.length < 3 || !squadId) {
        return json({ error: 'Title (3+ chars) and squadId are required.', code: 'VALIDATION_ERROR' }, 400);
      }
      const member = await DB.prepare('SELECT user_id FROM squad_members WHERE squad_id = ? AND user_id = ?').bind(squadId, user.id).first();
      if (!member) return json({ error: 'You must be a member of that squad.', code: 'FORBIDDEN' }, 403);

      const id = crypto.randomUUID();
      const prefs = await ensureUserPreferences(DB, user.id);
      const startDate = localDateKey(new Date(), prefs.timezone);
      const endDate = shiftDateKey(startDate, durationDays);
      const now = new Date().toISOString();

      await DB.prepare(
        `INSERT INTO challenges
         (id, slug, title, description, kind, category, target_value, duration_days, badge_name, badge_icon, squad_id, creator_id, start_date, end_date, is_system, created_at)
         VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, 'trophy', ?, ?, ?, ?, 0, ?)`
      ).bind(id, title, description, kind, category, targetValue, durationDays, badgeName, squadId, user.id, startDate, endDate, now).run();

      await DB.prepare(
        'INSERT OR IGNORE INTO challenge_participants (challenge_id, user_id, progress, completed_at, joined_at) VALUES (?, ?, 0, NULL, ?)'
      ).bind(id, user.id, now).run();

      return json({ id, title, squadId }, 201);
    }
    return json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
  }

  const chJoinMatch = path.match(/^\/api\/arena\/challenges\/([^/]+)\/join$/);
  if (chJoinMatch && request.method === 'POST') {
    if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const chId = decodeURIComponent(chJoinMatch[1]);
    const ch = await DB.prepare('SELECT id, squad_id, is_system FROM challenges WHERE id = ?').bind(chId).first();
    if (!ch) return json({ error: 'Challenge not found.', code: 'NOT_FOUND' }, 404);
    if (!ch.is_system && ch.squad_id) {
      const member = await DB.prepare('SELECT user_id FROM squad_members WHERE squad_id = ? AND user_id = ?').bind(ch.squad_id, user.id).first();
      if (!member) return json({ error: 'Join the squad first to join this challenge.', code: 'FORBIDDEN' }, 403);
    }
    const now = new Date().toISOString();
    await DB.prepare(
      'INSERT OR IGNORE INTO challenge_participants (challenge_id, user_id, progress, completed_at, joined_at) VALUES (?, ?, 0, NULL, ?)'
    ).bind(chId, user.id, now).run();

    const wsRow = await DB.prepare('SELECT data FROM user_workspaces WHERE user_id = ?').bind(user.id).first();
    if (wsRow?.data) {
      const prefs = await ensureUserPreferences(DB, user.id);
      await refreshUserChallengeProgress(DB, user.id, JSON.parse(wsRow.data), prefs.timezone);
    }
    return json({ ok: true });
  }

  const chLeaveMatch = path.match(/^\/api\/arena\/challenges\/([^/]+)\/leave$/);
  if (chLeaveMatch && request.method === 'POST') {
    if (!isSameOrigin(request, url)) return json({ error: 'Origin not permitted', code: 'CSRF' }, 403);
    if (!user) return json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, 401);
    const chId = decodeURIComponent(chLeaveMatch[1]);
    await DB.prepare('DELETE FROM challenge_participants WHERE challenge_id = ? AND user_id = ?').bind(chId, user.id).run();
    return json({ ok: true });
  }

  return null;
}
