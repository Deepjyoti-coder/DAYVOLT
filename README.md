# DAYVOLT — Personal Growth OS for Gen Z

Charge your day. Level up your life.  
Founded by **Deepjyoti Saha** · Live: https://dayvolt-rho.vercel.app/

## What's Included

- **Cross-Device Cloud Sync (Vercel + Turso/libSQL)**: Zero-dependency Vercel Serverless API (`api/index.js`) backed by Turso HTTP Pipeline (`server/db-turso.js`). Sign in from any phone, tablet, or laptop and access the exact same tasks, habits, goals, notes, XP, and tour state. Existing on-device data is automatically offered for one-click safe merge into your cloud account.
- **Interactive Onboarding Spotlight Tour** (`public/tour.js`): Automatically launches after first login or guest entry; spotlights Dashboard, Daily Quests, Brain Dump, Schedule, Goals, Progress, and Focus Zone. Restart anytime from **Help & tour** or **Settings & data**. Stored separately per registered user via `/api/preferences`.
- **Guest Experience & Safe Account Merge**: Guests see a clear **Sign In / Create Account** action instead of Profile, explore core features locally, and can safely merge local/guest data into a registered cloud account without duplicates via `POST /api/workspace/merge`.
- **Professional Data Export Center** (`public/export.js`):
  - **Excel Workbook (`.xlsx`)** with 8 organized worksheets and formula-injection escaping.
  - **Branded PDF Progress Report (`.pdf`)** with KPIs, 14-day bar chart, 28-day heatmap, goal bars, and achievements.
  - **Advanced JSON Backup** (export/restore) with strict schema validation, secret stripping, and prototype-pollution protection.
- **Smart Quick Log & Brain Dump** (`public/braindump.js`): Transparent **rule-based parser** (not generative AI) supporting multi-activity sentences, duration extraction, typo tolerance, custom categories, existing task matching, duplicate detection, confirmation preview, and optional voice-to-text with typed fallback.
- **Idempotent XP Ledger** (`/api/xp/award`, `/api/xp/history`): Prevents duplicate XP rewards on retries or concurrent requests.
- **Accounts, Profile & Security**: Salted PBKDF2-SHA-256 password hashing, HttpOnly/SameSite/Lax/Secure cookies, CSRF origin checks, rate limiting, session management, email/password updates, and full account cascade deletion.

## Enable Cross-Device Sync on Vercel (Takes ~2 Minutes)

1. Create a free account and database at **https://turso.tech** (e.g., name it `dayvolt`).
2. Copy the database **URL** (`libsql://...turso.io`) and generate a **Read/Write Auth Token**.
3. Open your **Vercel Dashboard** → **DAYVOLT project** → **Settings** → **Environment Variables**.
4. Add these two variables (for **Production**, **Preview**, and **Development**):
   - `TURSO_DATABASE_URL` = `libsql://your-db-name-your-org.turso.io`
   - `TURSO_AUTH_TOKEN` = *(your token)*
5. Click **Deployments** → **Redeploy** the latest commit.

That's it — DAYVOLT automatically creates all database tables on the first request! Any account created afterward syncs across every device. If you already tracked progress locally on a device before connecting Turso, signing in on that device will offer a one-click **Upload & merge** into your cloud account.

## Project Structure

```text
DAYVOLT/
├── api/
│   └── index.js            # Vercel Serverless Function mounting /api/* -> server/api.js
├── public/
│   ├── index.html          # App shell, nav, mobile nav, modal host
│   ├── style.css           # Dark/lime/purple design system + Tour, Skeletons, Exports
│   ├── app.js              # Core state, routing, auth, guest/local merge, UI views
│   ├── export.js           # Lazy-loaded .xlsx, .pdf, and validated JSON backup engine
│   ├── braindump.js        # Lazy-loaded rule-based NLP parser & voice-to-text helper
│   └── tour.js             # Lazy-loaded interactive spotlight onboarding tour
├── server/
│   ├── api.js              # Zero-dependency Fetch API router (auth, workspace, prefs, XP)
│   ├── db-turso.js         # Zero-dependency Turso/libSQL HTTP adapter + auto-schema init
│   ├── workspace-extras.js # Tour preferences, safe guest merge & idempotent XP ledger
│   ├── schema.sql          # Full backward-compatible SQLite schema
│   └── migrations/
│       └── 001_prefs_and_xp.sql
├── scripts/
│   ├── local-preview.mjs   # Local dev server (public/ + /api/* + SQLite)
│   ├── test.mjs            # End-to-end API, security, auth, merge & XP tests
│   ├── test-turso.mjs      # Turso adapter & auto-schema tests
│   ├── test-exports.mjs    # .xlsx, .pdf & formula-injection tests
│   └── test-braindump.mjs  # Smart Brain Dump parser unit tests
├── .env.example            # Environment variable template (no secrets)
├── vercel.json             # Vercel outputDirectory, /api rewrite & security headers
└── package.json
```

## Run Locally (Full Backend + SQLite)

Requires **Node.js 22+**.

```bash
npm run dev
```

Open **http://127.0.0.1:3000**.

## Verification Commands

```bash
npm run build   # Syntax checks across all frontend, server & Vercel API modules
npm test        # Unit, integration, Turso, export, Brain Dump & API tests
```
