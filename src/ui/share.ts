import { addDays, dayKey, fromKey, monthName, shortDay, weekOf } from '../dates.js'
import { giveFile } from '../backup.js'
import { daysBetween, entriesBetween } from '../db.js'
import { h } from '../dom.js'
import { doodle, moodFace, svgImage, weatherPicture } from '../doodle/draw.js'
import { shaky } from '../doodle/pen.js'
import { seedOf } from '../seed.js'
import { nice } from '../scene/feel.js'
import type { Scene } from '../scene/parts.js'
import { actionButton, icon, openSheet, segments } from './kit.js'
import { look } from './theme.js'

const WIDE = 1080
const EDGE = 56
const HEART = 'M12 20C4 14 3 10 4.5 7.500C6.500 4.500 10.500 5 12 8C13.500 5 17.500 4.500 19.500 7.500C21 10 20 14 12 20Z'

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
  /** Breaks a title into lines that fit, and ends a long one with dots. */
  const lines = (text: string, x: number, y: number, size: number, most: number, count: number) => {
    pen.font = `400 ${size}px ${letters}`
    const out: string[] = []
    for (const word of text.split(/\s+/)) {
      const longer = out.length ? `${out[out.length - 1]} ${word}` : word
      if (out.length && pen.measureText(longer).width <= most) out[out.length - 1] = longer
      else out.push(word)
    }
    if (out.length > count) out.splice(count - 1, out.length, `${out[count - 1]}…`)
    out.forEach((line, i) => words(line, x, y + i * size * 1.25, size, { most }))
  }
  /** A box with a hand-drawn outline. */
  const box = (x: number, y: number, w: number, tall: number, fill: string, seed: number, dashed = false) => {
    const r = Math.min(28, w / 5)
    const line = new Path2D(shaky(`M${x + r} ${y} L${x + w - r} ${y} Q${x + w} ${y} ${x + w} ${y + r} L${x + w} ${y + tall - r} Q${x + w} ${y + tall} ${x + w - r} ${y + tall} L${x + r} ${y + tall} Q${x} ${y + tall} ${x} ${y + tall - r} L${x} ${y + r} Q${x} ${y} ${x + r} ${y}`, seed) + 'Z')
    if (fill) {
      pen.fillStyle = color(fill)
      pen.fill(line)
    }
    pen.strokeStyle = color(dashed ? 'line' : 'ink')
    pen.lineWidth = dashed ? 3 : 4
    pen.lineJoin = pen.lineCap = 'round'
    pen.setLineDash(dashed ? [6, 14] : [])
    pen.stroke(line)
    pen.setLineDash([])
  }
  const heart = (x: number, y: number, size: number) => {
    pen.save()
    pen.translate(x, y)
    pen.scale(size / 24, size / 24)
    pen.fillStyle = color('accent')
    pen.strokeStyle = color('ink')
    pen.lineWidth = 1.6
    const shape = new Path2D(HEART)
    pen.fill(shape)
    pen.stroke(shape)
    pen.restore()
  }
  const picture = async (svg: SVGElement, x: number, y: number, size: number) => void pen.drawImage(await svgImage(svg, size), x, y, size, size)
  const finish = () => new Promise<Blob>((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('No image was made'))), 'image/png'))
  return { words, lines, box, heart, picture, finish }
}

/** The moods of these days, the most common first. */
const moodsOf = (scenes: Scene[]) => {
  const count = new Map<Scene['mood'], number>()
  for (const { mood } of scenes) count.set(mood, (count.get(mood) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, 4)
}
const stories = (count: number) => `${count} ${count === 1 ? 'day' : 'days'} with a story`

async function monthPicture(month: string): Promise<Blob> {
  const [days, entries] = await Promise.all([daysBetween(`${month}-01`, `${month}-31`), entriesBetween(`${month}-01`, `${month}-31`)])
  const scenes = new Map(days.map((d) => [d.day, d.scene]))
  const hearts = new Set(entries.filter((e) => e.favorite).map((e) => e.day))
  const who = look().character
  const first = fromKey(`${month}-01`)
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const blanks = first.getDay()
  const GAP = 10
  const cell = (WIDE - EDGE * 2 - GAP * 6) / 7
  const tall = cell + 34
  const TOP = 300
  const bottom = TOP + Math.ceil((blanks + count) / 7) * (tall + GAP)
  const b = await board(bottom + 210)
  const moods = moodsOf(days.map((d) => d.scene))

  await b.picture(moodFace(moods[0]?.[0] ?? 'happy', who), WIDE - EDGE - 180, 36, 180)
  b.words(monthName(month), EDGE, 142, 88, { bold: true, most: 760 })
  b.words(stories(days.length), EDGE, 200, 38, { soft: true })
  ;['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((d, i) => b.words(d, EDGE + i * (cell + GAP) + cell / 2, TOP - 22, 28, { soft: true, align: 'center' }))
  await Promise.all(Array.from({ length: count }, async (_, i) => {
    const key = `${month}-${String(i + 1).padStart(2, '0')}`
    const x = EDGE + ((blanks + i) % 7) * (cell + GAP)
    const y = TOP + Math.floor((blanks + i) / 7) * (tall + GAP)
    const scene = scenes.get(key)
    b.box(x, y, cell, tall, scene ? `t${seedOf(key) % 5}` : '', i + 1, !scene)
    b.words(String(i + 1), x + cell / 2, y + tall - 12, 28, { bold: Boolean(scene), soft: !scene, align: 'center' })
    if (scene) await b.picture(doodle(scene, key, { who, size: 's' }), x + 8, y + 6, cell - 16)
    if (hearts.has(key)) b.heart(x + cell - 38, y - 8, 44)
  }))
  await Promise.all(moods.map(async ([mood, times], i) => {
    const x = EDGE + i * 190
    await b.picture(moodFace(mood, who), x, bottom + 40, 96)
    b.words(nice(mood), x + 102, bottom + 88, 28, { bold: true, most: 86 })
    b.words(String(times), x + 102, bottom + 122, 28, { soft: true })
  }))
  b.words('Lifelog', WIDE - EDGE, bottom + 122, 36, { bold: true, align: 'right' })
  return b.finish()
}

async function weekPicture(days: string[], titles: boolean): Promise<Blob> {
  const [found, entries] = await Promise.all([daysBetween(days[0], days[6]), entriesBetween(days[0], days[6])])
  const scenes = new Map(found.map((d) => [d.day, d.scene]))
  const who = look().character
  const today = dayKey()
  const GAP = 24
  const TOP = 250
  const TALL = 262
  const half = (WIDE - EDGE * 2 - GAP) / 2
  const b = await board(TOP + 4 * (TALL + GAP) + 90)

  await b.picture(moodFace(moodsOf(found.map((d) => d.scene))[0]?.[0] ?? 'happy', who), WIDE - EDGE - 170, 32, 170)
  b.words('My week', EDGE, 138, 88, { bold: true })
  b.words(weekName(days), EDGE, 194, 38, { soft: true, most: 740 })
  await Promise.all(days.map(async (key, i) => {
    const wide = i === 6
    const x = EDGE + (i % 2) * (half + GAP)
    const y = TOP + Math.floor(i / 2) * (TALL + GAP)
    const w = wide ? WIDE - EDGE * 2 : half
    const scene = scenes.get(key)
    b.box(x, y, w, TALL, scene ? `t${i % 5}` : '', i + 1, !scene)
    const at = scene ? x + 236 : x + 32
    const room = x + w - at - 20
    b.words(fromKey(key).toLocaleDateString('en-GB', { weekday: 'long' }), at, y + 66, 40, { bold: true, soft: !scene, most: room })
    b.words(fromKey(key).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), at, y + 106, 30, { soft: true })
    if (!scene) return b.words(key > today ? 'Still to come' : key === today ? 'Not written yet' : 'A quiet day', at, y + 158, 30, { soft: true })
    const title = titles && entries.filter((e) => e.day === key).sort((p, q) => p.createdAt.localeCompare(q.createdAt))[0]?.title
    if (title) b.lines(title, at, y + 156, 30, room, 3)
    else b.words(nice(scene.mood), at, y + 158, 34)
    await b.picture(doodle(scene, key, { who, size: 'm' }), x + 16, y + 24, 214)
    if (scene.weather !== 'clear') await b.picture(weatherPicture(scene.weather), x + w - 82, title ? y + 74 : y + TALL - 84, title ? 56 : 66)
    if (entries.some((e) => e.day === key && e.favorite)) b.heart(x + w - 52, y - 12, 54)
  }))
  b.words('Lifelog', WIDE - EDGE, TOP + 4 * (TALL + GAP) + 40, 36, { bold: true, align: 'right' })
  return b.finish()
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
  shareSheet('Share your month', () => `lifelog-${month}.png`, () => monthPicture(month), () => [promise('Only doodles and moods are in the picture, never your words.')])

export async function shareWeek() {
  const weeks = { this: weekOf(dayKey()), last: weekOf(addDays(dayKey(), -7)) }
  // Early in the week there is little to show yet, so start with the week that has a story.
  let chosen: keyof typeof weeks = (await daysBetween(weeks.this[0], weeks.this[6])).length ? 'this' : 'last'
  let titles = false
  shareSheet('Share your week', () => `lifelog-week-${weeks[chosen][0]}.png`, () => weekPicture(weeks[chosen], titles), (again) => {
    const box = h('input', { type: 'checkbox', class: 'switch', onChange: () => ((titles = box.checked), again()) })
    return [
      segments('Week', [['this', 'This week'], ['last', 'Last week']], chosen, (value) => ((chosen = value), again())),
      h('div', { class: 'group' }, h('label', { class: 'item' }, h('span', {}, 'Show the titles of my entries'), box)),
    ]
  })
}
