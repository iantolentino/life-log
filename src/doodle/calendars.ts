import { longDay } from '../dates.js'
import { h, s } from '../dom.js'
import type { Scene } from '../scene/parts.js'
import { act, actOf } from './acts.js'
import { doodle } from './draw.js'
import type { Calendar, Character } from './look.js'
import { seedOf } from '../seed.js'
import { ink, shaky } from './pen.js'

export type Cell = { key: string; day: number; scene: Scene | null; favorite: boolean; today: boolean; future: boolean }
/** One cell for each day of a month. */
export function monthCells(month: string, scenes: Map<string, Scene>, hearts: Set<string>, today: string): Cell[] {
  const [year, number] = month.split('-').map(Number)
  return Array.from({ length: new Date(year, number, 0).getDate() }, (_, i): Cell => {
    const key = `${month}-${String(i + 1).padStart(2, '0')}`
    return { key, day: i + 1, scene: scenes.get(key) ?? null, favorite: hearts.has(key), today: key === today, future: key > today }
  })
}
type Child = Node | string | null | false
type Make = { full: Cell[]; all: Cell[]; blanks: number; who: Character; tap: (cell: Cell, kind: string, ...kids: Child[]) => HTMLElement; pic: (cell: Cell, size?: 's' | 'm' | 'l', alone?: boolean) => SVGElement }

const div = (kind: string, ...kids: Child[]) => h('div', { class: kind }, ...kids)
const num = (cell: Cell) => h('span', { class: 'num' }, String(cell.day))
const rows = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size))
/** A hand-drawn line that stretches with the screen, while the pen keeps its thickness. */
const backdrop = (kind: string, box: string, paths: string[]) =>
  s('svg', { class: `back ${kind}`, viewBox: box, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, ...paths.flatMap((p, i) => ink(p, i + 3, 1.8)))
const tint = (cell: Cell) => `t${seedOf(cell.key) % 5}`
const tilt = (el: HTMLElement, cell: Cell, most = 3) => {
  el.style.rotate = `${(seedOf(cell.key) % (most * 2 + 1)) - most}deg`
  return el
}
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const heads = () => WEEK.map((d) => h('span', { class: 'weekday', 'aria-hidden': 'true' }, d[0]))
const gaps = (count: number) => Array.from({ length: count }, () => h('span'))

/** Every day of the month in week rows. */
const month = ({ all, blanks, tap, pic }: Make) => div('c-month', ...heads(), ...gaps(blanks), ...all.map((c) => tap(c, '', num(c), c.scene && pic(c))))

const DRAW: Record<Calendar, (m: Make) => HTMLElement> = {
  month,
  washing: ({ full, tap, pic }) => div('c-washing', ...rows(full, 4).map((row) => div('rope', backdrop('', '0 0 300 24', ['M0 4 Q150 24 300 4']),
    ...row.map((c) => tilt(tap(c, 'photo', h('i', { class: 'peg' }), pic(c), num(c)), c))))),
  five: ({ full, tap, pic }) => div('c-five', ...full.map((c) => tap(c, '', pic(c), num(c)))),
  crowd: ({ full, tap, pic }) => div('c-crowd', ...full.map((c) => tap(c, '', pic(c, 's', true), num(c)))),
  loose: ({ full, tap, pic }) => div('c-loose', ...full.map((c) => tap(c, '', pic(c, 'm'), num(c)))),
  cards: ({ full, tap, pic }) => div('c-cards', ...[...full].reverse().map((c) => tap(c, tint(c), num(c), pic(c, 'm')))),
  comic: ({ full, tap, pic }) => {
    // Panel widths, out of 6, repeated down the page. The last row stretches so it never ends in a hole.
    const widths = [3, 3, 2, 2, 2, 4, 2, 2, 4]
    const spans = full.map((_, i) => widths[i % 9])
    const used = spans.reduce((sum, w) => sum + w, 0) % 6
    if (used) spans[spans.length - 1] += 6 - used
    return div('c-comic', ...full.map((c, i) => tap(c, `w${spans[i]}`, num(c), pic(c, 'm'))))
  },
  house: ({ all, tap, pic }) => div('c-house', backdrop('roof', '0 0 300 60', ['M4 58 L150 4 L296 58']),
    div('floors', ...rows(all, 5).reverse().map((row) => div('floor', ...row.map((c) => tap(c, c.scene ? 'lit' : '', c.scene && pic(c), num(c))))))),
  stamps: ({ full, tap, pic }) => div('c-stamps', ...full.map((c) => tap(c, tint(c),
    s('svg', { class: 'back', 'aria-hidden': 'true' }, s('rect', { class: 'holes', width: '100%', height: '100%' })), pic(c), num(c)))),
  train: ({ all, blanks, tap, pic }) => div('c-train', ...rows<Cell | null>([...Array.from({ length: blanks }, () => null), ...all], 7).map((week) => div('rails',
    ...week.map((c, i) => {
      const car = (kid: Child) => [s('svg', { class: 'car', viewBox: '0 0 42 44', 'aria-hidden': 'true' }, ...ink('M2 4 L40 4 L38 36 L4 36 Z', i, 1.8, i % 2 ? 'c' : 'b'), s('circle', { class: 'fw ink', cx: 11, cy: 38, r: 4.6, 'stroke-width': 1.8 }), s('circle', { class: 'fw ink', cx: 31, cy: 38, r: 4.6, 'stroke-width': 1.8 })), kid]
      return c ? tap(c, '', c.scene && pic(c, 's', true), ...car(num(c))) : div('empty', ...car(null))
    })))),
  climb: ({ full, tap, pic }) => {
    const left = [...full].reverse()
    const steps = [1, 3, 4, 5, 6, 6, 6].map((size) => left.splice(0, size)).filter((row) => row.length)
    return div('c-climb', backdrop('', '0 0 300 400', ['M150 2 Q95 2 60 34 Q36 66 30 108 Q16 150 8 200 Q2 280 0 400', 'M150 2 Q205 2 240 34 Q264 66 270 108 Q284 150 292 200 Q298 280 300 400']),
      ...steps.map((row, i) => div(i ? 'step' : 'step top', ...(i % 2 ? row.reverse() : row).map((c) => tap(c, '', pic(c, i ? 's' : 'm'), num(c))))))
  },
  booth: ({ full, tap, pic }) => div('c-booth', ...rows(full, Math.max(1, Math.ceil(full.length / 3))).map((strip) => div('strip', ...strip.map((c) => tap(c, tint(c), num(c), pic(c)))))),
  jars: ({ full, tap, pic }) => div('c-jars', ...rows(full, 4).map((row) => div('shelf', ...row.map((c) => tap(c, '',
    s('svg', { class: 'back', viewBox: '0 0 66 94', 'aria-hidden': 'true' }, ...ink('M12 14 L54 14 L54 20 Q64 24 63 36 L62 84 Q61 92 52 92 L14 92 Q5 92 4 84 L3 36 Q2 24 12 20 Z', c.day, 1.8, 'w'),
      s('path', { class: `ink lid ${tint(c)}`, d: shaky('M9 3 L57 3 L57 14 L9 14 Z', c.day) + 'Z', 'stroke-width': 1.8 })), pic(c), num(c))), backdrop('board', '0 0 300 6', ['M0 3 L300 3'])))),
  phone: (m) => {
    const c = m.full.at(-1)
    return div('c-phone', c ? m.tap(c, 'latest', m.pic(c, 'l'), h('strong', {}, `${WEEK[(c.day - 1 + m.blanks) % 7]}, ${c.day}`)) : null, month(m))
  },
  tearoff: ({ full, blanks, tap, pic }) => {
    const c = full.at(-1)
    return div('c-tearoff', c ? tap(c, 'pad', h('i', { class: 'binding' }), h('b', {}, String(c.day)), h('span', {}, WEEK[(c.day - 1 + blanks) % 7]), pic(c, 'l')) : null,
      div('pages', ...full.slice(0, -1).reverse().map((x) => tap(x, '', pic(x), num(x)))))
  },
  planet: ({ full, tap, pic }) => {
    const near = full.slice(-9).reverse()
    const ring = near.map((c, i) => {
      const angle = i ? 48 + ((i - 1) * 264) / 7 : 0
      const size = i ? 21 : 37
      const r = 28 + size * 0.41
      const el = tap(c, 'orbit', pic(c, i ? 's' : 'm'))
      const turn = (angle * Math.PI) / 180
      Object.assign(el.style, { left: `${50 + r * Math.sin(turn) - size / 2}%`, top: `${54 - r * Math.cos(turn) - size / 2}%`, width: `${size}%`, rotate: `${angle}deg` })
      return el
    })
    return div('c-planet', div('space', s('svg', { class: 'back', viewBox: '0 0 100 100', 'aria-hidden': 'true' }, ...ink('M22 54 A28 28 0 1 0 78 54 A28 28 0 1 0 22 54', 4, 0.7, 'c'), ...ink('M36 47 A4 4 0 1 0 44 47 A4 4 0 1 0 36 47 M56 62 A6 6 0 1 0 68 62 A6 6 0 1 0 56 62 M42 68 A3 3 0 1 0 48 68 A3 3 0 1 0 42 68', 2, 0.6)), ...ring),
      div('pages', ...full.slice(0, -9).reverse().map((x) => tap(x, '', pic(x), num(x)))))
  },
}

/** `link` is off in the design picker, where the calendar is only a sample. */
export function calendar(kind: Calendar, who: Character, cells: Cell[], firstWeekday: number, link = true): HTMLElement {
  const tap: Make['tap'] = (c, type, ...kids) => {
    const name = `day ${type} ${c.today ? 'today' : ''} ${c.scene ? 'has' : ''}`
    const inside = [...kids, c.favorite && h('span', { class: 'heart' }, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: 'M12 20C4 14 3 10 4.500 7.500C6.500 4.500 10.500 5 12 8C13.500 5 17.500 4.500 19.500 7.500C21 10 20 14 12 20Z' })))]
    if (!link || c.future) return h('span', { class: `${name} ${c.future ? 'future' : ''}` }, ...inside)
    return h('a', { class: name, href: `#/day/${c.key}`, 'aria-label': `${longDay(c.key)}, ${c.scene ? act(actOf(c.scene)).name.toLowerCase() : 'empty'}${c.favorite ? ', favorite' : ''}` }, ...inside)
  }
  const pic: Make['pic'] = (c, size = 's', alone = false) => doodle(c.scene!, c.key, { who, size, alone })
  return DRAW[kind]({ full: cells.filter((c) => c.scene), all: cells, blanks: firstWeekday, who, tap, pic })
}
