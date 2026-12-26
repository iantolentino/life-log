# Lifelog

A private voice diary. Talk about your day, and the app writes it down, names it, and makes a small moving doodle of it. It runs in the browser and is made to be added to an iPhone Home Screen.

## How it works

- Entries, recordings and keys are stored on the phone first (IndexedDB). Several accounts can share a phone, each with its own diary.
- Nothing opens before logging in. After that, the words, moods and doodles are also copied to a Postgres database. Recordings are not. AI keys are not either, unless you share one with the other accounts. A shared key is locked first.
- Speech to text, titles and picture choices use your own free key from Groq or Google. NVIDIA can do titles and pictures only.
- Pictures are drawn by code from a small set of pieces in `src/scene`. The AI only picks which pieces to use. Without a key, words in the entry choose them.
- Backups are one file, saved from Settings.

## Run it

Needs Node 22 or later.

```
npm ci
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Tests for saving, AI steps, backup, sign-in, keeping accounts apart, and copying |
| `npm run e2e` | Uses the app in a phone-size browser with a fake microphone. First time: `npx playwright install chromium` |
| `npm run build` | Checks types and builds into `dist` |

AI keys are typed into Settings inside the app. The online copy needs the variables in `.env.example`. Without them nobody can sign in, so the app does not open. `npm run dev` uses a throwaway database, with the setup code in `server/local.ts`.

## Put it online

Vercel runs the tests and the build on every deploy, and a failed test stops it. To go back to an older version, open the project's Deployments page on Vercel, choose the older one and press "Instant Rollback". A rollback does not touch diary entries. Do not go back to a version before 0.3: it cannot open a diary that 0.3 has updated, and the diary only opens again with a newer version.

The live deploy also runs `server/migrate.ts`, which creates or updates the database tables. Vercel does not back up the diary itself: keep saving backup files from Settings.

## Where things are

| Path | What |
|---|---|
| `src/db.ts` | Everything saved on the phone |
| `src/recorder.ts` | Recording, with a safety copy every 2 seconds |
| `src/ai/` | Speech to text, titles and picture choices |
| `src/doodle/` | The doodles, the 16 calendars and the designs |
| `src/scene/` | The words a doodle is made from, and how they are picked |
| `src/ui/` | Screens |
| `src/accounts.ts`, `src/sync.ts` | Accounts on the phone, and copying to the database |
| `server/`, `api/account.ts`, `api/sync.ts`, `api/keys.ts`, `api/ai.ts` | Sign-in, database and its tables |
| `api/nvidia.ts` | Passes requests to NVIDIA, which web pages may not call directly |
| `docs/` | Research, plan, limits and design |
