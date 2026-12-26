import { addDays, clock, dayKey, isDayKey, longDay, monthName, moveMonth, fromKey } from '../dates.js'
import { daysBetween, entriesBetween, entriesOn, findEntries, getDay } from '../db.js'
import { h } from '../dom.js'
import { calendar, type Cell } from '../doodle/calendars.js'
import { doodle, doodleToPng } from '../doodle/draw.js'
import { feelWords } from '../scene/feel.js'
import { pickScene } from '../scene/pick.js'
import { working, wordsOf } from '../ai/process.js'
import { giveFile } from '../backup.js'
import type { Day, Entry } from '../types.js'
import { otherDaySheet, pictureSheet, writeSheet } from './edit.js'
import { entryCard, entryRow } from './entry.js'
import { actionButton, icon } from './kit.js'
import { shareMonth, shareWeek } from './share.js'
import { look } from './theme.js'

export type View = { title: string; tab: string; nodes: (Node | null | false)[]; back?: { href: string; label: string }; tools?: Node[]; /** What stands before and after the title. */ around?: [Node | null, Node | null]; /** On a tablet, the first part sits beside the rest. */ split?: number; /** The sign-in pages: no tabs, nothing else to open. */ door?: boolean }

const thumb = async (day: string) => {
  const found = await getDay(day)
  return found ? doodle(found.scene, day, { who: look().character }) : null
}

const onIphone = /iPhone|iPad|iPod/.test(navigator.userAgent)
const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

const installHint = () => h('aside', { class: 'note' },
  h('strong', {}, 'Add Lifelog to your Home Screen first'),
  h('p', {}, 'Tap the Share button, then “Add to Home Screen”, and open it from there. Your iPhone keeps a separate diary for Safari, so entries made here will not show up in the app.'))

export const safariHint = () => (onIphone && !installed ? installHint() : null)

/** A day with several logs, told in one or two sentences. Without the AI, the titles do that. */
function inShort(day: Day | undefined, entries: Entry[]) {
  if (entries.length < 2) return null
  const written = day?.summary?.of === wordsOf(entries) ? day.summary.text : null
  const busy = !written && entries.some((e) => working.has(e.id))
  const titles = entries.map((e) => e.title)
  return h('section', { class: 'note', 'aria-label': 'Your day in short' }, h('strong', {}, 'Your day in short'),
    h('p', { class: busy ? 'busy' : '' }, busy ? 'Reading all your logs…' : written ?? `${titles.slice(0, -1).join(', ')} and ${titles.at(-1)}.`),
    h('p', { class: 'hint' }, `From ${entries.length} logs`))
}

/** The six days before today, each one a way in, even when it is empty. */
async function pastDays(today: string) {
  const keys = [6, 5, 4, 3, 2, 1].map((by) => addDays(today, -by))
  const [days, entries] = await Promise.all([daysBetween(keys[0], today), entriesBetween(keys[0], keys[5])])
  const scenes = new Map(days.map((d) => [d.day, d.scene]))
  const picture = (key: string) => (scenes.has(key) ? doodle(scenes.get(key)!, key, { who: look().character }) : null)
  const newest = entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).sort((a, b) => b.day.localeCompare(a.day))
  return h('section', { class: 'section' },
    h('div', { class: 'heading' }, h('h2', {}, 'Past 6 days'),
      days.length > 0 && h('button', { class: 'pill cancel', type: 'button', 'aria-label': 'Share your week', onClick: shareWeek }, icon('share'), 'Share week')),
    h('div', { class: 'past' }, ...keys.map((key) => h('a', { href: `#/day/${key}`, 'aria-label': `${longDay(key)}${scenes.has(key) ? '' : ', empty'}` },
      h('span', { class: 'hint' }, fromKey(key).toLocaleDateString('en-GB', { weekday: 'short' })), h('span', { class: `spot ${scenes.has(key) ? '' : 'none'}` }, picture(key)), h('b', {}, String(fromKey(key).getDate()))))),
    newest.length > 0 && h('div', { class: 'group' }, ...newest.map((e) => entryRow(e, picture(e.day)))))
}

export async function todayView(): Promise<View> {
  const today = dayKey()
  const [day, entries, past] = await Promise.all([getDay(today), entriesOn(today), pastDays(today)])
  const who = look().character
  return {
    title: 'Today', tab: 'today', split: 5,
    nodes: [
      h('p', { class: 'date' }, longDay(today)),
      safariHint(),
      day ? h('a', { class: 'stage', href: `#/day/${today}`, 'aria-label': 'Open today' }, doodle(day.scene, today, { who, size: 'l', moving: true, label: true }))
        : h('div', { class: 'stage' }, doodle(pickScene('', new Date()), today, { who, size: 'l', moving: true, alone: true })),
      !entries.length && h('p', { class: 'lead' }, 'How was your day? Tap the microphone and talk. A doodle of your day appears here.'),
      h('div', { class: 'center' }, h('button', { class: 'quiet', type: 'button', onClick: () => writeSheet(dayKey(), () => {}) }, icon('pen'), entries.length ? 'Write more' : 'Write instead')),
      inShort(day, entries),
      ...entries.map(entryCard),
      past,
    ],
  }
}

export async function monthView(month: string): Promise<View> {
  const today = dayKey()
  const [days, entries] = await Promise.all([daysBetween(`${month}-01`, `${month}-31`), entriesBetween(`${month}-01`, `${month}-31`)])
  const scenes = new Map(days.map((d) => [d.day, d.scene]))
  const hearts = new Set(entries.filter((e) => e.favorite).map((e) => e.day))
  const first = fromKey(`${month}-01`)
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const cells = Array.from({ length: count }, (_, i): Cell => {
    const key = `${month}-${String(i + 1).padStart(2, '0')}`
    return { key, day: i + 1, scene: scenes.get(key) ?? null, favorite: hearts.has(key), today: key === today, future: key > today }
  })
  const kind = look().calendar
  // These show every day, so an empty month still has something to tap.
  const showsAll = kind === 'month' || kind === 'house' || kind === 'train' || kind === 'phone'
  const atEnd = month >= today.slice(0, 7)
  const arrow = (by: number, name: string, sign: 'back' | 'next') => h('a', { class: 'round button', href: `#/month/${moveMonth(month, by)}`, 'aria-label': name }, icon(sign))
  return {
    title: monthName(month), tab: 'month',
    around: [arrow(-1, 'Month before', 'back'), atEnd ? null : arrow(1, 'Month after', 'next')],
    tools: [
      ...(days.length ? [h('button', { class: 'quiet round', type: 'button', 'aria-label': 'Share month', onClick: () => shareMonth(month) }, icon('share'))] : []),
      h('button', { class: 'quiet', type: 'button', onClick: () => otherDaySheet(month) }, icon('month'), 'Open selected date'),
    ],
    nodes: [
      days.length > 0 && h('p', { class: 'date' }, `${days.length} ${days.length === 1 ? 'day' : 'days'} with a story`),
      days.length || showsAll ? calendar(kind, look().character, cells, first.getDay()) : h('div', { class: 'stage small' }, doodle(pickScene('', new Date()), month, { who: look().character, size: 'm', moving: true, alone: true })),
      !days.length && h('p', { class: 'hint center' }, month === today.slice(0, 7) ? 'No entries yet this month. Your first doodle will show up here.' : 'No entries in this month.'),
    ],
  }
}

export async function dayView(day: string): Promise<View> {
  if (!isDayKey(day) || day > dayKey()) return lostView()
  const [found, entries] = await Promise.all([getDay(day), entriesOn(day)])
  const who = look().character
  return {
    title: longDay(day), tab: 'month', back: { href: `#/month/${day.slice(0, 7)}`, label: monthName(day) }, split: 2,
    nodes: [
      found ? h('div', { class: 'stage' }, doodle(found.scene, day, { who, size: 'l', moving: true, label: true })) : null,
      found ? h('div', { class: 'center' },
        h('button', { class: 'quiet', type: 'button', onClick: () => pictureSheet(day) }, icon('picture'), 'Change doodle'),
        actionButton('Save as photo', 'Making it…', async () => void (await giveFile(await doodleToPng(found.scene, day, who), `lifelog-${day}.png`)), 'quiet')) : null,
      inShort(found, entries),
      ...entries.map(entryCard),
      !entries.length && h('p', { class: 'lead' }, 'Nothing saved for this day yet.'),
      h('div', { class: 'center' }, h('button', { class: entries.length ? 'quiet' : 'main', type: 'button', onClick: () => writeSheet(day, () => {}) }, icon('pen'), entries.length ? 'Write more' : 'Write about this day')),
    ],
  }
}

const PAGE = 7
const search = { text: '', hearts: false, limit: PAGE }

export async function findView(): Promise<View> {
  const results = h('div', { class: 'stack', 'aria-live': 'polite' })
  let round = 0
  const run = async () => {
    const mine = ++round
    const words = search.text.toLowerCase().split(/\s+/).filter(Boolean)
    const found = await findEntries((e) => {
      const all = `${e.title} ${e.text} ${feelWords(e.feel).join(' ')}`.toLowerCase()
      return (!search.hearts || e.favorite) && words.every((w) => all.includes(w))
    }, search.limit + 1)
    const rows = await Promise.all(found.slice(0, search.limit).map(async (e) => entryRow(e, await thumb(e.day))))
    if (mine !== round) return
    const nothing = search.text ? `Nothing found for “${search.text}”. Try one shorter word.` : search.hearts ? 'No favorites yet. Tap the heart on an entry to keep it here.' : 'Your entries will be listed here once you add one.'
    results.replaceChildren(rows.length ? h('div', { class: 'group' }, ...rows) : h('p', { class: 'lead' }, nothing),
      ...(found.length > search.limit ? [h('div', { class: 'center' }, h('button', { class: 'pill cancel', type: 'button', onClick: more }, 'Show more'))] : []))
  }
  const more = async () => {
    const shown = search.limit
    search.limit += PAGE
    await run()
    // The button moved down, so the keyboard goes on from the first new entry.
    results.querySelectorAll<HTMLElement>('.group > a')[shown]?.focus({ preventScroll: true })
  }
  let wait: ReturnType<typeof setTimeout>
  const input = h('input', { type: 'search', value: search.text, 'aria-label': 'A word, a name or a feeling', placeholder: 'A word, a name or a feeling', autocapitalize: 'none', enterkeyhint: 'search' })
  input.addEventListener('input', () => {
    search.text = input.value.trim()
    search.limit = PAGE
    clearTimeout(wait)
    wait = setTimeout(run, 200)
  })
  const hearts = h('input', { type: 'checkbox', class: 'switch', 'aria-label': 'Favorites only', checked: search.hearts, onChange: () => ((search.hearts = hearts.checked), (search.limit = PAGE), void run()) })
  await run()
  return {
    title: 'Find', tab: 'find',
    tools: [h('label', { class: 'only' }, h('span', {}, 'Favorites'), hearts)],
    nodes: [h('label', { class: 'search' }, icon('find'), input), results],
  }
}

export const lostView = (): View => ({
  title: 'Page not found', tab: '',
  nodes: [h('p', { class: 'lead' }, 'There is nothing here.'), h('a', { class: 'main button', href: '#/' }, 'Go to today')],
})

export const brokenView = (): View => ({
  title: 'The diary could not open', tab: '',
  nodes: [
    h('p', { class: 'lead' }, 'Your entries are not deleted. Close the app fully and open it again. If you are in a private window, open the app in a normal one.'),
    h('button', { class: 'main', type: 'button', onClick: () => location.reload() }, 'Try again'),
    h('p', { class: 'hint' }, `Checked at ${clock(new Date().toISOString())}`),
  ],
})
