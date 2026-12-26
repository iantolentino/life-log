# Progress

## Now

Version 0.7 (2026-12-26): shared pictures look like the chosen design, and writing works above the iPhone keyboard.

- **Name:** the user asked for "Lifelog" instead of "Kwento" in the app and the tab. Internal names (`kwento` storage, `KWENTO-BACKUP-1`, cookies) stay, because changing them would hide saved diaries.
- **Feelings:** weather, mood and emotions can be picked while writing or editing. All optional. A choice wins over the AI (`src/scene/feel.ts`).
- **Accounts:** Settings, Accounts. Each account has its own storage on the phone (`src/accounts.ts`). Switching reloads the page. There is no password between accounts on one phone, and the app says so.
- **Online copy:** Settings, Online copy. Words, moods and doodles are copied to Postgres. Recordings are not. `src/sync.ts` sends changes when it can, `server/diary.ts` keeps the latest change of each entry.
- **New look (0.5, 2026-12-26):** light or dark at the top of Design, and Font inside Design. Both are part of `Look`, so each account has its own. `localStorage` only keeps the last theme, to avoid a flash while opening, green save / gray cancel / red delete buttons, past 6 days on Today, share the week or month as a picture (`src/ui/share.ts`), pages slide by direction (`slide` in `src/main.ts`), sheets rise from below, a clear sign-out question.
- **Local copy for the user:** `LOCAL_DB=.local-db npx vite preview --port 4180`. `LOCAL_DB` keeps its accounts after a restart. The folder is not in git.
- **Log in page:** Register and Forgot password below, an eye to show the password, and an email check with "Did you mean" (`src/email.ts`).
- **Several logs in one day:** the AI reads them all, writes one short summary and picks one doodle (`src/ai/prompt.ts`). The summary stays on the phone that made it (`Day.summary`), because the database has no place for it. It is shown only while it matches the words (`wordsOf`). Without a key the titles are joined instead.
- **Calendar page**: one row holds the arrows, the month name, Share and "Select date". On a phone both buttons are icons only. A month only ever shows its own days.
- **A redraw waits until the finger is up** (`fingerUp` in `src/main.ts`), so a tap right after saving is not lost.
- **Light is "only light"** (`src/ui/theme.ts`), because some phone browsers darken light pages by themselves. `e2e/forced-dark.spec.ts` checks it. The log in page keeps the last theme.
- **Changing tabs** fades and rises gently, and the mark glides to the new tab. Opening a page, going back and changing months still slide.
- **Tablet and larger**: the side menu stands in the middle, and the top row ends where the cards end. On Today and on a day, the title, doodle and buttons stand in the middle too and stay put while the words scroll (`--edge` in `src/style.css`). "Your day in short" shows only inside a day, not on Today.
- **After 12 hours away**, someone logged in sees the icon for 2 seconds (`src/ui/greet.ts`). Not on shorter breaks, not on the log in page.
- **The AI sums up first**, then names the entry, then picks the doodle (`src/ai/prompt.ts`). It is told what each choice draws. The summary only shows on days with several logs. Not yet tried with a real key.
- **Shared pictures** look like the design the user picked. The real calendar (month) or `src/doodle/week.ts` (week) is built out of sight and painted shape by shape by `src/ui/paint.ts`, because Safari does not safely turn a page into a picture. A new calendar look must use only what `paint.ts` knows: boxes, borders, rings, turns, text and drawings. The month shows only doodles and moods.
- **The shared week says what happened in at most 3 words a day.** The AI gives them (`words`, kept on the phone in `Day.summary`). Without them, `src/scene/words.ts` takes them from the titles. One switch turns the words off.
- **Keyboard:** while it is up, a sheet fills only the part of the screen that can be seen (`followKeyboard` in `src/ui/kit.ts`), so "What happened?" stays in sight.
- **Edit and Delete** on an entry are icons only.
- **74 ready-made doodles** (`src/doodle/acts.ts`), with English and Tagalog words in `src/scene/pick.ts`. They work without a key. In "Change the doodle" they stand in groups (`GROUPS`).
- **The AI draws the rest.** When nothing on the lists fits, the first answer names one object (`draw`) and a second question asks for its shapes. Only that name is sent. `src/scene/own.ts` checks every shape, makes it fit beside the character and keeps it under 2.6 KB, inside the day's `scene` (no new table). The same object on the same day is not drawn twice. "Let the app choose" draws it again. Tried only with sample answers, not with a real key.
- **Select date** is a small calendar to tap. The backup reminder is on the Backup page only. The story count stands centered above the calendar.
- **Shared AI key** (approved by the user on 2026-12-26, with the new table `shared_keys` and `KEY_SECRET` in Vercel): one account shares a key and every account can use it through `api/ai.ts`. It is locked with `KEY_SECRET` (`server/keys.ts`) and never sent back. A user's own key is used first. If `KEY_SECRET` changes, shared keys must be added again. Design, theme and font are never shared.
- **Find** lists 7 entries, then 7 more with each "Show more". The favorites switch is at the top right.
- **Refresh the app** in Settings clears the saved app files and loads the live version (`src/ui/refresh.ts`). The diary, keys and login stay. It does nothing without internet.
- **Sign-in first (0.4, 2026-12-26):** nothing opens before signing in (`mustSignIn` in `src/sync.ts`, checked in `src/main.ts`). A signed-in phone stays signed in and opens offline. Another email on the same phone always gets its own diary.
- **Midnight:** the page moves to the new day, month and year by itself. New entries always use the phone's own date.
- **Tablets:** from 46rem wide, tabs on the left and the doodle beside the words.
- Do not go back to one set of small icons drawn with different pens (prototypes 1 to 16). The user was not satisfied with it.

## Next

1. **Shared AI key**: the user adds their key in Settings, AI key, with "Let all accounts use it" on. Then check that the partner's account can use it.
2. The partner's account.
3. A design picked on one device is not copied to the user's other devices. That would need a place in the database.

The user has an account in the live database since 2026-12-26. Never change or delete its data.

Done on 2026-12-26: Neon connected to `kwento-diary`, `SETUP_CODE_HASH` set for Production, tables created by the deploy. A new setup code needs a new hash there and a redeploy.

An email when the password changes was asked for as optional. It needs an email service and is not built. Changing the password works in Settings, Online copy.

## Decided

| Date | Decision | Why |
|---|---|---|
| 2026-12-25 | Web app on Vercel, added to the iPhone Home Screen | User's request |
| 2026-12-25 | Own name, art, colors and wording | It is our own app, not a copy of Lifelog |
| 2026-12-25 | One user only | User's answer. So: no sign-in and no database. Replaced on 2026-12-26 by accounts |
| 2026-12-25 | Free keys for Groq, Google and NVIDIA, typed into Settings | User's request |
| 2026-12-25 | Pictures built from pieces, not one animation per situation | One animation each would be too many. 12 places, 4 times of day, 4 kinds of weather, 28 things and 8 moods combine into millions |
| 2026-12-26 | Everything stays on the phone, with a backup file | No setup, private. The cost: a lost phone without a backup means a lost diary |
| 2026-12-26 | Address life-log-diary.vercel.app | User's choice. Vercel refused lifelog, lifelogs and daily-logs (already in use). kwento-diary.vercel.app still opens the same app, but each address keeps its own separate diary. Moving needs a backup first |
| 2026-12-26 | Doodle design 20, with the others in Settings | User's choice |
| 2026-12-26 | Name "Lifelog" in the app | User's request. Same name as the App Store app that inspired it, so pick another one before sharing it publicly |
| 2026-12-26 | Neon Postgres through Vercel for the online copy | Free plan, one bill and one login with Vercel. Supabase free projects pause after a week without use |
| 2026-12-26 | Email and password (10 or more characters), with a setup code for the first account | The site is public. The code keeps strangers from making accounts, and also resets a forgotten password |
| 2026-12-26 | Sign-in is required before anything opens | User's request |
| 2026-12-26 | The latest change to an entry wins | Simple, and enough for one person with two devices |

## Not used, and why

- **Claude plan usage:** Anthropic's rules keep plan sign-ins for its own apps, and a deployed app needs a separate paid API key. Claude also has no audio input.
- **AI-made pictures:** about $0.034 each. The doodles are free and work offline.

## Not proven yet

- Copying entries to the real Neon database. Sign-in checks there work. Copying is tested with the same queries in a small local Postgres (PGlite).
- Real Groq, Google and NVIDIA keys. The tests use stand-in answers. The request formats follow their docs.
- Recording on a real iPhone: 5 minutes, screen lock, phone call, reopening the app.
- How well Taglish is written down.
- The keyboard and the Day field on a real iPhone. The tests use a stand-in for the keyboard and the Safari engine on Windows.
- The AI's 3 words for a day, with a real key.

## Tried and failed

| Date | Tried | What happened | Instead |
|---|---|---|---|
| 2026-12-26 | Sliding pages with the browser's View Transitions | The Safari engine crashed at sign-in | `slide` in `src/main.ts` moves a copy of the old page |
| 2026-12-25 | Fixed NVIDIA model names from its docs | All six were switched off | `api/nvidia.ts` reads the live list and tries the next one |
| 2026-12-25 | Calling NVIDIA straight from the page | NVIDIA does not allow it | The relay in `api/nvidia.ts` |
| 2026-12-26 | Offline mode with plain cache matching | App opened blank, because of the `Vary` header | `ignoreVary: true` in `src/sw.js` |
| 2026-12-26 | All tests of both kinds at the same time | Slow password checks made good tests fail | Run `npm test`, then `npm run e2e` |

## Ideas for later

Email when the password changes, evening reminder (needs a server), weekly summary, recurring people and pets.
