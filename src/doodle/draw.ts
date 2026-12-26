import { s } from '../dom.js'
import type { Scene } from '../scene/parts.js'
import { act, actOf, doodleWords, weatherOf, weatherShapes, type Pose } from './acts.js'
import type { Character } from './look.js'
import { seedOf } from '../seed.js'
import { ink, straight, type Fill } from './pen.js'

type Mood = Scene['mood'] | 'asleep'
type Kind = Exclude<Character, 'all'>
type Body = { head: string; R: number; body: 'shirt' | 'round' | 'coat' | 'stick' | 'ghost'; hf?: Fill; bf?: Fill; w: number; blank?: boolean; twice?: boolean; tail?: boolean }

const BODIES: Record<Kind, Body> = {
  bighead: { head: 'curl', R: 18, body: 'shirt', bf: 'c', w: 2.6 },
  curl: { head: 'curl', R: 12, body: 'shirt', bf: 'k', w: 2.4 },
  cat: { head: 'cat', R: 15, body: 'round', w: 2.5, tail: true },
  bird: { head: 'bird', R: 14, body: 'round', bf: 'c', w: 2.5 },
  bunny: { head: 'bunny', R: 13, body: 'coat', bf: 'c', w: 2.5 },
  noodle: { head: 'cap', R: 9, body: 'shirt', bf: 'c', w: 2.3 },
  frog: { head: 'frog', R: 15, body: 'round', hf: 'c', bf: 'c', w: 2.5 },
  bear: { head: 'bear', R: 14, body: 'round', hf: 'c', bf: 'c', w: 2.5 },
  ghost: { head: 'plain', R: 14, body: 'ghost', w: 2.6 },
  shadow: { head: 'plain', R: 12, body: 'shirt', hf: 'k', bf: 'k', w: 3.6 },
  line: { head: 'plain', R: 9, body: 'stick', w: 1.9, blank: true },
  tofu: { head: 'square', R: 16, body: 'shirt', w: 2.6 },
  coat: { head: 'bun', R: 11, body: 'coat', bf: 'c', w: 1.7, twice: true },
  sprout: { head: 'sprout', R: 16, body: 'round', w: 2.6 },
  hat: { head: 'hat', R: 13, body: 'coat', w: 2.5 },
  onion: { head: 'onion', R: 16, body: 'shirt', bf: 'c', w: 2.5 },
}
const GANG: Kind[] = ['cat', 'bird', 'bunny', 'frog', 'bear', 'ghost', 'sprout', 'onion', 'tofu', 'bighead', 'hat']
const bodyOf = (who: Character, seed: number) => BODIES[who === 'all' ? GANG[seed % GANG.length] : who]

const g = (transform: string, kids: SVGElement[]) => s('g', { transform }, ...kids)
const dot = (x: number, y: number, r: number, tone: string) => s('circle', { cx: x, cy: y, r, class: tone })
const C = (x: number, y: number, r: number) => `M${x - r} ${y} A${r} ${r} 0 1 0 ${x + r} ${y} A${r} ${r} 0 1 0 ${x - r} ${y}`

// ---- Faces, drawn around 0,0 for a head 11 wide
const HAPPY = 'M-6 .5 Q-4 -3 -2 .5 M2 .5 Q4 -3 6 .5'
const CLOSED = 'M-6 0 Q-4 2.6 -2 0 M2 0 Q4 2.6 6 0'
const EYES: Partial<Record<Mood, string>> = { happy: HAPPY, excited: HAPPY, loved: HAPPY, proud: CLOSED, asleep: CLOSED, tired: 'M-6 -.5 L-2 -.5 M2 -.5 L6 -.5' }
const BROWS: Partial<Record<Mood, string>> = { sad: 'M-6.5 -4 L-3 -5 M6.5 -4 L3 -5', worried: 'M-6.5 -4.5 L-3 -6 M6.5 -4.5 L3 -6', proud: 'M-6 -4.5 L-2.5 -4.5 M6 -4.5 L2.5 -4.5' }
const MOUTH: Record<Mood, string> = {
  happy: 'M-3.6 3 Q0 9.5 3.6 3 Z', excited: 'M-4.4 2.6 Q0 11.5 4.4 2.6 Z', loved: 'M-3 3.4 Q0 7.4 3 3.4', proud: 'M-3.4 3.4 Q0 7 3.4 3.4', calm: 'M-2.8 3.6 Q0 6.4 2.8 3.6',
  tired: 'M-1.8 5 L2.2 5', sad: 'M-2.8 6 Q0 3 2.8 6', worried: 'M-3.4 5.2 Q-1.7 3.4 0 5 Q1.7 6.6 3.4 4.8', asleep: 'M-1.2 5 Q0 6.4 1.2 5',
}
const cheeks = (mood: Mood) => (mood === 'loved' ? [dot(-7, 3, 1.9, 'fc'), dot(7, 3, 1.9, 'fc')] : [])
const eyes = (mood: Mood, w: number, tone: 'ink' | 'pale', x = 4) => {
  const line = EYES[mood]
  const look = line ? [straight(line, w * 0.8, tone)] : [dot(-x, -0.4, 1.15, tone === 'ink' ? 'fk' : 'fp'), dot(x, -0.4, 1.15, tone === 'ink' ? 'fk' : 'fp')]
  const brow = BROWS[mood]
  return brow ? [...look, straight(brow, w * 0.7, tone)] : look
}
const face = (mood: Mood, w: number, tone: 'ink' | 'pale' = 'ink') => [...cheeks(mood), ...eyes(mood, w, tone), straight(MOUTH[mood], w * 0.8, tone)]

const ROUND = 'M-11 0 Q-11 -11 0 -11 Q11 -11 11 0 Q11 10.5 0 10.5 Q-11 10.5 -11 0 Z'
const ONION = 'M-12 2 Q-12 -8 -3 -11 Q-1 -13 -1 -18 L2 -18 Q1 -13 3 -11 Q12 -8 12 2 Q11 10.5 0 10.5 Q-11 10.5 -12 2 Z'

function head(b: Body, mood: Mood, seed: number, x: number, y: number) {
  const k = b.R / 11
  const w = b.w / k
  const hf = b.hf ?? 'w'
  const d = (path: string, fill: Fill, more = 0) => ink(path, seed + more, w, fill, b.twice)
  const look = b.blank ? [] : face(mood, w, hf === 'k' ? 'pale' : 'ink')
  const parts: Record<string, () => SVGElement[]> = {
    plain: () => [...d(ROUND, hf), ...look],
    curl: () => [...d(ROUND, hf), ...d('M-10.5 -4 Q-14 -9 -9 -11 Q-9 -16 -3.5 -14 Q0 -18 4 -14 Q9 -16 9.5 -10.5 Q14 -8 10.5 -4 Q7 -8 3 -6.5 Q0 -9.5 -3.5 -6.5 Q-8 -8 -10.5 -4 Z', 'k'), ...look],
    cap: () => [...d(ROUND, hf), ...d('M-11.5 -2 Q-12 -13 0 -13 Q12 -13 11.5 -2 Q4 -6 -1 -5 Q-6 -5 -11.5 -2 Z', 'k'), ...look],
    cat: () => [...d('M-11 0 L-10.5 -15.5 L-4.5 -10 Q0 -11.5 4.5 -10 L10.5 -15.5 L11 0 Q11 10.5 0 10.5 Q-11 10.5 -11 0 Z', hf), straight('M-15 1 L-9.5 2 M-15 5.5 L-9.5 4.5 M15 1 L9.5 2 M15 5.5 L9.5 4.5', w * 0.55), ...look],
    bunny: () => [...d('M-7 -8 Q-12 -27 -6 -28 Q-1 -27 -2 -9 Z M7 -8 Q12 -27 6 -28 Q1 -27 2 -9 Z', hf), ...d(ROUND, hf, 3), ...look],
    bear: () => [...d(`${C(-8.5, -8.5, 4)} ${C(8.5, -8.5, 4)}`, hf), ...d(ROUND, hf, 3), s('ellipse', { cx: 0, cy: 4.5, rx: 5, ry: 4, class: 'fw' }), ...look],
    frog: () => [
      ...d(`${C(-6, -9, 4.4)} ${C(6, -9, 4.4)}`, 'w'), ...d('M-12.5 1 Q-12 -7 0 -7 Q12 -7 12.5 1 Q12 10 0 10 Q-12 10 -12.5 1 Z', hf, 3),
      ...(mood === 'asleep' || mood === 'tired' ? [straight('M-9 -9 L-3 -9 M3 -9 L9 -9', w * 0.8)] : [dot(-5.5, -9, 1.5, 'fk'), dot(6.5, -9, 1.5, 'fk')]),
      ...cheeks(mood), straight({ happy: 'M-7 0 Q0 9 7 0 Z', excited: 'M-8 -1 Q0 12 8 -1 Z', loved: 'M-7 1 Q0 7 7 1', proud: 'M-7 1 Q0 7 7 1', calm: 'M-6 2 Q0 5.5 6 2', tired: 'M-5 3 L5 3', sad: 'M-6 5 Q0 0 6 5', worried: 'M-6 4 Q-3 0 0 3 Q3 6 6 2', asleep: 'M-4 3 Q0 5 4 3' }[mood], w * 0.8)],
    bird: () => [...d('M-2 -11 Q-4 -17 0 -18 M1 -11 Q3 -17 6 -16', null), ...d(ROUND, hf, 3), ...cheeks(mood), g('scale(1.3 1)', eyes(mood, w, 'ink')), ...d(mood === 'happy' || mood === 'excited' ? 'M-3.5 1.5 L3.5 1.5 L0 9 Z' : 'M-3.2 2 L3.2 2 L0 6.5 Z', 'b')],
    square: () => [...d('M-11.5 -11 Q0 -12.5 11.5 -11 Q12.5 0 11.5 10 Q0 11.5 -11.5 10 Q-12.5 0 -11.5 -11 Z', hf), ...look],
    bun: () => [...d(C(1, -15, 4.5), 'k'), ...d(ROUND, hf, 3), ...d('M-11 0 Q-12 -12.5 0 -12.5 Q12 -12.5 11 0 Q8 -7 0 -7.5 Q-8 -7 -11 0 Z', 'k', 5), ...look],
    sprout: () => [...d('M0 -11 L0 -17', null), ...d('M0 -16 Q-9 -16 -9 -23 Q-1 -23 0 -16 Z M0 -16 Q1 -23 9 -22 Q8 -15 0 -16 Z', 'c'), ...d(ROUND, hf, 3), ...look],
    hat: () => [...d(ROUND, hf), ...d('M-10 -8 L1 -29 L10 -8 Q0 -5 -10 -8 Z', 'c', 3), ...look],
    onion: () => [...d(ONION, hf), ...look],
  }
  return g(`translate(${x} ${y}) scale(${Math.round(k * 100) / 100})`, parts[b.head]())
}

function person(b0: Body, q: Pose, mood: Mood, seed: number, second = false): SVGElement {
  const b = q.scale ? { ...b0, w: b0.w / q.scale ** 0.7 } : b0
  const R = b.R
  const [hx, hy0] = q.h
  const d = (path: string, fill: Fill, more = 0) => ink(path, seed + more, b.w, fill, b.twice)
  if (!q.n || !q.p) return b.body === 'ghost' ? g(`translate(${hx} ${hy0 - 2})`, [...d(ROUND, 'w'), ...face('asleep', b.w)]) : head(b, 'asleep', seed, hx, hy0 - (R - 11) * 0.5)

  const hy = hy0 - (R - 11) * 0.9
  const [nx, ny] = q.n
  const [bx, by] = q.p
  const n = (v: number) => Math.round(v * 10) / 10
  const limb = (x: number, y: number, [ex, ey, tx, ty]: number[], more: number) =>
    d(`M${n(x)} ${n(y)} Q${n(2 * ex - (x + tx) / 2)} ${n(2 * ey - (y + ty) / 2)} ${tx} ${ty}`, null, more)
  const wide = { shirt: 7, round: 9, coat: 5, stick: 0, ghost: R * 0.95 }[b.body]
  const arms = (q.a ?? []).flatMap((a) => limb(nx + Math.sign(a[0] - nx) * wide * 0.75, ny + (b.body === 'ghost' ? 4 : 5), a, 30))
  const limbs = q.l ?? []
  let kids: SVGElement[]
  if (b.body === 'ghost') {
    const low = Math.min(by + 17, limbs.length ? 90 : 68)
    const right = bx + R + 3
    const left = bx - R - 3
    kids = [...arms, ...d(`M${n(hx - R)} ${n(hy)} Q${n(hx - R)} ${n(hy - R * 1.3)} ${hx} ${n(hy - R * 1.3)} Q${n(hx + R)} ${n(hy - R * 1.3)} ${n(hx + R)} ${n(hy)} L${right} ${low} Q${n(bx + R * 0.7)} ${low - 7} ${n(bx + R * 0.35)} ${low} Q${bx} ${low - 7} ${n(bx - R * 0.35)} ${low} Q${n(bx - R * 0.7)} ${low - 7} ${left} ${low} Z`, 'w'),
      g(`translate(${hx} ${n(hy)}) scale(1.15)`, face(mood, b.w * 0.9))]
  } else {
    const fill = b.bf === 'c' && second ? 'b' : (b.bf ?? 'w')
    const body = {
      shirt: () => d(`M${nx - 5} ${ny + 1} Q${nx} ${ny - 1} ${nx + 5} ${ny + 1} L${bx + 8} ${by + 2} Q${bx} ${by + 4} ${bx - 8} ${by + 2} Z`, fill, 40),
      coat: () => d(`M${nx - 4} ${ny} L${nx + 4} ${ny} L${bx + 13} ${by + 9} Q${bx} ${by + 13} ${bx - 13} ${by + 9} Z`, fill, 40),
      round: () => d(`M${nx} ${ny - 2} Q${nx + 12} ${ny} ${bx + 12} ${by - 5} Q${bx + 11} ${by + 6} ${bx} ${by + 6} Q${bx - 11} ${by + 6} ${bx - 12} ${by - 5} Q${nx - 12} ${ny} ${nx} ${ny - 2} Z`, fill, 40),
      stick: () => d(`M${nx} ${ny - 2} L${bx} ${by}`, null, 40),
    }[b.body]()
    kids = [
      ...(b.tail && limbs.length ? d(`M${bx - 9} ${by + 2} Q${bx - 22} ${by + 4} ${bx - 20} ${by - 10}`, null, 50) : []),
      ...limbs.flatMap((l, i) => [...limb(bx + (i ? 3 : -3), by, l, 20 + i), ...(l[3] > 84 ? d(`M${l[2]} ${l[3]} L${l[2] + 4.5} ${l[3]}`, null, 9) : [])]),
      ...body, ...arms, head(b, mood, seed, hx, n(hy)),
    ]
  }
  return q.move ? g(q.move, kids) : s('g', {}, ...kids)
}

const UP: Scene['mood'][] = ['happy', 'excited', 'proud']
const DOWN: Scene['mood'][] = ['sad', 'worried', 'tired']
/** The character alone, with arms that match the mood. */
const standing = (mood: Scene['mood']): Pose => ({
  h: [50, 30], n: [50, 41], p: [50, 64], l: [[45, 75, 43, 89], [55, 75, 57, 89]],
  a: UP.includes(mood) ? [[38, 46, 29, 34], [62, 46, 71, 34]] : DOWN.includes(mood) ? [[41, 55, 42, 66], [59, 55, 58, 66]] : [[38, 46, 30, 37], [60, 54, 62, 65]],
})

function art(scene: Scene, who: Character, day: number, shake: number, thin: number, alone: boolean): SVGElement[] {
  const base = bodyOf(who, day)
  const b = { ...base, w: base.w * thin }
  if (alone) return [person(b, standing(scene.mood), scene.mood, shake)]
  const a = act(actOf(scene))
  const things = (list: string[] = [], more: number, w = b.w) => list.flatMap((t, i) => ink(t.slice(2), shake + more + i * 3, w, t[0] === 'l' ? null : (t[0] as Fill), b.twice))
  const { move, scale, shapes } = weatherOf(scene)
  const weather = shapes.length ? [g(move, things(shapes, 90, b.w / scale))] : []
  return [...things(a.back, 0), ...weather, ...a.who.map((q, i) => person(b, q, scene.mood, shake + i * 17, i > 0)), ...things(a.front, 60)]
}

type Options = { who: Character; /** How large it shows. Lines get thinner as it grows. */ size?: 's' | 'm' | 'l'; moving?: boolean; alone?: boolean; label?: boolean }

export function doodle(scene: Scene, seed: string, { who, size = 's', moving = false, alone = false, label = false }: Options): SVGElement {
  const day = seedOf(seed)
  const thin = { s: 1, m: 0.8, l: 0.62 }[size]
  const props = { viewBox: '0 0 100 100', class: 'doodle', ...(label ? { role: 'img', 'aria-label': doodleWords(scene) } : { 'aria-hidden': 'true' }) }
  // Three slightly different drawings in turn make the lines look alive.
  return s('svg', props, ...(moving ? [0, 1, 2].map((i) => s('g', { class: 'frame' }, ...art(scene, who, day, day + i * 2.3, thin, alone))) : art(scene, who, day, day, thin, alone)))
}

/** One kind of weather by itself, for the buttons that pick it. */
export const weatherPicture = (weather: Scene['weather']) =>
  s('svg', { viewBox: '-16 -16 32 32', class: 'doodle', 'aria-hidden': 'true' }, ...weatherShapes(weather).flatMap((t, i) => ink(t.slice(2), 5 + i, 1.1, t[0] === 'l' ? null : (t[0] as Fill))))

/** Only the head, for the mood buttons and the app icon. */
export function moodFace(mood: Scene['mood'], who: Character): SVGElement {
  const b = bodyOf(who, 0)
  return s('svg', { viewBox: '18 14 64 64', class: 'doodle', 'aria-hidden': 'true' }, b.body === 'ghost' ? g('translate(50 50) scale(1.9)', [...ink(ROUND, 3, 1.4, 'w'), ...face(mood, 1.4)]) : head({ ...b, R: 20, w: 2.4 }, mood, 3, 50, 52))
}

/** A drawing as an image that a canvas can use. */
export async function svgImage(svg: SVGElement, size: number, box?: string): Promise<HTMLImageElement> {
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  // Colors live in the page's styles, which an image file does not have, so write them into each shape.
  const holder = s('svg', { width: 0, height: 0, class: 'ruler' }, svg)
  document.body.append(holder)
  for (const el of svg.querySelectorAll('path, circle, ellipse')) {
    const look = getComputedStyle(el)
    for (const name of ['fill', 'stroke', 'opacity', 'stroke-linecap', 'stroke-linejoin']) el.setAttribute(name, look.getPropertyValue(name))
  }
  holder.remove()
  if (box) svg.setAttribute('viewBox', box)
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** The picture as an image file, on its own paper. */
export async function doodleToPng(scene: Scene, seed: string, who: Character): Promise<Blob> {
  const SIZE = 1200
  const image = await svgImage(doodle(scene, seed, { who, size: 'l' }), SIZE, '-6 -6 112 112')
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const pen = canvas.getContext('2d')!
  pen.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--paper')
  pen.fillRect(0, 0, SIZE, SIZE)
  pen.drawImage(image, 0, 0, SIZE, SIZE)
  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('No image was made'))), 'image/png'))
}
