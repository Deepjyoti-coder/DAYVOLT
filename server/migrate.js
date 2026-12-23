// Built-in community challenge definitions (NO fake users or fake stats).
import { localDateKey, shiftDateKey } from './scoring.js';

export const SYSTEM_CHALLENGES = [
  {
    id: 'sys-7day-consistency',
    slug: 'seven-day-consistency',
    title: '7-Day Consistency Challenge',
    description: 'Log at least one meaningful win every active day for 7 days.',
    kind: 'active_days',
    category: 'all',
    target_value: 7,
    duration_days: 7,
    badge_name: 'Spark Locked',
    badge_icon: 'flame',
  },
  {
    id: 'sys-study-streak',
    slug: 'study-streak',
    title: 'Study Streak Challenge',
    description: 'Complete 5 study sessions to build momentum and deep focus.',
    kind: 'category_wins',
    category: 'study',
    target_value: 5,
    duration_days: 14,
    badge_name: 'Scholar Pulse',
    badge_icon: 'book',
  },
  {
    id: 'sys-skill-builder',
    slug: 'skill-building',
    title: 'Skill-Building Challenge',
    description: 'Log 180 focused minutes building projects or practicing skills.',
    kind: 'category_minutes',
    category: 'career',
    target_value: 180,
    duration_days: 14,
    badge_name: 'Builder Surge',
    badge_icon: 'bolt',
  },
];

export async function ensureSystemChallenges(DB) {
  const today = localDateKey(new Date(), 'UTC');
  const end = shiftDateKey(today, 365);
  const now = new Date().toISOString();
  for (const ch of SYSTEM_CHALLENGES) {
    await DB.prepare(
      `INSERT OR IGNORE INTO challenges
       (id, slug, title, description, kind, category, target_value, duration_days, badge_name, badge_icon, squad_id, creator_id, start_date, end_date, is_system, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, 1, ?)`
    ).bind(
      ch.id,
      ch.slug,
      ch.title,
      ch.description,
      ch.kind,
      ch.category,
      ch.target_value,
      ch.duration_days,
      ch.badge_name,
      ch.badge_icon,
      today,
      end,
      now,
    ).run();
  }
}
