# Kwento

A private voice diary for one person. Talk about your day, and the app writes it down, names it, and makes a small moving doodle of it. It runs in the browser and is made to be added to an iPhone Home Screen.

## How it works

- Entries, recordings and keys are stored on the phone (IndexedDB). There is no account and no database.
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
| `npm test` | Tests for saving, AI steps, backup and the NVIDIA relay |
| `npm run e2e` | Uses the app in a phone-size browser with a fake microphone. First time: `npx playwright install chromium` |
| `npm run build` | Checks types and builds into `dist` |

No environment variables are needed. Keys are typed into Settings inside the app.

## Put it online

Vercel runs the tests and the build on every deploy, and a failed test stops it. To go back to an older version, open the project's Deployments page on Vercel, choose the older one and press "Instant Rollback". Diary entries are on the phone, so a rollback does not touch them.

## Where things are

| Path | What |
|---|---|
| `src/db.ts` | Everything saved on the phone |
| `src/recorder.ts` | Recording, with a safety copy every 2 seconds |
| `src/ai/` | Speech to text, titles and picture choices |
| `src/doodle/` | The doodles, the 16 calendars and the designs |
| `src/scene/` | The words a doodle is made from, and how they are picked |
| `src/ui/` | Screens |
| `api/nvidia.ts` | Passes requests to NVIDIA, which web pages may not call directly |
| `docs/` | Research, plan, limits and design |
