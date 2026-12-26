import { h, s } from '../dom.js'
import type { Scene } from '../scene/parts.js'
import { seedOf } from '../seed.js'
import { doodle } from './draw.js'
import type { Calendar, Character } from './look.js'
import { ink, shaky } from './pen.js'

export type WeekDay = { key: string; name: string; scene: Scene | null; favorite: boolean; words: string }

// The shared week, dressed like the calendar the user picked. Each day has room for its name and a few words.

/** How many days stand in each row. */
const ROWS: Partial<Record<Calendar, number[]>> = { cards: [2, 2, 2, 1], phone: [1, 3, 3], comic: [2, 3, 2], climb: [1, 3, 3], booth: [3, 2, 2], loose: [2, 3, 2], month: [4, 3], tearoff: [4, 3] }
const HEART = 'M12 20C4 14 3 10 4.500 7.500C6.500 4.500 10.500 5 12 8C13.500 5 17.500 4.500 19.500 7.500C21 10 20 14 12 20Z'
const back = (kind: string, box: string, paths: string[], stretch = true) =>
  s('svg', { class: `back ${kind}`, viewBox: box, ...(stretch && { preserveAspectRatio: 'none' }) }, ...paths.flatMap((p, i) => ink(p, i + 3, 1.8)))

/** What a day has around its doodle in each design. */
const EXTRA: Partial<Record<Calendar, (day: WeekDay, i: number) => Node[]>> = {
  washing: () => [h('i', { class: 'peg' })],
  tearoff: () => [h('i', { class: 'binding' })],
  stamps: () => [s('svg', { class: 'back' }, s('rect', { class: 'holes', width: '100%', height: '100%' }))],
  jars: (_, i) => [s('svg', { class: 'back jar', viewBox: '0 0 66 94' }, ...ink('M12 14 L54 14 L54 20 Q64 24 63 36 L62 84 Q61 92 52 92 L14 92 Q5 92 4 84 L3 36 Q2 24 12 20 Z', i, 1.8, 'w'), s('path', { class: `ink lid t${i % 5}`, d: `${shaky('M9 3 L57 3 L57 14 L9 14 Z', i)}Z`, 'stroke-width': 1.8 }))],
  planet: (_, i) => [s('svg', { class: 'back small-planet', viewBox: '0 0 100 34' }, ...ink('M4 30 Q18 4 50 4 Q82 4 96 30', i, 2, 'c'), ...ink('M34 17 A4 3 0 1 0 42 17 A4 3 0 1 0 34 17 M60 20 A6 3.500 0 1 0 72 20 A6 3.500 0 1 0 60 20', i, 1.4))],
  train: (_, i) => [s('svg', { class: 'back car', viewBox: '0 0 42 44' }, ...ink('M2 4 L40 4 L38 36 L4 36 Z', i, 1, i % 2 ? 'c' : 'b'), s('circle', { class: 'fw ink', cx: 11, cy: 38, r: 4.6, 'stroke-width': 1 }), s('circle', { class: 'fw ink', cx: 31, cy: 38, r: 4.6, 'stroke-width': 1 }))],
}

export function weekSheet(kind: Calendar, who: Character, days: WeekDay[]): HTMLElement {
  // The mountain and the latest day big start with the newest day that has a story.
  const newest = Math.max(0, days.findLastIndex((d) => d.scene))
  const rest = days.filter((_, i) => i !== newest)
  const order = kind === 'phone' ? [days[newest], ...rest] : kind === 'climb' ? [days[newest], ...rest.reverse()] : days
  const alone = kind === 'crowd' || kind === 'train'
  const blank = () => s('svg', { class: 'doodle', viewBox: '0 0 100 100' })
  const card = (d: WeekDay) => {
    const i = days.indexOf(d)
    const el = h('div', { class: `wd t${i % 5} ${d.scene ? 'told-of' : 'untold'}` },
      h('div', { class: 'art' }, ...(EXTRA[kind]?.(d, i) ?? []), d.scene ? doodle(d.scene, d.key, { who, size: 'm', alone }) : blank(), d.favorite && h('span', { class: 'heart' }, s('svg', { viewBox: '0 0 24 24' }, s('path', { d: HEART })))),
      h('div', { class: 'told' }, h('b', {}, d.name), h('span', {}, d.words)))
    if (kind === 'washing') el.style.rotate = `${(seedOf(d.key) % 5) - 2}deg`
    return el
  }
  let from = 0
  const rows = (ROWS[kind] ?? [4, 3]).map((size) => {
    const row = order.slice(from, (from += size))
    return h('div', { class: `wr n${size}` }, kind === 'washing' ? back('line', '0 0 300 24', ['M0 4 Q150 24 300 4']) : null, ...row.map(card))
  })
  return h('div', { class: `week k-${kind}` },
    kind === 'house' ? back('roof', '0 0 300 60', ['M4 58 L150 4 L296 58']) : null,
    kind === 'climb' ? back('hill', '0 0 300 400', ['M150 2 Q95 2 60 34 Q36 66 30 108 Q16 150 8 200 Q2 280 0 400', 'M150 2 Q205 2 240 34 Q264 66 270 108 Q284 150 292 200 Q298 280 300 400']) : null, ...rows)
}
