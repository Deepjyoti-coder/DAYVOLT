# DAYVOLT — Personal Growth OS for Gen Z

Charge your day. Level up your life.  
Founded by **Deepjyoti Saha** · Live: https://dayvolt-rho.vercel.app/

## What's Included

- **Cross-Device Cloud Sync (Vercel + Turso/libSQL)**: Zero-dependency Vercel Serverless API (`api/index.js`) backed by Turso HTTP Pipeline (`server/db-turso.js`). Accounts, tasks, habits, notes, goals, XP, tour state, and VOLT Arena rankings sync live across every device.
- **VOLT Arena** (`public/arena.js`, `server/arena.js`, `server/scoring.js`):
  - Public, Friends, and Private **VOLT Squads** leaderboards (Weekly / Monthly / All-time across 5 categories).
  - Normalized **0–100 VOLT Score** (see [SCORING.md](./SCORING.md)) with anti-gaming caps, idempotent XP ledger, rest days, timezone handling, and **zero fake users**.
  - Friend search by public `@username`, requests, community & squad challenges, achievement badges, blocking, and reporting.
  - **Private by default** with explicit opt-in consent and instant opt-out.
- **Interactive Onboarding Spotlight Tour** (`public/tour.js`): 8-step walkthrough covering Dashboard, Daily Quests, Brain Dump, Schedule, Goals, Progress, Focus Zone, and VOLT Arena. Restart anytime from **Help & tour** or **Settings & data**.
- **Guest Experience & Safe Account Merge**: Guests see a clear **Sign In / Create Account** action instead of Profile and can safely upload/merge local data into a cloud account without duplicates.
- **Professional Data Export Center** (`public/export.js`): 8-sheet `.xlsx` workbook (formula-injection safe), branded `.pdf` progress report, and validated advanced JSON backup.
- **Smart Quick Log & Brain Dump** (`public/braindump.js`): Transparent **rule-based parser** (not generative AI) with multi-activity splitting, durations, typo tolerance, custom categories, task matching, duplicate detection, and optional voice-to-text.

## Verification Commands

```bash
npm run build   # Syntax checks across all frontend, server & Vercel API modules
npm test        # Turso adapter, scoring, exports, Brain Dump & E2E API tests
```

## Run Locally

```bash
npm run dev
```

Open **http://127.0.0.1:3000**.
