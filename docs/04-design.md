# Design direction

Built on 2026-12-26 as below. The user has not reviewed it yet.

## What must feel right

- One tap from opening the app to talking.
- Calm. It is often used at night, when tired.
- Something small and pleasant appears after each entry.
- Plain words. No technical terms on screen.

## Our own look

Lifelog is white, with black stick-figure doodles in a calendar grid and blue accents. Ours should not be mistaken for it.

| Part | Ours |
|---|---|
| Picture style | Hand-drawn doodles: one character acts out what the day was about, with lines that move a little. 74 activities, 8 moods, 17 characters. When none fits, the AI draws the object beside the character |
| Colors | The user picks. First design: pale blue paper, dark ink, one coral accent. 16 palettes in `src/doodle/look.ts`, each with a dark version. Text is always ink on paper, never the accent |
| Home | Opens on today: the date, the day's picture and the record button. Earlier days are listed below |
| Calendar | 16 layouts. First design: photos pinned on a clothesline. Changed in Settings, Design |
| Icon | A doodle cat's face |
| Wording | Written by us, short and friendly |

## Name ideas

None has been checked for trademarks or existing apps yet.

- **Kwento**: Filipino for "story"
- **Paper Moon Diary**
- **Hushbook**

## Screens for phase 1

1. Today, with the record button
2. Recording: timer, moving sound level, stop, throw away with a confirmation
3. Day: picture, title, player, words, edit, delete
4. Month
5. Find
6. Settings: keys, language, backup, refresh. Delete everything is inside Privacy

## States to design for

First day with no entries, no internet, microphone blocked, recording cut off, transcript failed, picture failed, upload waiting.
