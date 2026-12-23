// DAYVOLT Smart Quick Log & Brain Dump — transparent rule-based parser.
// NOT generative AI. Extracts activities, durations, life categories (including custom ones),
// matches existing daily tasks with confidence levels, and flags duplicates/ambiguities.

const BASE_KEYWORDS = {
  selfcare: [
    'skincare', 'skin', 'face', 'wash', 'moisturizer', 'moisturise', 'groom', 'grooming',
    'hair', 'sunscreen', 'spf', 'shower', 'beard', 'selfcare', 'self care', 'hygiene',
    'bath', 'brush', 'floss', 'lip', 'serum', 'cleanser',
  ],
  fitness: [
    'gym', 'workout', 'exercise', 'lift', 'lifting', 'weights', 'walk', 'walking',
    'run', 'running', 'jog', 'cardio', 'training', 'train', 'yoga', 'stretch',
    'stretching', 'mobility', 'fitness', 'steps', 'dumbbell', 'pushup', 'pushups',
    'squat', 'squats', 'cycling', 'swim', 'hiit', 'pilates', 'sports', 'football', 'basketball',
  ],
  study: [
    'study', 'studied', 'studying', 'learn', 'learned', 'learning', 'lecture', 'lectures',
    'revision', 'revise', 'revised', 'class', 'exam', 'read', 'reading', 'book', 'course',
    'math', 'maths', 'dsa', 'ml', 'ai', 'python', 'java', 'javascript', 'sql', 'physics',
    'chemistry', 'biology', 'homework', 'assignment', 'notes', 'flashcards', 'practice', 'tutorial',
  ],
  career: [
    'project', 'code', 'coding', 'coded', 'program', 'programming', 'github', 'git',
    'commit', 'linkedin', 'intern', 'internship', 'job', 'apply', 'applied', 'portfolio',
    'resume', 'cv', 'client', 'business', 'startup', 'interview', 'deploy', 'build', 'built',
    'design', 'figma', 'website', 'app', 'feature', 'debug', 'work',
  ],
  life: [
    'reflect', 'reflection', 'journal', 'journaling', 'plan', 'planning', 'sleep', 'nap',
    'clean', 'cleaned', 'room', 'laundry', 'meditate', 'meditated', 'meditation', 'breathe',
    'cook', 'cooked', 'meal', 'water', 'hydrate', 'family', 'friends', 'rest', 'break',
    'tidy', 'groceries', 'errands', 'gratitude',
  ],
};

function normText(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(s) {
  return normText(s).split(' ').filter((w) => w.length >= 2);
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

function fuzzyWordMatch(token, keyword) {
  if (token === keyword) return 1.0;
  if (token.length >= 4 && keyword.length >= 4) {
    if (token.startsWith(keyword.slice(0, 4)) && Math.abs(token.length - keyword.length) <= 4) return 0.78;
    const dist = levenshtein(token, keyword);
    if (dist <= 1) return 0.88;
    if (dist === 2 && Math.max(token.length, keyword.length) >= 6) return 0.72;
  }
  return 0;
}

export function extractDurationMinutes(raw) {
  const s = String(raw || '').toLowerCase();

  // "2 hours 30 minutes" / "1h 15m" / "2.5 hrs"
  const combo = s.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr|h)(?:\s*(?:and\s*)?(\d+)\s*(?:minutes?|mins?|min|m))?\b/i);
  if (combo) {
    const mins = Math.round(Number(combo[1]) * 60 + Number(combo[2] || 0));
    return Math.min(1440, Math.max(0, mins));
  }
  if (/\bhalf\s+(?:an\s+)?hour\b/i.test(s)) return 30;
  if (/\bquarter\s+(?:of\s+)?(?:an\s+)?hour\b/i.test(s)) return 15;
  if (/\b(?:an|one)\s+hour\b/i.test(s)) return 60;
  if (/\btwo\s+hours?\b/i.test(s)) return 120;
  if (/\bthree\s+hours?\b/i.test(s)) return 180;

  const onlyMin = s.match(/(\d+)\s*(?:minutes?|mins?|min|m)\b/i);
  if (onlyMin) return Math.min(1440, Math.max(0, Number(onlyMin[1])));

  return 0;
}

function cleanTitle(raw) {
  let t = String(raw || '')
    .trim()
    .replace(/^(?:i\s+)?(?:also\s+|then\s+|just\s+|finally\s+)?/i, '')
    .replace(/[.!?]+$/, '')
    .trim();
  if (!t) return '';
  return (t.charAt(0).toUpperCase() + t.slice(1)).slice(0, 150);
}

function detectCategory(raw, systems = []) {
  const tokens = tokenize(raw);
  const full = normText(raw);
  let bestId = 'life';
  let bestScore = 0;

  // 1. Check custom user-defined categories first (giving exact name matches high priority)
  for (const sys of (systems || [])) {
    if (!sys?.id || !sys?.name) continue;
    const sysName = normText(sys.name);
    if (!sysName) continue;
    if (full.includes(sysName)) {
      const sc = 2.4;
      if (sc > bestScore) { bestScore = sc; bestId = sys.id; }
    }
    const sysTokens = tokenize(sysName);
    for (const tk of tokens) {
      for (const st of sysTokens) {
        const m = fuzzyWordMatch(tk, st);
        if (m * 2.0 > bestScore) { bestScore = m * 2.0; bestId = sys.id; }
      }
    }
  }

  // 2. Check built-in keyword banks
  const availableIds = new Set((systems || []).map((s) => s.id));
  for (const [catId, words] of Object.entries(BASE_KEYWORDS)) {
    const targetId = availableIds.has(catId) ? catId : (systems?.[0]?.id || catId);
    let score = 0;
    for (const kw of words) {
      if (kw.includes(' ')) {
        if (full.includes(kw)) score += 1.6;
        continue;
      }
      let bestWord = 0;
      for (const tk of tokens) {
        const m = fuzzyWordMatch(tk, kw);
        if (m > bestWord) bestWord = m;
      }
      score += bestWord;
    }
    if (score > bestScore) { bestScore = score; bestId = targetId; }
  }

  return {
    category: bestId,
    confidenceScore: bestScore,
    confidence: bestScore >= 1.2 ? 'high' : bestScore >= 0.7 ? 'medium' : 'low',
  };
}

function similarityScore(entryNorm, taskTitle) {
  const taskNorm = normText(taskTitle);
  if (!entryNorm || !taskNorm) return 0;
  if (entryNorm === taskNorm) return 1.0;
  if (entryNorm.includes(taskNorm) || taskNorm.includes(entryNorm)) return 0.9;
  const eTokens = tokenize(entryNorm);
  const tTokens = tokenize(taskNorm);
  if (!eTokens.length || !tTokens.length) return 0;
  let hits = 0;
  for (const tt of tTokens) {
    if (tt.length < 3) continue;
    let best = 0;
    for (const et of eTokens) {
      const m = fuzzyWordMatch(et, tt);
      if (m > best) best = m;
    }
    hits += best;
  }
  const denom = Math.max(1, tTokens.filter((w) => w.length >= 3).length);
  return Math.min(0.95, hits / denom);
}

export function splitActivities(text) {
  return String(text || '')
    .split(/\s*(?:[\n;]+|,(?!\d)|\s+\band\b\s+|\s+\bthen\b\s+|\s+\balso\b\s+|\s+\bplus\b\s+)\s*/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2)
    .slice(0, 20);
}

/**
 * Parses a Brain Dump sentence into structured, reviewable activity proposals.
 */
export function parseBrainDump(text, { systems = [], dailyTasks = [], completedLogs = {} } = {}) {
  const parts = splitActivities(text);
  const completedList = Object.entries(completedLogs || {}).map(([id, l]) => ({
    id,
    title: l?.title || '',
    norm: normText(l?.title || ''),
    category: l?.category || 'life',
  }));
  const usedTaskIds = new Set();
  const seenBatchNorms = new Set();

  return parts.map((raw, idx) => {
    const title = cleanTitle(raw);
    const norm = normText(title);
    const minutes = extractDurationMinutes(raw);
    const catInfo = detectCategory(raw, systems);

    // Match against existing incomplete daily tasks first
    let bestTask = null;
    let bestTaskScore = 0;
    for (const t of (dailyTasks || [])) {
      if (!t?.id || completedLogs?.[t.id] || usedTaskIds.has(t.id)) continue;
      let sc = similarityScore(norm, t.title);
      if (t.category === catInfo.category) sc += 0.12;
      if (sc > bestTaskScore) {
        bestTaskScore = sc;
        bestTask = t;
      }
    }

    const matchedTask = bestTask && bestTaskScore >= 0.62 ? bestTask : null;
    if (matchedTask) usedTaskIds.add(matchedTask.id);

    // Duplicate detection (against already completed tasks today OR earlier in same dump)
    const dupCompleted = completedList.find((c) => similarityScore(norm, c.title) >= 0.85);
    const dupInBatch = seenBatchNorms.has(norm) || [...seenBatchNorms].some((prev) => similarityScore(norm, prev) >= 0.9);
    const isDuplicate = Boolean(dupCompleted || dupInBatch);
    const duplicateReason = dupCompleted
      ? `Already logged today as "${dupCompleted.title}"`
      : dupInBatch
        ? 'Duplicate item in this entry'
        : '';

    seenBatchNorms.add(norm);

    const category = matchedTask ? matchedTask.category : catInfo.category;
    const confidence = isDuplicate
      ? 'duplicate'
      : matchedTask && bestTaskScore >= 0.85
        ? 'high'
        : catInfo.confidence;

    const uncertain = confidence === 'low';

    return {
      index: idx,
      raw,
      title,
      category,
      minutes: minutes || (matchedTask?.minutes ? Number(matchedTask.minutes) : 0),
      matchedTaskId: matchedTask ? matchedTask.id : null,
      matchedTaskTitle: matchedTask ? matchedTask.title : null,
      confidence,
      isDuplicate,
      duplicateReason,
      uncertain,
      includeByDefault: !isDuplicate && !uncertain,
      estimatedXp: isDuplicate ? 0 : 20,
    };
  });
}

/**
 * Optional browser Voice-to-Text helper with graceful typed-input fallback.
 */
export function isVoiceInputSupported() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function startVoiceCapture({ onResult, onError, onEnd, lang = 'en-US' } = {}) {
  const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
  if (!SR) {
    onError?.('Voice input is not supported in this browser. Please type your activities.');
    return null;
  }
  const recognition = new SR();
  recognition.lang = lang;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || '';
    if (transcript) onResult?.(transcript);
  };
  recognition.onerror = (event) => {
    const msg = event?.error === 'not-allowed'
      ? 'Microphone permission denied. You can still type your log.'
      : 'Could not capture voice. Please try typing instead.';
    onError?.(msg);
  };
  recognition.onend = () => onEnd?.();
  try {
    recognition.start();
    return recognition;
  } catch {
    onError?.('Could not start voice capture. Please type your log.');
    return null;
  }
}
