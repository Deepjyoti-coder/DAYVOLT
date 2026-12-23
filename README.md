# DAYVOLT — Personal Growth OS for Gen Z

Charge your day. Level up your life.  
Founded by **Deepjyoti Saha** · Live: https://dayvolt-rho.vercel.app/

## What's Included

- **Interactive Onboarding Spotlight Tour** (`public/tour.js`): Automatically launches after first login or guest entry; spotlights Dashboard, Daily Quests, Brain Dump, Schedule, Goals, Progress, and Focus Zone. Restart anytime from **Help & tour** or **Settings & data**. Stored separately per registered user via `/api/preferences`.
- **Guest Experience & Safe Account Merge**: Guests see a clear **Sign In / Create Account** action instead of Profile, explore core features locally, and can safely merge guest data into a registered account without duplicates via `POST /api/workspace/merge`.
- **Professional Data Export Center** (`public/export.js`):
  - **Excel Workbook (`.xlsx`)** with 8 organized worksheets (User Summary, Daily Tasks & History, Habits & Routines, Goals & Milestones, Focus Sessions, XP & Level History, Weekly & Monthly Progress, Personal Notes) and formula-injection escaping.
  - **Branded PDF Progress Report (`.pdf`)** with KPIs, 14-day bar chart, 28-day heatmap, goal bars, and achievements.
  - **Advanced JSON Backup** (export/restore) with strict schema validation, secret stripping, and prototype-pollution protection.
- **Smart Quick Log & Brain Dump** (`public/braindump.js`): Transparent **rule-based parser** (not generative AI) supporting multi-activity sentences, duration extraction, typo tolerance, custom categories, existing task matching, duplicate detection, confirmation preview, and optional voice-to-text with typed fallback.
- **Idempotent XP Ledger** (`/api/xp/award`, `/api/xp/history`): Prevents duplicate XP rewards on retries or concurrent requests.
- **Accounts, Profile & Security**: Salted PBKDF2-SHA-256 password hashing, HttpOnly/SameSite/Lax/Secure cookies, CSRF origin checks, rate limiting, session management, email/password updates, and full account cascade deletion.

## Project Structure

```text
DAYVOLT/
├── public/
│   ├── index.html          # App shell, nav, mobile nav, modal host
│   ├── style.css           # Dark/lime/purple design system + Tour, Skeletons, Exports
│   ├── app.js              # Core state, routing, auth, guest merge, UI views
│   ├── export.js           # Lazy-loaded .xlsx, .pdf, and validated JSON backup engine
│   ├── braindump.js        # Lazy-loaded rule-based NLP parser & voice-to-text helper
│   └── tour.js             # Lazy-loaded interactive spotlight onboarding tour
├── server/
│   ├── api.js              # Zero-dependency Fetch API router (auth, workspace, prefs, XP)
│   ├── workspace-extras.js # Tour preferences, safe guest merge & idempotent XP ledger
│   ├── schema.sql          # Full backward-compatible SQLite schema
│   └── migrations/
│       └── 001_prefs_and_xp.sql
├── scripts/
│   ├── local-preview.mjs   # Local dev server (public/ + /api/* + SQLite)
│   ├── test.mjs            # End-to-end API, security, auth, merge & XP tests
│   ├── test-exports.mjs    # .xlsx, .pdf & formula-injection tests
│   └── test-braindump.mjs  # Smart Brain Dump parser unit tests
├── .env.example            # Environment variable template (no secrets)
├── vercel.json             # Vercel outputDirectory & security headers
└── package.json
```

## Run Locally (Full Backend + SQLite)

Requires **Node.js 22+**.

```bash
npm run dev
```

Open **http://127.0.0.1:3000**. Accounts, preferences, XP transactions, and workspace data are saved locally in `.data/dayvolt.sqlite`.

## Verification Commands

```bash
npm run build   # Syntax checks across all frontend & server modules
npm test        # Unit, integration, export, Brain Dump & API tests
```

## Deploy to Vercel

1. Push the repository to GitHub.
2. Import the repository in Vercel (`vercel.json` automatically configures `outputDirectory: "public"` and security headers).
3. Configure environment variables from [`.env.example`](./.env.example).
4. **Persistent Database Note:** Vercel static hosting serves `public/` directly without a shared database. For cross-device cloud sync in production, mount `server/api.js` behind a persistent SQL database adapter (`env.DB` with D1-compatible `.prepare().bind().first()/.all()/.run()` methods — e.g., Cloudflare D1, Turso/libSQL, or Neon Postgres) and run `server/migrations/001_prefs_and_xp.sql` once.

## Database Migration & Rollback

- **Apply migration:** All statements in `server/migrations/001_prefs_and_xp.sql` use `CREATE TABLE IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS`, preserving all existing `users`, `sessions`, and `user_workspaces` rows untouched.
- **Rollback:** Revert the git commit or redeploy the previous Vercel deployment. Original tables (`users`, `sessions`, `user_workspaces`) are never modified destructively.
