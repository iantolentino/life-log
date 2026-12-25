import { clock, dayKey, isDayKey, longDay, monthName, moveMonth, fromKey } from '../dates.js'
import { daysBetween, entriesBetween, entriesOn, findEntries, getDay, getSettings, countEntries } from '../db.js'
import { h } from '../dom.js'
import { drawEmptyDay, drawScene, sceneToPng } from '../scene/draw.js'
import { skyAt } from '../scene/pick.js'
import { giveFile } from '../backup.js'
import { pictureSheet, writeSheet } from './edit.js'
import { entryCard, entryRow } from './entry.js'
import { actionButton, icon } from './kit.js'
import { recordSheet } from './record.js'

export type View = { title: string; tab: string; nodes: (Node | null | false)[] }

const thumb = async (day: string) => {
  const found = await getDay(day)
  return found ? drawScene(found.scene, day, { still: true, crop: true }) : null
}

const onIphone = /iPhone|iPad|iPod/.test(navigator.userAgent)
const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

const installHint = () => h('aside', { class: 'note' },
  h('strong', {}, 'Add Kwento to your Home Screen first'),
  h('p', {}, 'Tap the Share button, then “Add to Home Screen”, and open it from there. Your iPhone keeps a separate diary for Safari, so entries made here will not show up in the app.'))

async function backupHint() {
  const { lastBackupAt } = await getSettings()
  const days = lastBackupAt ? (Date.now() - Date.parse(lastBackupAt)) / 86_400_000 : Infinity
  if (days < 14 || (await countEntries()) < 5) return null
  return h('aside', { class: 'note' }, h('strong', {}, lastBackupAt ? 'Time for a new backup' : 'Your diary has no backup yet'),
    h('p', {}, 'It lives only on this phone. Save a copy to Files so a lost phone doesn’t mean a lost diary.'), h('a', { href: '#/settings' }, 'Back up in Settings'))
}

export async function todayView(): Promise<View> {
  const today = dayKey()
  const [day, entries, recent, backup] = await Promise.all([getDay(today), entriesOn(today), findEntries((e) => e.day < today, 6), backupHint()])
  const rows = await Promise.all(recent.map(async (e) => entryRow(e, await thumb(e.day))))
  const talk = h('button', { class: 'main big', type: 'button', onClick: () => recordSheet(() => {}) }, icon('mic'), entries.length ? 'Add more to today' : 'Talk about today')
  return {
    title: longDay(today), tab: 'today',
    nodes: [
      onIphone && !installed && installHint(),
      h('div', { class: 'stage hero' }, day ? h('a', { href: `#/day/${today}`, 'aria-label': 'Open today' }, drawScene(day.scene, today)) : drawEmptyDay(skyAt(new Date()), today)),
      !entries.length && h('p', { class: 'lead' }, 'Tell it how your day went. Your picture appears here.'),
      h('div', { class: 'talk' }, talk, h('button', { class: 'quiet', type: 'button', onClick: () => writeSheet(today, () => {}) }, icon('pen'), 'Write instead')),
      ...entries.map(entryCard),
      backup,
      rows.length > 0 && h('section', {}, h('h2', { class: 'section' }, 'Earlier'), h('div', { class: 'list' }, ...rows)),
    ],
  }
}

export async function monthView(month: string): Promise<View> {
  const from = `${month}-01`
  const to = `${month}-31`
  const today = dayKey()
  const [days, entries] = await Promise.all([daysBetween(from, to), entriesBetween(from, to)])
  const scenes = new Map(days.map((d) => [d.day, d.scene]))
  const hearts = new Set(entries.filter((e) => e.favorite).map((e) => e.day))
  const first = fromKey(from)
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const cells: Node[] = Array.from({ length: first.getDay() }, () => h('span'))
  for (let i = 1; i <= count; i++) {
    const key = `${month}-${String(i).padStart(2, '0')}`
    const scene = scenes.get(key)
    const label = `${longDay(key)}${scene ? '' : ', empty'}${hearts.has(key) ? ', favorite' : ''}`
    const inside = [h('span', { class: 'num' }, String(i)), scene && drawScene(scene, key, { still: true, crop: true }), hearts.has(key) && h('span', { class: 'mark' }, icon('heart'))]
    cells.push(key > today ? h('span', { class: 'tile future' }, ...inside)
      : h('a', { class: `tile ${scene ? 'full' : ''} ${key === today ? 'today' : ''}`, href: `#/day/${key}`, 'aria-label': label }, ...inside))
  }
  const atEnd = month >= today.slice(0, 7)
  const summary = days.length ? `${days.length} ${days.length === 1 ? 'day' : 'days'} with a story` : month === today.slice(0, 7) ? 'No entries yet this month. Your first picture will show up here.' : 'No entries in this month.'
  return {
    title: monthName(month), tab: 'month',
    nodes: [
      h('div', { class: 'row between' },
        h('a', { class: 'quiet button', href: `#/month/${moveMonth(month, -1)}` }, icon('back'), 'Earlier'),
        atEnd ? null : h('a', { class: 'quiet button', href: `#/month/${moveMonth(month, 1)}` }, 'Later', icon('next'))),
      h('div', { class: 'grid heads', 'aria-hidden': 'true' }, ...['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => h('span', {}, d))),
      h('div', { class: 'grid' }, ...cells),
      h('p', { class: 'hint' }, summary),
    ],
  }
}

export async function dayView(day: string): Promise<View> {
  if (!isDayKey(day) || day > dayKey()) return lostView()
  const [found, entries] = await Promise.all([getDay(day), entriesOn(day)])
  const isToday = day === dayKey()
  return {
    title: longDay(day), tab: isToday ? 'today' : 'month',
    nodes: [
      h('a', { class: 'quiet button back', href: `#/month/${day.slice(0, 7)}` }, icon('back'), monthName(day)),
      found ? h('div', { class: 'stage' }, drawScene(found.scene, day)) : null,
      found ? h('div', { class: 'row' },
        h('button', { class: 'plain', type: 'button', onClick: () => pictureSheet(day) }, icon('picture'), 'Change picture'),
        actionButton('Save picture', 'Making it…', async () => void (await giveFile(await sceneToPng(found.scene, day), `kwento-${day}.png`)), 'plain')) : null,
      ...entries.map(entryCard),
      !entries.length && h('p', { class: 'lead' }, 'Nothing saved for this day yet.'),
      h('div', { class: 'talk' },
        isToday && h('button', { class: 'main', type: 'button', onClick: () => recordSheet(() => {}) }, icon('mic'), 'Add more to today'),
        h('button', { class: isToday ? 'quiet' : 'main', type: 'button', onClick: () => writeSheet(day, () => {}) }, icon('pen'), isToday ? 'Write instead' : 'Write about this day')),
    ],
  }
}

const PAGE = 30
const search = { text: '', hearts: false, limit: PAGE }

export async function findView(): Promise<View> {
  const results = h('div', { 'aria-live': 'polite' })
  let round = 0
  const run = async () => {
    const mine = ++round
    const words = search.text.toLowerCase().split(/\s+/).filter(Boolean)
    const found = await findEntries((e) => {
      const all = `${e.title} ${e.text}`.toLowerCase()
      return (!search.hearts || e.favorite) && words.every((w) => all.includes(w))
    }, search.limit + 1)
    const rows = await Promise.all(found.slice(0, search.limit).map(async (e) => entryRow(e, await thumb(e.day))))
    if (mine !== round) return
    const nothing = search.text ? `Nothing found for “${search.text}”. Try one shorter word.` : search.hearts ? 'No favorites yet. Tap the heart on an entry to keep it here.' : 'Your entries will be listed here once you add one.'
    results.replaceChildren(rows.length ? h('div', { class: 'list' }, ...rows) : h('p', { class: 'lead' }, nothing),
      ...(found.length > search.limit ? [h('button', { class: 'plain', type: 'button', onClick: () => ((search.limit += PAGE), void run()) }, 'Show more')] : []))
  }
  let wait: ReturnType<typeof setTimeout>
  const input = h('input', { type: 'search', value: search.text, autocapitalize: 'none', enterkeyhint: 'search' })
  input.addEventListener('input', () => {
    search.text = input.value.trim()
    search.limit = PAGE
    clearTimeout(wait)
    wait = setTimeout(run, 200)
  })
  const hearts = h('input', { type: 'checkbox', checked: search.hearts, onChange: () => ((search.hearts = hearts.checked), (search.limit = PAGE), void run()) })
  await run()
  return {
    title: 'Find', tab: 'find',
    nodes: [h('label', { class: 'field' }, h('span', {}, 'A word, a name or a place'), input), h('div', { class: 'choices' }, h('label', { class: 'choice' }, hearts, h('span', {}, 'Favorites only'))), results],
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
