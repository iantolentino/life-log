# Lifelog (first called Kwento)

A private voice diary web app. The user talks, the app writes it down, gives it a title, and adds a small picture for the day. Hosted on Vercel, opened on an iPhone, added to the Home Screen.

## Read first, in this order

1. `PROGRESS.md`: where we are, what is decided, what failed. Read it before doing anything.
2. `docs/02-plan.md`: what we are building, and in what order.
3. `docs/03-iphone-and-vercel.md`: platform limits. Read before touching recording, storage or upload.
4. `docs/04-design.md`: our own look.
5. `docs/01-research.md`: what we learned about Lifelog. Background only.

## Rules

- **Original app.** Lifelog is a reference for what a voice diary does. The shown name "Lifelog" is the user's choice. Use our own icon, artwork, colors, layout and wording. Never copy its doodles, icon, screenshots or text into this project.
- **Never lose a recording.** Audio is saved on the phone before any upload or AI step. A failed upload or AI call must leave the entry playable and able to retry.
- **The phone comes first.** Everything is saved on the phone before anything is copied. Only words, moods and doodles may go to the database. Recordings never do. An AI key does only when the user shares it, and then it is locked first (`server/keys.ts`).
- **Nothing private in git.** No key, entry, backup, email, password or setup code. The repo is public.
- **One account never sees another.** Every database query filters by the account id that `signedIn` returns, never by one sent in the body.
- **AI answers are untrusted.** They pass through `readDescription`, `readDrawing` and `cleanScene`. Never insert text as HTML.
- **Change saved data with care.** The only copy is on the user's phone. A new shape needs a version step in `src/db.ts`, and old backups must still open.
- **No loops.** Before trying a fix, check "Tried and failed" in `PROGRESS.md`. After two failed tries at the same idea, write it down there and change approach.
- **Update `PROGRESS.md`** at the end of each piece of work.
- Test on a real iPhone, from the Home Screen icon. A desktop browser does not prove recording works.
- Before pushing: `npm test`, `npm run e2e`, `npm run build`.
