// A small drawing the AI made for one day, kept as a few lines of numbers. Nothing else is ever accepted, so it is safe to draw and small to save.

/** Each shape is a color letter and a path, as in doodle/acts.ts, plus "O x y rx ry" for a circle. */
export type Own = { name: string; shapes: string[] }

const MAX_SHAPES = 14
const MAX_LETTERS = 2400
const PAIRS: Record<string, number> = { M: 1, L: 1, Q: 2, C: 3, Z: 0, O: 2 }
type Step = [letter: string, ...numbers: number[]]

const tidy = (v: number) => Math.round(v * 10) / 10

/** Reads a path strictly. Anything that is not on the short list of letters makes the whole shape invalid. */
function steps(path: string): Step[] | null {
  if (path.length > 600 || !/^[MLQCZO\d\s.,-]+$/.test(path)) return null
  const found: Step[] = []
  for (const [, letter, rest] of path.matchAll(/([MLQCZO])([^MLQCZO]*)/g)) {
    const numbers = (rest.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
    if (letter === 'O' && numbers.length === 3) numbers.push(numbers[2])
    const size = PAIRS[letter] * 2
    if (size ? !numbers.length || numbers.length % size : numbers.length) return null
    if (letter === 'O' && (numbers[2] <= 0 || numbers[3] <= 0)) return null
    if (!size) found.push([letter])
    for (let i = 0; i < numbers.length; i += size || 1) found.push([letter === 'M' && i ? 'L' : letter, ...numbers.slice(i, i + size)])
  }
  return found.length && 'MO'.includes(found[0][0]) && /^\s*[MO]/.test(path) && (found[0][0] === 'O' || found.length > 1) ? found : null
}

const write = (list: Step[]) => list.map(([letter, ...n]) => letter + n.map(tidy).join(' ')).join(' ')
/** The corners a step reaches, to know how large a drawing is. */
const reach = ([letter, ...n]: Step): [number, number][] =>
  letter === 'O' ? [[n[0] - n[2], n[1] - n[3]], [n[0] + n[2], n[1] + n[3]]] : Array.from({ length: n.length / 2 }, (_, i) => [n[i * 2], n[i * 2 + 1]])

const inside = (list: Step[]) => list.flatMap(reach).every(([x, y]) => x >= 0 && x <= 100 && y >= 0 && y <= 100)

/** A name of a few plain words, without "a" or "the" in front. */
export const cleanName = (value: unknown) =>
  typeof value === 'string' ? value.replace(/[^\p{L}\p{N}' -]/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:an?|the|some) /i, '').slice(0, 40).trim() : ''

/** Checks a saved drawing again each time it comes from the database, a backup or this phone. */
export function cleanOwn(value: unknown): Own | undefined {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const name = cleanName(v.name)
  if (!name || !Array.isArray(v.shapes)) return undefined
  const shapes: string[] = []
  let letters = 0
  for (const shape of v.shapes.slice(0, MAX_SHAPES)) {
    const found = typeof shape === 'string' && /^[lcbwk]:/.test(shape) ? steps(shape.slice(2)) : null
    if (!found || !inside(found)) continue
    const line = `${(shape as string)[0]}:${write(found)}`
    letters += line.length
    if (letters > MAX_LETTERS) break
    shapes.push(line)
  }
  return shapes.length ? { name, shapes } : undefined
}

const COLORS: Record<string, string> = { red: 'c', blue: 'b', white: 'w', black: 'k', none: 'l' }
/** Where the drawing goes: to the right of the character, on the ground or a little above it. */
const BOX = { left: 50, right: 97, top: 32, ground: 89, air: 70 }

/** Turns the AI's answer into a drawing, made to fit next to the character. Throws when there is too little to show. */
export function readDrawing(answer: string, name: string): Own {
  const json = JSON.parse(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1)) as { flies?: unknown; shapes?: unknown }
  const list = (Array.isArray(json.shapes) ? json.shapes : []).slice(0, MAX_SHAPES).flatMap((raw: { fill?: unknown; d?: unknown } | null) => {
    const found = typeof raw?.d === 'string' ? steps(raw.d.trim().replaceAll('z', 'Z')) : null
    const color = Object.hasOwn(COLORS, String(raw?.fill)) ? COLORS[String(raw?.fill)] : 'l'
    return found ? [{ color, found }] : []
  })
  const all = list.flatMap((x) => x.found.flatMap(reach))
  const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])]
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  if (list.length < 2 || right - left < 5 || bottom - top < 5) throw new Error('The drawing was too empty')
  const floor = json.flies === true ? BOX.air : BOX.ground
  const scale = Math.min((BOX.right - BOX.left) / (right - left), (floor - BOX.top + (json.flies === true ? 8 : 0)) / (bottom - top))
  const x = (v: number) => (v - (left + right) / 2) * scale + (BOX.left + BOX.right) / 2
  const y = (v: number) => (v - bottom) * scale + floor
  const own = cleanOwn({ name, shapes: list.map(({ color, found }) => `${color}:${write(found.map(([letter, ...n]) =>
    letter === 'O' ? [letter, x(n[0]), y(n[1]), Math.max(0.6, n[2] * scale), Math.max(0.6, n[3] * scale)] : [letter, ...n.map((v, i) => (i % 2 ? y(v) : x(v)))]))}`) })
  if (!own || own.shapes.length < 2) throw new Error('The drawing was too empty')
  return own
}

/** The same shapes as ordinary paths, ready for the pen. */
export const ownShapes = (own: Own) => own.shapes.map((shape) =>
  shape.replace(/O(\S+) (\S+) (\S+) (\S+)/g, (_, x, y, rx, ry) => `M${+x - +rx} ${y} A${rx} ${ry} 0 1 0 ${+x + +rx} ${y} A${rx} ${ry} 0 1 0 ${+x - +rx} ${y}`))
