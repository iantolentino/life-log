import { s } from '../dom.js'

// Hand-drawn lines: a clean path is measured, then every point is nudged a little.
const ruler = s('path') as SVGPathElement
document.body.append(s('svg', { width: 0, height: 0, class: 'ruler', 'aria-hidden': 'true' }, ruler))

const measured = new Map<string, [number, number][]>()
function points(d: string) {
  let found = measured.get(d)
  if (!found) {
    ruler.setAttribute('d', d)
    const length = ruler.getTotalLength()
    const count = Math.max(2, Math.ceil(length / 3))
    found = Array.from({ length: count + 1 }, (_, i) => {
      const p = ruler.getPointAtLength((length * i) / count)
      return [p.x, p.y]
    })
    measured.set(d, found)
  }
  return found
}

const n = (v: number) => Math.round(v * 10) / 10

/** The same seed always gives the same shake, so a day looks the same each time it opens. */
export function shaky(d: string, seed: number, amount = 0.4) {
  return points(d).map(([x, y], i) =>
    `${i ? 'L' : 'M'}${n(x + amount * (Math.sin(i * 0.41 + seed) + 0.6 * Math.sin(i * 0.97 + seed * 2.3)))} ${n(y + amount * (Math.cos(i * 0.37 + seed * 1.7) + 0.6 * Math.sin(i * 1.1 + seed)))}`).join('')
}

export type Fill = 'c' | 'b' | 'w' | 'k' | null

/** Draws every part of a path. Colors come from CSS classes, so a new palette needs no redrawing. */
export function ink(d: string, seed: number, width: number, fill: Fill = null, twice = false): SVGElement[] {
  return d.split(/(?=M)/).flatMap((part, i) => {
    const one = (amount: number, shift: number) => shaky(part.trim(), seed + i + shift, amount) + (fill ? 'Z' : '')
    const main = s('path', { class: `ink f${fill ?? 'n'}`, d: one(0.4, 0), 'stroke-width': n(width) })
    return twice ? [main, s('path', { class: 'ink fn faint', d: one(1, 11), 'stroke-width': n(width * 0.6) })] : [main]
  })
}
export const straight = (d: string, width: number, tone: 'ink' | 'pale' = 'ink') => s('path', { class: `${tone} fn`, d, 'stroke-width': n(width) })

/** A number from any text, for picking a shake or a tilt. */
export function seedOf(text: string) {
  let a = 2166136261
  for (const c of text) a = Math.imul(a ^ c.charCodeAt(0), 16777619)
  return (a >>> 0) % 997
}
