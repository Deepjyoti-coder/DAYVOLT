# DAYVOLT — Charge your day. Level up your life.

A gamified personal growth app that helps you organize your day, build habits, track goals and become a better version of yourself — one small win at a time.

Founder: Deepjyoti Saha

Live app: https://deeptaskscheduler.auralbutterfly2048.chatgpt.site

## Features

- Personalized onboarding, optional starter packs, and editable profile.
- Study, fitness, self-care, career and life categories, plus custom categories.
- Daily quests, weekday/weekend/custom-day recurring habits, one-time tasks, and bulk task creation.
- Brain Dump: rule-based quick logging of activities and minutes, with confirmation.
- Study focus timer, goals, searchable notes, XP, streaks, charts, and energy check-ins.
- Guest browser storage; personal email/password accounts with salted PBKDF2 hashing, server-side sessions, revision-aware saving, and strict per-user data isolation.
- JSON backup import and export.

## Technology stack

- HTML5 + CSS3 + vanilla JavaScript (no frontend framework or external runtime dependencies).
- JavaScript ES module Cloudflare Worker (server-side HTTP API).
- Cloudflare D1 (SQLite) in production, and built-in Node.js `node:sqlite` (`.data/dayvolt.sqlite`) for local development.
- Built-in email/password authentication (Web Crypto PBKDF2-SHA-256 + hashed `HttpOnly` session cookies in SQLite/D1).

## Project structure

```text
level-up-source/
├── web/
│   ├── index.html              # Application shell and navigation
│   ├── style.css               # Responsive theme and all UI styles
│   └── app.js                  # All UI, dashboard, scheduling, logging and state logic
├── worker/
│   └── index.js                # HTTP API, account scoping and D1 persistence
├── drizzle/
│   ├── 0000_accounts.sql       # User workspaces table migration
│   ├── 0001_auth.sql           # Users & sessions tables migration
│   └── meta/_journal.json      # Migration metadata
├── scripts/
│   ├── build.mjs               # Bundles frontend assets into the Worker
│   ├── validate-artifact.mjs    # Validates the built Worker
│   ├── test.mjs                # Backend tests with a mock D1 binding
│   └── local-preview.mjs       # Local development-only guest preview
├── .openai/hosting.json        # Existing Sites project / storage declaration
├── .gitignore
├── package.json
└── README.md
```

## Run locally in VS Code

1. Extract the ZIP and open the extracted folder in VS Code.
2. Install Node.js 22 or newer if you do not have it. Check with `node -v`.
3. Open Terminal > New Terminal in VS Code, or open a PowerShell terminal in the extracted folder.
4. Run:

```bash
npm run dev
```

5. Visit http://127.0.0.1:3000 in your browser to **Create account**, **Sign in**, or **Try as guest**.

No npm install step is needed because the application has no external runtime dependencies. The local server automatically builds the Worker, runs the SQL migrations on `.data/dayvolt.sqlite`, and listens only on your local computer. To stop it, press Ctrl+C.

Each registered account gets its own isolated workspace stored in `.data/dayvolt.sqlite`. Guest progress stays in browser `localStorage`, and guest users can optionally import their local routine when creating/signing into a new account.

## Build and test

```bash
npm run build
npm run validate
npm test
```

The output is generated under `dist/server/index.js`, with a hosting manifest under `dist/.openai/`. The build embeds the HTML, CSS and JavaScript into the Worker; edit the files in `web/` rather than generated files.

The tests verify response serving, anonymous access denial, account isolation, data writes, same-origin protection, and revision conflict handling using a mock D1 database.

## Backend API

| Method | Path | Description |
|---|---|---|
| GET | / | Application |
| GET | /api/session | Reports current authenticated user (`id`, `name`, `email`) from the verified session cookie |
| POST | /api/auth/signup | Creates a new personal account with PBKDF2-hashed password and starts a session |
| POST | /api/auth/login | Verifies credentials and issues an `HttpOnly` session cookie |
| POST | /api/auth/logout | Revokes the session in SQLite/D1 and clears the session cookie |
| POST | /api/auth/logout-all | Logs out all other active devices (or all devices when `includeCurrent` is true) |
| PATCH | /api/auth/profile | Updates the signed-in user's display name and email (email change requires current password) |
| POST | /api/auth/password | Changes the signed-in user's password and revokes other sessions |
| DELETE | /api/auth/account | Permanently deletes the signed-in user's account, sessions, and workspace after password confirmation |
| GET | /api/workspace | Returns the signed-in user's saved workspace and revision |
| PUT | /api/workspace | Validates and stores a workspace with an expected revision |

The client saves a structured JSON document per user containing tasks, completed activity logs keyed by date, notes, goals, mood check-ins, timer state, and profile and category settings. The API derives account identity strictly from the hashed server-side session cookie (never from user-supplied IDs or raw proxy headers). Revision matching prevents silently overwriting edits from another device.

## Database

- `drizzle/0000_accounts.sql` creates `user_workspaces` keyed by `user_id` with JSON data, revision number, and timestamp.
- `drizzle/0001_auth.sql` creates `users` (unique normalized email, display name, salted PBKDF2-SHA-256 password hash) and `sessions` (SHA-256 token hash, `user_id`, expiry timestamp).
- Apply both migrations to Cloudflare D1 before deploying independently.

## Deploy to Cloudflare Workers + D1

Run these commands from `level-up-source/level-up-source/`:

1. Log in to your Cloudflare account:

```bash
npm run cf:login
```

2. Create the D1 database:

```bash
npm run cf:db:create
```

3. Copy the printed `database_id` into `wrangler.jsonc`, replacing `REPLACE_WITH_YOUR_D1_DATABASE_ID`.

4. Apply the SQL migrations (`0000_accounts.sql` and `0001_auth.sql`) to your remote D1 database:

```bash
npm run cf:db:migrate
```

5. Deploy the Worker (this automatically rebuilds `dist/server/index.js` first):

```bash
npm run cf:deploy
```

To test with Wrangler's local D1 simulator before deploying, run `npm run cf:db:migrate:local` and then `npm run cf:dev`.

## Deployment notes

- All auth and workspace write endpoints enforce same-origin checks (`Origin` header).
- Session cookies use `HttpOnly; SameSite=Lax`, and automatically include `Secure` when served over HTTPS.
- Raw `oai-authenticated-*` headers are no longer trusted anywhere.
- In production, add platform rate limiting / WAF rules in front of `/api/auth/*` to complement the Worker's built-in per-isolate throttling.

## Practical limitations

- Brain Dump categorization uses keyword rules, not a live AI model.
- Cloud saving uses a workspace-level JSON record and conflict detection rather than automatic multi-device merge.
- The provided source contains no real user records, session credentials, API keys, or Git credentials.
- The local development server is not intended for production use.
