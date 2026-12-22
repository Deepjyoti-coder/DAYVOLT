# DAYVOLT — Charge your day. Level up your life.

A gamified personal growth app that helps you organize your day, build habits, track goals and become a better version of yourself — one small win at a time.

Founder: Deepjyoti Saha

## Features

- Personal accounts (Sign up, Sign in, Log out, Log out all other devices, Change password, Delete account).
- Full **Profile** management page: display name, bio/motto, customizable avatar color, email updates, and personal stats.
- Personalized onboarding, optional starter packs, and customizable life systems.
- Daily quests, recurring habits (daily/weekdays/weekends/custom days), one-time tasks, and bulk task creation.
- Brain Dump quick logger, Focus timer, goals (manual or auto-tracked), searchable notes, XP, streaks, charts, and energy check-ins.
- JSON backup import and export.

## Project structure

```text
DAYVOLT/
├── public/                 # Static frontend served directly by Vercel
│   ├── index.html
│   ├── style.css
│   └── app.js
├── server/                 # Zero-dependency API handler & SQLite schema
│   ├── api.js
│   └── schema.sql
├── scripts/
│   ├── local-preview.mjs   # Local dev server (serves public/ + /api/* + SQLite)
│   └── test.mjs            # End-to-end API & auth tests
├── vercel.json             # Vercel outputDirectory: "public" & security headers
├── package.json
└── README.md
```

## Deploy to Vercel

1. Push this repo to GitHub.
2. In Vercel, import the repository.
3. `vercel.json` automatically configures `outputDirectory: "public"` — click **Deploy**.

> **Note on storage when deployed statically on Vercel:** Without an attached database, Vercel serves `public/` statically. Accounts created on the static deployment still use salted PBKDF2-SHA-256 password hashing with isolated per-account workspaces, stored in the user's browser (`localStorage`) and labeled **On this device**. For cross-device cloud sync in production, connect a persistent database (e.g., Supabase, Neon Postgres, or Turso) and mount `server/api.js` as a serverless API.

## Run locally (with real SQLite backend)

Requires Node.js 22+.

```bash
npm run dev
```

Open **http://127.0.0.1:3000** (or **http://localhost:3000**). Local accounts and progress are stored in `.data/dayvolt.sqlite` using `server/schema.sql`.

## Run tests

```bash
npm test
```
