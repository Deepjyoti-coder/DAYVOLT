// Authoritative DAYVOLT scoring engine — pure, deterministic, timezone-aware.
// No body weight, appearance ratings, or sensitive health measurements are ever used.

export const SCORE_WEIGHTS = Object.freeze({
  completion: 40,   // Daily planned goal completion
  consistency: 30,  // Consistent active days
  goals: 20,        // Meaningful goal progress
  streak: 10,       // Streak maintenance
});

export const XP_PER_COMPLETION = 20;
export const MAX_DAILY_SCORED_ACTIVITIES = 6;
export const MAX_DAILY_SCORED_XP = MAX_DAILY_SCORED_ACTIVITIES * XP_PER_COMPLETION; // 120
export const MAX_DAILY_MEANINGFUL_MINUTES = 240;
export const MIN_MEANINGFUL_MINUTES = 10;
export const MAX_REST_DAYS_PER_WEEK = 2;

export const LEADERBOARD_PERIODS = Object.freeze(['weekly', 'monthly', 'all_time']);
export const LEADERBOARD_CATEGORIES = Object.freeze([
  'consistent',
  'study',
  'fitness',
  'skills',
  'comeback',
]);

export function safeTimezone(tz) {
  if (typeof tz !== 'string' || !tz.trim() || tz.length > 64) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz.trim() }).format(new Date());
    return tz.trim();
  } catch {
    return 'UTC';
  }
}

export function sanitizeRestDays(days) {
  if (!Array.isArray(days)) return [];
  const valid = [...new Set(days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))];
  return valid.slice(0, MAX_REST_DAYS_PER_WEEK).sort((a, b) => a - b);
}

export function localDateKey(input = new Date(), timeZone = 'UTC') {
  const tz = safeTimezone(timeZone);
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return localDateKey(new Date(), 'UTC');
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${day}`;
}

export function isValidDateKey(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function shiftDateKey(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function dayOfWeekUTC(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
}

export function diffDays(fromKey, toKey) {
  const [y1, m1, d1] = fromKey.split('-').map(Number);
  const [y2, m2, d2] = toKey.split('-').map(Number);
  const a = Date.UTC(y1, m1 - 1, d1);
  const b = Date.UTC(y2, m2 - 1, d2);
  return Math.round((b - a) / 86400000);
}

export function normalizeTitle(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

export function buildIdempotencyKey(userId, dateKey, keyPart) {
  const clean = String(keyPart || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9:_-]/g, '_')
    .slice(0, 100);
  return `xp:${userId}:${dateKey}:${clean}`;
}

export function periodKeyFor(periodType, dateStr) {
  if (periodType === 'all_time') return 'all_time';
  if (periodType === 'monthly') return dateStr.slice(0, 7); // YYYY-MM
  // ISO-like week start (Monday)
  const dow = dayOfWeekUTC(dateStr);
  const monday = shiftDateKey(dateStr, -((dow + 6) % 7));
  return `w:${monday}`;
}

export function previousPeriodKey(periodType, dateStr) {
  if (periodType === 'all_time') return 'all_time';
  if (periodType === 'monthly') {
    const [y, m] = dateStr.split('-').map(Number);
    const prev = new Date(Date.UTC(y, m - 2, 15));
    return `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, '0')}`;
  }
  const dow = dayOfWeekUTC(dateStr);
  const prevMonday = shiftDateKey(dateStr, -((dow + 6) % 7) - 7);
  return `w:${prevMonday}`;
}

export function matchesLeaderboardCategory(itemCategory, itemTitle, boardCategory) {
  if (boardCategory === 'consistent' || boardCategory === 'comeback' || boardCategory === 'all') return true;
  const c = String(itemCategory || '').toLowerCase();
  const t = String(itemTitle || '').toLowerCase();
  if (boardCategory === 'study') {
    return c === 'study' || /stud(y|ied)|learn|read|exam|course|lecture|revis|math|dsa|\bml\b/.test(t);
  }
  if (boardCategory === 'fitness') {
    return c === 'fitness' || /gym|workout|run|walk|lift|cardio|yoga|stretch|training|push.?up/.test(t);
  }
  if (boardCategory === 'skills') {
    return c === 'career' || /skill|code|coding|project|python|javascript|design|build|portfolio|github|language|write|practice/.test(t);
  }
  return true;
}

function scheduledTasksForDate(tasks, dateStr, boardCategory) {
  const dow = dayOfWeekUTC(dateStr);
  return (tasks || []).filter((t) => {
    if (!t || !isValidDateKey(t.start)) return false;
    if (!matchesLeaderboardCategory(t.category, t.title, boardCategory)) return false;
    if (t.repeat) {
      if (t.start > dateStr) return false;
      if (t.end && isValidDateKey(t.end) && t.end < dateStr) return false;
      if (Array.isArray(t.days) && t.days.length && !t.days.includes(dow)) return false;
      return true;
    }
    return t.start === dateStr;
  });
}

function dedupeDayActivities(logsForDay, boardCategory) {
  const seen = new Set();
  const result = [];
  for (const l of logsForDay) {
    if (!l || !matchesLeaderboardCategory(l.category, l.title, boardCategory)) continue;
    const norm = normalizeTitle(l.title);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    result.push({
      title: l.title,
      normalizedTitle: norm,
      category: l.category || 'life',
      minutes: Math.max(0, Math.min(1440, Number(l.minutes) || 0)),
      taskId: l.taskId || null,
    });
  }
  return result;
}

function computeWindowMetrics({
  dates,
  tasks,
  done,
  restSet,
  boardCategory,
  minStreakTarget,
}) {
  let eligibleDays = 0;
  let activeDays = 0;
  let completionRatioSum = 0;
  let meaningfulPointsSum = 0;
  let scoredXp = 0;
  let meaningfulMinutes = 0;

  for (const d of dates) {
    const isRest = restSet.has(dayOfWeekUTC(d));
    const dayObj = done && typeof done[d] === 'object' && done[d] ? done[d] : {};
    const rawLogs = Object.entries(dayObj).map(([taskId, l]) => ({ ...l, taskId }));
    const uniqueLogs = dedupeDayActivities(rawLogs, boardCategory);
    const cappedLogs = uniqueLogs.slice(0, MAX_DAILY_SCORED_ACTIVITIES);

    const dayMinutes = Math.min(
      MAX_DAILY_MEANINGFUL_MINUTES,
      cappedLogs.reduce((s, l) => s + l.minutes, 0),
    );
    const meaningfulCount = cappedLogs.filter(
      (l) => l.minutes >= MIN_MEANINGFUL_MINUTES || Boolean(l.taskId),
    ).length;

    if (cappedLogs.length > 0) {
      activeDays += 1;
      scoredXp += cappedLogs.length * XP_PER_COMPLETION;
      meaningfulMinutes += dayMinutes;
    }

    if (isRest && cappedLogs.length === 0) {
      // Scheduled rest days are excluded from penalties when user actually rests.
      continue;
    }
    eligibleDays += 1;

    const planned = scheduledTasksForDate(tasks, d, boardCategory);
    const plannedCount = planned.length;
    if (plannedCount > 0) {
      const ratio = Math.min(1, cappedLogs.length / plannedCount);
      completionRatioSum += ratio;
    } else if (cappedLogs.length > 0) {
      // Unplanned meaningful win still counts favorably (capped at 1.0)
      completionRatioSum += Math.min(1, cappedLogs.length / 2);
    }

    // Meaningful goal progress daily signal: blend of capped meaningful count (up to 3) & minutes (up to 60m)
    const countPart = Math.min(1, meaningfulCount / 3);
    const minutePart = Math.min(1, dayMinutes / 60);
    meaningfulPointsSum += 0.55 * countPart + 0.45 * minutePart;
  }

  // Compute best streak within window, ignoring scheduled rest days.
  let bestStreak = 0;
  let currentStreak = 0;
  for (const d of dates) {
    const isRest = restSet.has(dayOfWeekUTC(d));
    const dayObj = done && typeof done[d] === 'object' && done[d] ? done[d] : {};
    const uniqueLogs = dedupeDayActivities(
      Object.entries(dayObj).map(([taskId, l]) => ({ ...l, taskId })),
      boardCategory,
    );
    if (uniqueLogs.length > 0) {
      currentStreak += 1;
      if (currentStreak > bestStreak) bestStreak = currentStreak;
    } else if (!isRest) {
      currentStreak = 0;
    }
  }

  const denom = Math.max(1, eligibleDays);
  const completionPct = Math.min(1, completionRatioSum / denom);
  const consistencyPct = Math.min(1, activeDays / denom);
  const goalSignalPct = Math.min(1, meaningfulPointsSum / denom);
  const streakPct = Math.min(1, bestStreak / Math.max(1, minStreakTarget));

  return {
    eligibleDays,
    activeDays,
    scoredXp,
    meaningfulMinutes,
    bestStreak,
    currentStreak,
    completionPct,
    consistencyPct,
    goalSignalPct,
    streakPct,
  };
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

/**
 * Computes the authoritative 0–100 VOLT Score for a user & leaderboard slice.
 */
export function computeVoltScore({
  tasks = [],
  done = {},
  goals = [],
  periodType = 'weekly',
  category = 'consistent',
  timezone = 'UTC',
  restDays = [],
  createdAt = null,
  referenceDate = null,
}) {
  const tz = safeTimezone(timezone);
  const todayKey = isValidDateKey(referenceDate) ? referenceDate : localDateKey(new Date(), tz);
  const restSet = new Set(sanitizeRestDays(restDays));
  const joinKey = createdAt ? localDateKey(createdAt, tz) : todayKey;

  const pType = LEADERBOARD_PERIODS.includes(periodType) ? periodType : 'weekly';
  const bCat = LEADERBOARD_CATEGORIES.includes(category) ? category : 'consistent';

  if (bCat === 'comeback') {
    const recentDates = Array.from({ length: 7 }, (_, i) => shiftDateKey(todayKey, i - 6));
    const priorDates = Array.from({ length: 7 }, (_, i) => shiftDateKey(todayKey, i - 13));
    const recent = computeWindowMetrics({
      dates: recentDates,
      tasks,
      done,
      restSet,
      boardCategory: 'consistent',
      minStreakTarget: 5,
    });
    const prior = computeWindowMetrics({
      dates: priorDates,
      tasks,
      done,
      restSet,
      boardCategory: 'consistent',
      minStreakTarget: 5,
    });

    const recentBase =
      recent.completionPct * 40 +
      recent.consistencyPct * 30 +
      recent.goalSignalPct * 20 +
      recent.streakPct * 10;
    const priorBase =
      prior.completionPct * 40 +
      prior.consistencyPct * 30 +
      prior.goalSignalPct * 20 +
      prior.streakPct * 10;

    // Reward upward bounce while still requiring meaningful recent activity.
    const delta = Math.max(0, recentBase - priorBase);
    const voltScore = recent.activeDays === 0 ? 0 : round1(Math.min(100, delta * 0.65 + recentBase * 0.55));
    return {
      periodType: pType,
      periodKey: periodKeyFor(pType, todayKey),
      category: bCat,
      voltScore,
      completionScore: round1(recent.completionPct * 40),
      consistencyScore: round1(recent.consistencyPct * 30),
      goalScore: round1(recent.goalSignalPct * 20),
      streakScore: round1(recent.streakPct * 10),
      earnedXp: recent.scoredXp,
      activeDays: recent.activeDays,
      currentStreak: recent.currentStreak,
      bestStreak: recent.bestStreak,
      eligibleDays: recent.eligibleDays,
      meaningfulMinutes: recent.meaningfulMinutes,
      comebackDelta: round1(recentBase - priorBase),
      confidence: recent.eligibleDays < 3 ? 'newcomer' : recent.eligibleDays < 7 ? 'establishing' : 'full',
      selfReported: true,
    };
  }

  let windowLen = 7;
  let minStreakTarget = 7;
  let minFullDays = 3;
  let minFactor = 0.6;
  if (pType === 'monthly') {
    windowLen = 30;
    minStreakTarget = 21;
    minFullDays = 7;
    minFactor = 0.65;
  } else if (pType === 'all_time') {
    const age = Math.max(1, diffDays(joinKey, todayKey) + 1);
    windowLen = Math.min(90, Math.max(7, age));
    minStreakTarget = 30;
    minFullDays = 14;
    minFactor = 0.7;
  }

  // Clamp window start so users aren't penalized before their account existed.
  const rawStart = shiftDateKey(todayKey, -(windowLen - 1));
  const effectiveStart = joinKey > rawStart && joinKey <= todayKey ? joinKey : rawStart;
  const dates = [];
  let cursor = effectiveStart;
  while (cursor <= todayKey && dates.length < 90) {
    dates.push(cursor);
    cursor = shiftDateKey(cursor, 1);
  }

  const metrics = computeWindowMetrics({
    dates,
    tasks,
    done,
    restSet,
    boardCategory: bCat,
    minStreakTarget,
  });

  // Blend in actual goal completion percentage for the meaningful goal component (20%)
  const matchingGoals = (goals || []).filter((g) =>
    g && Number.isFinite(g.target) && g.target > 0 && matchesLeaderboardCategory(g.category, g.title, bCat),
  );
  let goalBonusPct = 0;
  if (matchingGoals.length > 0) {
    const avgProgress = matchingGoals.reduce((sum, g) => {
      const val = Math.max(0, Number(g.current) || 0);
      return sum + Math.min(1, val / g.target);
    }, 0) / matchingGoals.length;
    goalBonusPct = avgProgress;
  }

  const blendedGoalPct = matchingGoals.length > 0
    ? 0.65 * metrics.goalSignalPct + 0.35 * goalBonusPct
    : metrics.goalSignalPct;

  const completionScore = metrics.completionPct * SCORE_WEIGHTS.completion;
  const consistencyScore = metrics.consistencyPct * SCORE_WEIGHTS.consistency;
  const goalScore = blendedGoalPct * SCORE_WEIGHTS.goals;
  const streakScore = metrics.streakPct * SCORE_WEIGHTS.streak;

  const rawTotal = completionScore + consistencyScore + goalScore + streakScore;
  const confidenceFactor = metrics.eligibleDays >= minFullDays
    ? 1
    : minFactor + (1 - minFactor) * (metrics.eligibleDays / minFullDays);
  const voltScore = metrics.activeDays === 0 ? 0 : round1(Math.min(100, rawTotal * confidenceFactor));
  const confidence = metrics.eligibleDays < 3 ? 'newcomer' : metrics.eligibleDays < minFullDays ? 'establishing' : 'full';

  return {
    periodType: pType,
    periodKey: periodKeyFor(pType, todayKey),
    category: bCat,
    voltScore,
    completionScore: round1(completionScore),
    consistencyScore: round1(consistencyScore),
    goalScore: round1(goalScore),
    streakScore: round1(streakScore),
    earnedXp: metrics.scoredXp,
    activeDays: metrics.activeDays,
    currentStreak: metrics.currentStreak,
    bestStreak: metrics.bestStreak,
    eligibleDays: metrics.eligibleDays,
    meaningfulMinutes: metrics.meaningfulMinutes,
    confidence,
    selfReported: true,
  };
}

/**
 * Deterministic leaderboard tie-breaker:
 * 1. VOLT Score DESC
 * 2. Earned XP DESC
 * 3. Active Days DESC
 * 4. Joined At ASC
 * 5. User ID ASC
 */
export function compareLeaderboardEntries(a, b) {
  if (b.voltScore !== a.voltScore) return b.voltScore - a.voltScore;
  if (b.earnedXp !== a.earnedXp) return b.earnedXp - a.earnedXp;
  if (b.activeDays !== a.activeDays) return b.activeDays - a.activeDays;
  const aj = String(a.joinedAt || '');
  const bj = String(b.joinedAt || '');
  if (aj !== bj) return aj.localeCompare(bj);
  return String(a.userId || '').localeCompare(String(b.userId || ''));
}
