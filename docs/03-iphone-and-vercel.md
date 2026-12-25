# iPhone and Vercel limits

Checked on 2026-12-25. "Reported" means a bug report or forum post. "Documented" means an official page.

## Recording on iPhone

| Problem | Status | What we do |
|---|---|---|
| MP4 recordings could lose their ending on iOS 26 | Fixed in iOS 26.2, per the bug thread | Ask for iOS 26.2 or later. Compare the saved length with the timer and warn if they differ |
| Very short recording chunks came out empty | Fixed in WebKit, iOS release not stated | Use chunks of 1000 ms or more |
| Microphone lost when the screen locks or the app goes to the background | Reported, current state unclear | Treat it as expected. Keep the screen awake, save chunks as they arrive, stop cleanly and keep what was recorded |
| Microphone permission asked again | Reported for Home Screen apps | Show a clear message and a retry button |
| Recording fails after reopening the app | Reported, Apple thread could not be read | Test in phase 0 |

Notes:
- Keeping the screen awake works in Home Screen apps from iOS 18.4. The lock ends when the app is hidden, so ask again on return.
- Choose the format with `MediaRecorder.isTypeSupported()`. Do not assume one format.

## Saving on the phone

- Safari can delete a site's saved data after 7 days of Safari use without a visit. WebKit said in 2020 that Home Screen apps use their own counter and should not lose data this way.
- Data can still be removed when the phone is low on space. Ask for `navigator.storage.persist()`, and check the answer.
- So the phone copy is a safety net, not the only copy. Upload soon after recording.
- A database freeze was reported on iOS 26 in Home Screen apps that use push notifications. Fixed in WebKit in June 2026, iOS release not stated. Add a timeout to database writes before adding reminders.

## Reminders

Push notifications work from iOS 16.4, only after the app is added to the Home Screen, and only after the user taps a button to allow them.

## Vercel (Hobby plan)

- A request to a function can be at most 4.5 MB. Five minutes at 128 kbps is about 4.8 MB, so it would fail.
- **Upload audio straight from the phone to file storage**, not through a Vercel function. Record at about 64 kbps.
- A function can run for up to 300 seconds.
- Vercel's own file storage includes 1 GB. Going over the limit blocks access for 30 days.

## Supabase (free plan)

- 500 MB database, 1 GB files, 50 MB per file.
- A project pauses after 1 week without activity. Daily use avoids this, a long break does not.

## Sources

- https://bugs.webkit.org/show_bug.cgi?id=299164 (lost endings)
- https://bugs.webkit.org/show_bug.cgi?id=301507 (empty chunks)
- https://bugs.webkit.org/show_bug.cgi?id=315804 (database freeze)
- https://bugs.webkit.org/show_bug.cgi?id=254545 (screen awake)
- https://developer.apple.com/forums/thread/797987 (recording in Home Screen apps, only seen in search results)
- https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/ and https://webkit.org/blog/14403/updates-to-storage-policy/
- https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- https://vercel.com/docs/functions/limitations and https://vercel.com/docs/vercel-blob/usage-and-pricing
- https://supabase.com/pricing
