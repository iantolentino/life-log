# Progress

## Now

Version 0.1 is built (2026-12-26). Next is a test on the real iPhone, from the Home Screen icon.

## Decided

| Date | Decision | Why |
|---|---|---|
| 2026-12-25 | Web app on Vercel, added to the iPhone Home Screen | User's request |
| 2026-12-25 | Own name, art, colors and wording | It is our own app, not a copy of Lifelog |
| 2026-12-25 | One user only | User's answer. So: no sign-in and no database |
| 2026-12-25 | Free keys for Groq, Google and NVIDIA, typed into Settings | User's request |
| 2026-12-25 | Pictures built from pieces, not one animation per situation | One animation each would be too many. 12 places, 4 times of day, 4 kinds of weather, 28 things and 8 moods combine into millions |
| 2026-12-26 | Everything stays on the phone, with a backup file | No setup, private. The cost: a lost phone without a backup means a lost diary |
| 2026-12-26 | Address life-log-diary.vercel.app | User's choice. Vercel refused lifelog, lifelogs and daily-logs (already in use). kwento-diary.vercel.app still opens the same app, but each address keeps its own separate diary. Moving needs a backup first |
| 2026-12-26 | Name "Kwento" | Working name, Filipino for "story". Not checked for trademarks. Change it in `index.html`, `public/manifest.webmanifest`, `src/ui`, `src/main.ts` |

## Not used, and why

- **Claude plan usage:** Anthropic's rules keep plan sign-ins for its own apps, and a deployed app needs a separate paid API key. Claude also has no audio input.
- **AI-made pictures:** about $0.034 each. The paper pieces are free and work offline.
- **Supabase:** not needed for one person on one phone. Look again if a second device is wanted.

## Not proven yet

- Real Groq, Google and NVIDIA keys. The tests use stand-in answers. The request formats follow their docs.
- Recording on a real iPhone: 5 minutes, screen lock, phone call, reopening the app.
- How well Taglish is written down.

## Tried and failed

| Date | Tried | What happened | Instead |
|---|---|---|---|
| 2026-12-25 | Fixed NVIDIA model names from its docs | All six were switched off | `api/nvidia.ts` reads the live list and tries the next one |
| 2026-12-25 | Calling NVIDIA straight from the page | NVIDIA does not allow it | The relay in `api/nvidia.ts` |
| 2026-12-26 | Offline mode with plain cache matching | App opened blank, because of the `Vary` header | `ignoreVary: true` in `src/sw.js` |

## Ideas for later

Evening reminder (needs a server), weekly summary, recurring people and pets, copy between devices.
