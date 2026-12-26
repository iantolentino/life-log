import { addDays, dayKey, fromKey, monthName, shortDay, weekOf } from '../dates.js'
import { giveFile } from '../backup.js'
import { daysBetween, entriesBetween } from '../db.js'
import { h } from '../dom.js'
import { wordsOf } from '../ai/process.js'
import { pictureOf } from '../doodle/acts.js'
import { calendar, monthCells } from '../doodle/calendars.js'
import { moodFace, svgImage } from '../doodle/draw.js'
import { weekSheet, type WeekDay } from '../doodle/week.js'
import { nice } from '../scene/feel.js'
import type { Scene } from '../scene/parts.js'
import { threeWords, wordEach } from '../scene/words.js'
import type { Day, Entry } from '../types.js'
import { actionButton, icon, openSheet, segments } from './kit.js'
import { paint } from './paint.js'
import { look } from './theme.js'

const WIDE = 1080
const EDGE = 56

/** A page to draw on, in the colors and lettering the diary has right now, light or dark. */
async function board(height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = WIDE
  canvas.height = height
  const pen = canvas.getContext('2d')!
  const styles = getComputedStyle(document.documentElement)
  const color = (name: string) => styles.getPropertyValue(`--${name}`).trim()
  const letters = color('font')
  await Promise.all([400, 700].map((weight) => document.fonts.load(`${weight} 40px ${letters}`)))
  pen.fillStyle = color('paper')
  pen.fillRect(0, 0, WIDE, height)

  const words = (text: string, x: number, y: number, size: number, options: { bold?: boolean; soft?: boolean; align?: CanvasTextAlign; most?: number } = {}) => {
    pen.font = `${options.bold ? 700 : 400} ${size}px ${letters}`
    pen.fillStyle = color(options.soft ? 'soft' : 'ink')
    pen.textAlign = options.align ?? 'left'
    pen.fillText(text, x, y, options.most)
  }
  /** A head, with room for the tallest hat and ears. */
  const face = async (mood: Scene['mood'], x: number, y: number, size: number) => void pen.drawImage(await svgImage(moodFace(mood, look().character), size, '9 -5 82 82'), x, y, size, size)
  const finish = () => new Promise<Blob>((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('No image was made'))), 'image/png'))
  return { pen, words, face, finish }
}

/** The moods of these days, the most common first. */
const moodsOf = (scenes: Scene[]) => {
  const count = new Map<Scene['mood'], number>()
  for (const { mood } of scenes) count.set(mood, (count.get(mood) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, 4)
}
const stories = (count: number) => `${count} ${count === 1 ? 'day' : 'days'} with a story`

/** Builds something out of sight in the user's own design, and hands it over ready to paint. */
async function unseen<T>(build: () => HTMLElement, use: (el: HTMLElement) => Promise<T>): Promise<T> {
  const letters = getComputedStyle(document.documentElement).getPropertyValue('--font')
  await Promise.all([400, 700].map((weight) => document.fonts.load(`${weight} 40px ${letters}`)))
  const el = build()
  const holder = h('div', { class: 'unseen', 'aria-hidden': 'true' }, el)
  document.body.append(holder)
  try {
    return await use(el)
  } finally {
    holder.remove()
  }
}

/** The title on top, the design in the middle, and what is counted below. */
async function poster(title: string, under: string, mood: Scene['mood'], build: () => HTMLElement, below = 0, foot?: (b: Awaited<ReturnType<typeof board>>, y: number) => Promise<void>) {
  const TOP = 262
  return unseen(build, async (el) => {
    const size = el.getBoundingClientRect()
    const scale = (WIDE - EDGE * 2) / size.width
    const bottom = Math.round(TOP + size.height * scale)
    const b = await board(bottom + 120 + below)
    await b.face(mood, WIDE - EDGE - 190, 20, 196)
    b.words(title, EDGE, 138, 88, { bold: true, most: 760 })
    b.words(under, EDGE, 194, 38, { soft: true, most: 740 })
    paint(b.pen, el, EDGE, TOP, scale)
    await foot?.(b, bottom)
    b.words('Lifelog', WIDE - EDGE, bottom + below + 72, 36, { bold: true, align: 'right' })
    return b.finish()
  })
}

async function monthPicture(month: string): Promise<Blob> {
  const [days, entries] = await Promise.all([daysBetween(`${month}-01`, `${month}-31`), entriesBetween(`${month}-01`, `${month}-31`)])
  const { calendar: kind, character: who } = look()
  const cells = monthCells(month, new Map(days.map((d) => [d.day, d.scene])), new Set(entries.filter((e) => e.favorite).map((e) => e.day)), dayKey()).map((c) => ({ ...c, today: false }))
  const moods = moodsOf(days.map((d) => d.scene))
  return poster(monthName(month), stories(days.length), moods[0]?.[0] ?? 'happy', () => calendar(kind, who, cells, fromKey(`${month}-01`).getDay(), false), 40, async (b, y) => {
    await Promise.all(moods.map(async ([mood, times], i) => {
      const x = EDGE + i * 190
      await b.face(mood, x - 8, y + 26, 110)
      b.words(nice(mood), x + 102, y + 84, 28, { bold: true, most: 86 })
      b.words(String(times), x + 102, y + 118, 28, { soft: true })
    }))
  })
}

/** What happened that day, in at most three words: the AI's when it still fits what is written, or else from the titles. */
function dayWords(day: Day, entries: Entry[]) {
  if (day.summary?.words && day.summary.of === wordsOf(entries)) return day.summary.words
  const titles = entries.filter((e) => e.text || e.titleByYou).map((e) => e.title)
  return (titles.length > 1 ? wordEach(titles) : threeWords(titles[0] ?? '')) || pictureOf(day.scene).name
}

async function weekPicture(keys: string[], telling: boolean): Promise<Blob> {
  const [days, entries] = await Promise.all([daysBetween(keys[0], keys[6]), entriesBetween(keys[0], keys[6])])
  const today = dayKey()
  const { calendar: kind, character: who } = look()
  const week = keys.map((key): WeekDay => {
    const day = days.find((d) => d.day === key)
    const mine = entries.filter((e) => e.day === key).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    return {
      key, name: fromKey(key).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }), scene: day?.scene ?? null, favorite: mine.some((e) => e.favorite),
      words: day ? (telling ? dayWords(day, mine) : nice(day.scene.mood)) : key > today ? 'Still to come' : key === today ? 'Not written yet' : 'A quiet day',
    }
  })
  return poster('My week', weekName(keys), moodsOf(days.map((d) => d.scene))[0]?.[0] ?? 'happy', () => weekSheet(kind, who, week))
}

const weekName = (days: string[]) => `${shortDay(days[0]).replace(/^\w+,? /, '')} to ${shortDay(days[6]).replace(/^\w+,? /, '')} ${days[6].slice(0, 4)}`

const canShare = matchMedia('(pointer: coarse)').matches && 'share' in navigator

/** Shows the picture first. Phones only open their share menu right after a tap, so it is ready before the button is. */
function shareSheet(title: string, name: () => string, make: () => Promise<Blob>, options: (again: () => void) => Node[]) {
  const image = h('img', { class: 'shared', alt: '' })
  const state = h('p', { class: 'hint center', role: 'status' }, 'Drawing your picture…')
  let ready: Blob | null = null
  let round = 0
  const button = actionButton(canShare ? 'Share' : 'Save picture', 'One moment…', async () => {
    if (ready && (await giveFile(ready, name()))) sheet.close()
  }, 'main save')
  button.prepend(icon(canShare ? 'share' : 'save'))
  const draw = async () => {
    const mine = ++round
    button.disabled = true
    try {
      const blob = await make()
      if (mine !== round) return
      ready = blob
      URL.revokeObjectURL(image.src)
      image.src = URL.createObjectURL(blob)
      image.alt = `${title}, as a picture`
      state.textContent = ''
      button.disabled = false
    } catch (error) {
      console.error('The picture could not be made', error)
      state.textContent = 'The picture could not be made. Close this and try again.'
    }
  }
  const sheet = openSheet(title, () => [...options(() => void draw()), image, state, button])
  void draw()
}

const promise = (text: string) => h('p', { class: 'hint center' }, text)

export const shareMonth = (month: string) =>
  shareSheet('Share your month', () => `lifelog-${month}.png`, () => monthPicture(month), () => [promise('Only doodles and moods are in the picture, never your words. It looks like the design you picked.')])

export async function shareWeek() {
  const weeks = { this: weekOf(dayKey()), last: weekOf(addDays(dayKey(), -7)) }
  // Early in the week there is little to show yet, so start with the week that has a story.
  let chosen: keyof typeof weeks = (await daysBetween(weeks.this[0], weeks.this[6])).length ? 'this' : 'last'
  let telling = true
  shareSheet('Share your week', () => `lifelog-week-${weeks[chosen][0]}.png`, () => weekPicture(weeks[chosen], telling), (again) => {
    const box = h('input', { type: 'checkbox', class: 'switch', checked: true, onChange: () => ((telling = box.checked), again()) })
    return [
      segments('Week', [['this', 'This week'], ['last', 'Last week']], chosen, (value) => ((chosen = value), again())),
      h('div', { class: 'group' }, h('label', { class: 'item' }, h('span', {}, 'Show what happened, in a few words'), box)),
    ]
  })
}
