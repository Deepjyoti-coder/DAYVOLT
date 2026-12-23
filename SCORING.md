# VOLT Score Rules & Anti-Gaming Specification

DAYVOLT ranks participants on a normalized **0–100 consistency score**, never solely by raw task count or total XP.

> **Transparency:** Activity records are **self-reported** unless independently verified. DAYVOLT never uses body weight, appearance ratings, or sensitive health measurements for public rankings.

## Score Formula (0–100)

| Component | Weight | How it is calculated |
| --- | :---: | --- |
| **Daily planned completion** | **40%** | Average daily completion ratio of scheduled quests inside the window (capped at `1.0` per day). Unplanned meaningful wins are capped fairly. |
| **Consistent active days** | **30%** | Share of eligible window days with at least one meaningful, non-duplicate win. Scheduled rest days are excluded from the denominator. |
| **Meaningful goal progress** | **20%** | Blended signal of meaningful daily activities (≥ 10 minutes or linked to a planned quest) + active goal completion ratio. |
| **Streak maintenance** | **10%** | Longest unbroken active streak within the window, normalized to the window target (`7d` weekly / `21d` monthly / `30d` all-time). Scheduled rest days never break a streak. |

## Category Leaderboards

- **Most Consistent:** Full formula across all life systems.
- **Study Champions:** Filtered to `study` quests and learning/reading/exam activities.
- **Fitness Consistency:** Filtered to `fitness` consistency (duration/attendance only — zero body metrics).
- **Skill Builders:** Filtered to `career` / coding / project / skill-practice activities.
- **Comeback Champions:** Compares the most recent 7 days against the prior 7 days to reward upward rebound (`delta × 0.65 + recentBase × 0.55`, clamped to `0–100`).

## Anti-Gaming & Fairness Guards

1. **Idempotent XP ledger:** Every XP transaction uses a unique `idempotency_key` in `xp_transactions`. Retries or concurrent duplicate requests never award XP twice.
2. **Trivial repeat protection:** Identical normalized activity titles completed multiple times on the same day only count once toward XP and ranking.
3. **Daily scoring cap:** Maximum **6 scored activities/day** (`120 XP/day`) and **240 meaningful minutes/day** count toward leaderboards.
4. **Scheduled rest days:** Users can designate up to **2 rest days/week**. Rest days are never penalized and do not break streaks.
5. **Timezone-aware dates:** Daily cutoffs and streaks are computed using each user's configured IANA timezone (`Intl.DateTimeFormat`).
6. **Newcomer fairness ramp:** Users with fewer eligible days than the ramp threshold (`3d` weekly, `7d` monthly, `14d` all-time) receive a smooth ramp multiplier and a `New` indicator so day-1 entries don't unfairly displace consistent participants.
7. **Historical snapshot locking:** Closed period records in `score_snapshots` with `locked = 1` are never rewritten by retroactive routine edits.
8. **Deterministic tie-breaking:** `voltScore DESC` → `earnedXp DESC` → `activeDays DESC` → `joinedAt ASC` → `userId ASC`.

## Privacy & Consent

- All profiles and progress are **private by default** (`is_public = 0`, `leaderboard_opt_in = 0`).
- Joining public rankings requires explicit consent (`consentAccepted: true`).
- Opting out removes a user from public rankings immediately.
- Emails, private notes, passwords, and tokens are **never** exposed in any public or social API.
