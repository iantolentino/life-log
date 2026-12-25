# Research: Lifelog: Daily Voice Journal

Checked on 2026-12-25 from the App Store page, its screenshots, US reviews and the developer's website. The app itself was not installed, so anything behind sign-in is unseen.

## Basics

| Item | Finding |
|---|---|
| Developer | Michael Perusse, Magic Number LLC |
| Version | 1.0.41, updated 2 days before we checked |
| Needs | iOS 16.4 or later, 102.6 MB |
| Rating | 4.7 from 102 ratings (US), 5.0 from 3 ratings (Philippines) |
| Price (US) | 30-day trial, then $6.99 a month or $34.99 a year. No permanent free plan |
| Sign-in | Google or Apple |

Several other apps are also called Lifelog. The right one has App Store id 6755670819.

## The main loop

1. Tap the microphone and talk, up to 5 minutes. Typing is also possible.
2. The app writes the transcript, makes a title, and draws one black-ink doodle.
3. The doodle appears on that day in the calendar.
4. Open a day to read, listen or search later.

The doodle is the reward. Reviewers mention it far more than the transcript, and several say it is why they kept the habit.

## Screens seen in the screenshots

- **Home:** months scroll down, each day shows its doodle. Counts for days, words and streak sit at the top. Buttons for list, search and profile. Large microphone button at the bottom, with a keyboard button beside it.
- **Day:** opens as a sheet over the calendar. Date, framed doodle, title, time, length, heart, share, play button, sound wave, transcript with the spoken word highlighted, and a button to record more.
- **Widgets:** the current month, and recent days.

## All features found

- Voice and typed entries, plus up to 3 short extra memories a day
- Works offline, then finishes processing when back online
- Any spoken language, detected for each entry. App menus in 10 languages
- Edit title, transcript and date
- Play at 1x, 1.25x, 1.5x or 2x
- Search by word, name or place, and a list of people mentioned most
- Redraw a doodle with a short note, and saved drawing instructions
- Key people and pets, so they look the same each time
- One evening reminder, which can ask about a plan mentioned the day before
- Streaks and totals, favorites, dark mode
- Share an entry as an image or short video
- CSV export, delete an entry, delete the account
- Home Screen widgets, including one that brings back an old day

## How it works behind the scenes

- Supabase stores accounts, audio, text and images.
- AssemblyAI turns speech into text.
- An AI reads the transcript, picks one scene, and an image model draws it. The site does not name these two services.
- Encrypted in transit and at rest, but not end to end.
- Its App Store label says identifiers and usage data may be used for tracking. Its policy lists an ad attribution service.

## What users say

Good: quick (about 2 minutes), the doodle feels like a reward, a month at a glance, helpful for people who forget things.

Asked for or complained about:
- Update the picture when more is added later in the day
- Save the picture to Photos easily
- A summary or rewrite of the recording
- Faces that always looked sad (custom instructions were added after)
- A Continue button hidden off screen during setup (fixed)

Only the reviews on the US page were read. They lean positive, and none is an independent review.

## Sources

- https://apps.apple.com/ph/app/lifelog-daily-voice-journal/id6755670819
- https://apps.apple.com/us/app/lifelog-daily-voice-journal/id6755670819?see-all=reviews&platform=iphone
- https://www.lifelogdoodles.com/ and its /privacy, /terms, /support, /compare and /blog/how-daily-doodles-work pages
