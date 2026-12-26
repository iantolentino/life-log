# Plan

> Written before the build. What was really chosen is in `PROGRESS.md`: no sign-in, no Supabase, free keys, and pictures drawn by code. Phases 1 and 2 are built.

## Goal

Open the app from the iPhone Home Screen, tap once, talk for a minute or two, and have the day saved with text, a title and a picture.

## Phases

**Phase 0: recording test.** One page on Vercel that records, saves on the phone, and plays back. Test it on the user's iPhone from the Home Screen icon: 1 minute, 5 minutes, screen lock, a phone call, closing and reopening. Do this first, because recording is the riskiest part.

**Phase 1: useful every day**
- Sign in
- Record or type an entry
- Save on the phone first, then upload, with a clear "not uploaded yet" state and retry
- Transcript and title
- Picture for the day
- Month view, day view and playback
- Edit and delete

**Phase 2: worth looking back on**
- Search, favorites
- Highlight words during playback
- Add more to a day and refresh its picture from the whole day (Lifelog users asked for this)
- Save the picture to Photos, export everything

**Phase 3: nice to have**
- Evening reminder
- Streaks, "on this day"
- Recurring people and pets
- Short summary of a week or month

**Not possible as a web app:** Home Screen widgets. They need a native iPhone app.

## Suggested tools

| Job | Suggestion | Why |
|---|---|---|
| App | Next.js on Vercel | Fits Vercel, one project for screens and server code |
| Sign-in, database, audio files | Neon Postgres for words only (2026-12-26) | Free plan through Vercel. Audio stays on the phone |
| Speech to text | ElevenLabs Scribe v2 | Supports Filipino and gives the time of each word |
| Title and scene | A small AI text model | Short text job. Pick the model and check its price at phase 1 |
| Picture | User's choice, below | |

### Speech to text compared

| Service | Price per hour | Filipino/Tagalog |
|---|---|---|
| ElevenLabs Scribe v2 | $0.20 | Yes, listed at 5 to 10% word errors |
| AssemblyAI Universal-2 | $0.15 | Yes, listed at 10 to 25% word errors |
| Groq Whisper large v3 | $0.111 | Whisper is multilingual. The page read did not give Tagalog accuracy |
| Groq Whisper v3 turbo | $0.04 | Same as above |

These are the companies' own accuracy figures. Mixed Tagalog and English was not covered, so test it with real recordings.

### Picture options

| Option | Cost | Trade-off |
|---|---|---|
| A. AI picture | About $0.034 each | Shows what really happened that day. Needs a paid key |
| B. Drawn by code | Free | A pattern from the date, mood and topic. Pretty, but does not show the story |

The $0.034 price came from a summary of Google's price page. Check it again before use.

## Cost for one person

One 2-minute entry a day, for 30 days:
- Speech to text: 60 minutes, about $0.20
- AI pictures: 30, about $1.01
- Title and scene: expected to be small, not priced yet
- Total: a bit over $1.20 a month with AI pictures, or about $0.20 without

Storage: 2 minutes at 64 kbps is about 1 MB, so about 350 MB a year. The free Supabase plan has 1 GB of files.

If other people can sign up, every one of them spends our money. That needs a daily limit per person before the link is shared.

## Price sources

- https://elevenlabs.io/pricing/api and https://elevenlabs.io/docs/overview/capabilities/speech-to-text
- https://www.assemblyai.com/pricing and https://www.assemblyai.com/docs/pre-recorded-audio/supported-languages
- https://console.groq.com/docs/speech-to-text
- https://ai.google.dev/gemini-api/docs/pricing
- https://supabase.com/pricing
