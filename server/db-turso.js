// Zero-dependency Turso / libSQL HTTP Pipeline adapter (Hrana v2).
// Exposes the same D1-compatible interface (.prepare().bind().first()/.all()/.run())
// used by server/api.js and server/arena.js — works natively on Vercel!

export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS user_workspaces (
    user_id TEXT PRIMARY KEY NOT NULL,
    data TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY NOT NULL,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at)`,
  `CREATE TABLE IF NOT EXISTS user_preferences (
    user_id TEXT PRIMARY KEY NOT NULL,
    tour_completed INTEGER NOT NULL DEFAULT 0,
    tour_completed_at TEXT,
    tour_version INTEGER NOT NULL DEFAULT 1,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    rest_days TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS public_profiles (
    user_id TEXT PRIMARY KEY NOT NULL,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    avatar_color TEXT NOT NULL DEFAULT '#b7a3ff',
    bio_public TEXT NOT NULL DEFAULT '',
    is_public INTEGER NOT NULL DEFAULT 0,
    leaderboard_opt_in INTEGER NOT NULL DEFAULT 0,
    consent_at TEXT,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    rest_days TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_public_profiles_optin ON public_profiles(leaderboard_opt_in, is_public)`,
  `CREATE INDEX IF NOT EXISTS idx_public_profiles_username ON public_profiles(username)`,
  `CREATE TABLE IF NOT EXISTS daily_tasks (
    id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    minutes INTEGER NOT NULL DEFAULT 0,
    repeat_flag INTEGER NOT NULL DEFAULT 0,
    days_json TEXT,
    start_date TEXT NOT NULL,
    end_date TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_daily_tasks_user ON daily_tasks(user_id, active)`,
  `CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    task_id TEXT,
    activity_date TEXT NOT NULL,
    title TEXT NOT NULL,
    normalized_title TEXT NOT NULL,
    category TEXT NOT NULL,
    minutes INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'manual',
    idempotency_key TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_activity_logs_user_date ON activity_logs(user_id, activity_date)`,
  `CREATE INDEX IF NOT EXISTS idx_activity_logs_user_cat ON activity_logs(user_id, category, activity_date)`,
  `CREATE TABLE IF NOT EXISTS xp_transactions (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    amount INTEGER NOT NULL,
    reason TEXT NOT NULL,
    category TEXT NOT NULL,
    activity_date TEXT NOT NULL,
    counts_for_ranking INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_xp_user_date ON xp_transactions(user_id, activity_date)`,
  `CREATE INDEX IF NOT EXISTS idx_xp_user_created ON xp_transactions(user_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS score_snapshots (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    period_type TEXT NOT NULL,
    period_key TEXT NOT NULL,
    category TEXT NOT NULL,
    volt_score REAL NOT NULL DEFAULT 0,
    completion_score REAL NOT NULL DEFAULT 0,
    consistency_score REAL NOT NULL DEFAULT 0,
    goal_score REAL NOT NULL DEFAULT 0,
    streak_score REAL NOT NULL DEFAULT 0,
    earned_xp INTEGER NOT NULL DEFAULT 0,
    active_days INTEGER NOT NULL DEFAULT 0,
    rank_position INTEGER,
    rank_delta INTEGER NOT NULL DEFAULT 0,
    confidence TEXT NOT NULL DEFAULT 'full',
    locked INTEGER NOT NULL DEFAULT 0,
    computed_at TEXT NOT NULL,
    UNIQUE(user_id, period_type, period_key, category),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_score_snapshots_lookup ON score_snapshots(period_type, period_key, category, volt_score DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_score_snapshots_user ON score_snapshots(user_id, period_type, period_key)`,
  `CREATE TABLE IF NOT EXISTS friend_requests (
    id TEXT PRIMARY KEY NOT NULL,
    from_user_id TEXT NOT NULL,
    to_user_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(from_user_id, to_user_id),
    FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_friend_requests_to ON friend_requests(to_user_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_friend_requests_from ON friend_requests(from_user_id, status)`,
  `CREATE TABLE IF NOT EXISTS friendships (
    user_id TEXT NOT NULL,
    friend_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, friend_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (friend_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_friendships_friend ON friendships(friend_id)`,
  `CREATE TABLE IF NOT EXISTS squads (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    owner_id TEXT NOT NULL,
    invite_code TEXT NOT NULL UNIQUE,
    is_private INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_squads_owner ON squads(owner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_squads_invite ON squads(invite_code)`,
  `CREATE TABLE IF NOT EXISTS squad_members (
    squad_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    joined_at TEXT NOT NULL,
    PRIMARY KEY (squad_id, user_id),
    FOREIGN KEY (squad_id) REFERENCES squads(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_squad_members_user ON squad_members(user_id)`,
  `CREATE TABLE IF NOT EXISTS challenges (
    id TEXT PRIMARY KEY NOT NULL,
    slug TEXT UNIQUE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'active_days',
    category TEXT NOT NULL DEFAULT 'all',
    target_value INTEGER NOT NULL,
    duration_days INTEGER NOT NULL DEFAULT 7,
    badge_name TEXT NOT NULL DEFAULT '',
    badge_icon TEXT NOT NULL DEFAULT 'trophy',
    squad_id TEXT,
    creator_id TEXT,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    is_system INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (squad_id) REFERENCES squads(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_challenges_squad ON challenges(squad_id)`,
  `CREATE INDEX IF NOT EXISTS idx_challenges_system ON challenges(is_system)`,
  `CREATE TABLE IF NOT EXISTS challenge_participants (
    challenge_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    progress INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    joined_at TEXT NOT NULL,
    PRIMARY KEY (challenge_id, user_id),
    FOREIGN KEY (challenge_id) REFERENCES challenges(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_challenge_participants_user ON challenge_participants(user_id)`,
  `CREATE TABLE IF NOT EXISTS user_blocks (
    blocker_id TEXT NOT NULL,
    blocked_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (blocker_id, blocked_id),
    FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_user_blocks_blocked ON user_blocks(blocked_id)`,
  `CREATE TABLE IF NOT EXISTS user_reports (
    id TEXT PRIMARY KEY NOT NULL,
    reporter_id TEXT NOT NULL,
    target_user_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_user_reports_target ON user_reports(target_user_id)`,
  `CREATE TABLE IF NOT EXISTS focus_sessions (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    label TEXT NOT NULL,
    category TEXT NOT NULL,
    minutes INTEGER NOT NULL,
    session_date TEXT NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_focus_sessions_user ON focus_sessions(user_id, session_date)`,
];

// Backward-compatible additive column upgrades for existing production Turso databases
const COLUMN_MIGRATIONS = [
  `ALTER TABLE user_preferences ADD COLUMN rest_days TEXT NOT NULL DEFAULT '[]'`,
  `ALTER TABLE xp_transactions ADD COLUMN counts_for_ranking INTEGER NOT NULL DEFAULT 1`,
];

function normalizeEndpoint(rawUrl) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('libsql://')) {
    return 'https://' + trimmed.slice('libsql://'.length) + '/v2/pipeline';
  }
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed.endsWith('/v2/pipeline') ? trimmed : trimmed + '/v2/pipeline';
  }
  return '';
}

export function encodeArg(val) {
  if (val === null || val === undefined) return { type: 'null' };
  if (typeof val === 'boolean') return { type: 'integer', value: val ? '1' : '0' };
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { type: 'null' };
    if (Number.isInteger(val)) return { type: 'integer', value: String(val) };
    return { type: 'float', value: val };
  }
  return { type: 'text', value: String(val) };
}

export function decodeCell(cell) {
  if (!cell || cell.type === 'null') return null;
  if (cell.type === 'integer') return Number(cell.value);
  if (cell.type === 'float') return Number(cell.value);
  if (cell.type === 'text') return String(cell.value);
  return cell.value ?? null;
}

function parseResult(resultObj) {
  if (!resultObj) return { rows: [], changes: 0 };
  const cols = Array.isArray(resultObj.cols) ? resultObj.cols.map((c) => c.name) : [];
  const rawRows = Array.isArray(resultObj.rows) ? resultObj.rows : [];
  const rows = rawRows.map((r) => {
    const obj = {};
    for (let i = 0; i < cols.length; i++) obj[cols[i]] = decodeCell(r[i]);
    return obj;
  });
  return {
    rows,
    changes: Number(resultObj.affected_row_count ?? 0),
  };
}

let schemaReadyPromise = null;

export function createTursoDB({ url, authToken, fetchImpl = fetch } = {}) {
  const endpoint = normalizeEndpoint(url);
  if (!endpoint) throw new Error('Invalid TURSO_DATABASE_URL / DATABASE_URL');
  const cleanToken = String(authToken || '').trim();
  const headers = {
    'content-type': 'application/json',
    ...(cleanToken ? { authorization: `Bearer ${cleanToken}` } : {}),
  };

  async function pipeline(requests, { ignoreDuplicateColumn = false } = {}) {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        requests: [...requests, { type: 'close' }],
      }),
    });
    if (!res.ok) {
      const msg = await res.text().catch(() => '');
      throw new Error(`Database HTTP ${res.status}: ${msg.slice(0, 200)}`);
    }
    const payload = await res.json();
    const results = Array.isArray(payload?.results) ? payload.results : [];
    for (const r of results) {
      if (r?.type === 'error') {
        const msg = r.error?.message || 'Database query failed';
        if (ignoreDuplicateColumn && /duplicate column/i.test(msg)) continue;
        throw new Error(msg);
      }
    }
    return results;
  }

  async function ensureSchema() {
    if (!schemaReadyPromise) {
      schemaReadyPromise = (async () => {
        await pipeline(SCHEMA_STATEMENTS.map((sql) => ({ type: 'execute', stmt: { sql } })));
        for (const sql of COLUMN_MIGRATIONS) {
          try {
            await pipeline([{ type: 'execute', stmt: { sql } }], { ignoreDuplicateColumn: true });
          } catch (err) {
            if (!/duplicate column/i.test(err?.message || '')) throw err;
          }
        }
      })().catch((err) => {
        schemaReadyPromise = null;
        throw err;
      });
    }
    return schemaReadyPromise;
  }

  async function execSingle(sql, params) {
    await ensureSchema();
    const results = await pipeline([
      {
        type: 'execute',
        stmt: {
          sql,
          args: params.map(encodeArg),
        },
      },
    ]);
    return parseResult(results[0]?.response?.result);
  }

  return {
    ensureSchema,
    prepare(sql) {
      const makeRunner = (params) => ({
        async first() {
          const { rows } = await execSingle(sql, params);
          return rows[0] ?? null;
        },
        async all() {
          const { rows } = await execSingle(sql, params);
          return { results: rows };
        },
        async run() {
          const { changes } = await execSingle(sql, params);
          return { meta: { changes } };
        },
      });
      return {
        bind(...params) { return makeRunner(params); },
        first() { return makeRunner([]).first(); },
        all() { return makeRunner([]).all(); },
        run() { return makeRunner([]).run(); },
      };
    },
  };
}

export function resetSchemaCacheForTests() {
  schemaReadyPromise = null;
}

export function getCloudDBFromEnv(env = process.env) {
  const url = (env.TURSO_DATABASE_URL || env.DATABASE_URL || env.LIBSQL_URL || env.TURSO_URL || '').trim();
  const authToken = (env.TURSO_AUTH_TOKEN || env.DATABASE_AUTH_TOKEN || env.LIBSQL_AUTH_TOKEN || '').trim();
  if (!url) return null;
  return createTursoDB({ url, authToken });
}
