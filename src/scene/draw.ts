import { s } from '../dom.js'
import { sceneWords, type Scene } from './parts.js'

type Node = SVGElement
type Rng = () => number

// ---- Paper: every piece is one flat shape with a soft offset shadow, like cut card.

const n = (v: number) => Math.round(v * 10) / 10

function cut(fill: string, d: string, lift = 1): Node {
  return s('g', {},
    s('path', { d, fill: '#101a1c', opacity: 0.16, transform: `translate(${1.2 * lift} ${2 * lift})` }),
    s('path', { d, fill }),
  )
}
const line = (color: string, d: string, width = 2) =>
  s('path', { d, stroke: color, 'stroke-width': width, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
const circle = (x: number, y: number, r: number) => `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
const box = (x: number, y: number, w: number, h: number, r = 2) =>
  `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}q${r} 0 ${r} ${r}v${n(h - 2 * r)}q0 ${r} ${-r} ${r}h${n(-(w - 2 * r))}q${-r} 0 ${-r} ${-r}v${n(-(h - 2 * r))}q0 ${-r} ${r} ${-r}Z`
const poly = (...p: number[]) => {
  let d = ''
  for (let i = 0; i < p.length; i += 2) d += `${i ? 'L' : 'M'}${n(p[i])} ${n(p[i + 1])}`
  return d + 'Z'
}
const at = (x: number, y: number, scale: number, ...kids: Node[]) =>
  s('g', { transform: `translate(${n(x)} ${n(y)}) scale(${scale})` }, ...kids)
/** Moving pieces sit in their own group, so the movement never fights the position. */
const moving = (name: string, step: number, ...kids: Node[]) => s('g', { class: `m-${name} step-${step % 5}` }, ...kids)

function randomFrom(seed: string): Rng {
  let a = 2166136261
  for (const c of seed) a = Math.imul(a ^ c.charCodeAt(0), 16777619)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const choose = <T>(rng: Rng, list: readonly T[]) => list[Math.floor(rng() * list.length)]

const C = {
  guava: '#d64566', leaf: '#4f9a6b', deep: '#1f5a50', sun: '#f4bd3e', sea: '#2f8f9d', plum: '#6b4a7d',
  white: '#fbfaf4', ink: '#22343a', wood: '#a8704a', brick: '#c9694b', mint: '#a9d6c0', blush: '#f2b8b5', grey: '#9fb0b0',
}

// ---- Sky and weather

const SKY: Record<Scene['sky'], [string, string, string]> = {
  morning: ['#a8d8dc', '#c9e6dc', '#f3e7bd'],
  day: ['#7fc4dc', '#a0d5e3', '#c6e8ea'],
  sunset: ['#e8796b', '#f09a78', '#f8c78c'],
  night: ['#1d2c4d', '#283b63', '#364d7a'],
}
const LAND: Record<Scene['sky'], [string, string]> = {
  morning: ['#8cc39a', '#5fa57c'], day: ['#7dbb82', '#4f9a6b'], sunset: ['#8f7a72', '#5f5c66'], night: ['#2f5560', '#22414c'],
}

function sky(scene: Scene, rng: Rng): Node[] {
  const [top, mid, low] = SKY[scene.sky]
  const grey = scene.weather === 'rain'
  const x = 60 + rng() * 200
  const out = [
    s('rect', { width: 320, height: 240, fill: top }),
    cut(mid, `M0 ${n(62 + rng() * 10)}Q80 ${n(44 + rng() * 16)} 160 62T320 ${n(56 + rng() * 10)}V240H0Z`),
  ]
  if (scene.sky === 'night') {
    for (let i = 0; i < 9; i++) {
      const sx = 14 + rng() * 292
      const sy = 10 + rng() * 80
      out.push(moving('twinkle', i, s('path', { d: poly(sx, sy - 4, sx + 1.3, sy - 1.3, sx + 4, sy, sx + 1.3, sy + 1.3, sx, sy + 4, sx - 1.3, sy + 1.3, sx - 4, sy, sx - 1.3, sy - 1.3), fill: '#f7e9b0' })))
    }
    if (!grey) out.push(cut('#f7e9b0', `M${n(x)} 24a19 19 0 1 0 17 27a15 15 0 0 1 -17 -27Z`, 1.4))
  } else if (!grey) {
    const y = scene.sky === 'day' ? 38 : 74
    out.push(cut(scene.sky === 'sunset' ? '#fbe08a' : '#fbd65b', circle(x, y, 20), 1.4))
  }
  out.push(cut(low, `M0 ${n(104 + rng() * 8)}Q90 ${n(86 + rng() * 14)} 180 104T320 98V240H0Z`))
  return out
}

function weather(scene: Scene, rng: Rng): Node[] {
  if (scene.weather === 'clear') return []
  const dark = scene.sky === 'night'
  const color = scene.weather === 'rain' ? (dark ? '#5d6f8c' : '#8fa5ad') : dark ? '#8294b3' : C.white
  const out: Node[] = []
  if (scene.weather === 'windy') {
    for (let i = 0; i < 4; i++) {
      const y = 24 + i * 22 + rng() * 8
      const x = 20 + rng() * 190
      out.push(moving('drift', i, line(color, `M${n(x)} ${n(y)}h52q12 0 12 -8t-9 -7t-7 7`, 3)))
    }
    return out
  }
  for (let i = 0; i < 3; i++) {
    const x = 20 + i * 98 + rng() * 24
    const y = 30 + rng() * 26
    out.push(moving('drift', i, cut(color, `M${n(x)} ${n(y + 18)}a11 11 0 0 1 4 -21a17 17 0 0 1 32 -4a13 13 0 0 1 14 25Z`)))
  }
  if (scene.weather === 'rain') {
    for (let i = 0; i < 18; i++) {
      const x = 12 + rng() * 300
      const y = 62 + rng() * 80
      out.push(moving('rain', i, line(dark ? '#a9c3e6' : '#4d8fa8', `M${n(x)} ${n(y)}l-3 10`, 2.4)))
    }
  }
  return out
}

// ---- Places

const ground = (scene: Scene) => {
  const [far, near] = LAND[scene.sky]
  return [cut(far, 'M0 158Q70 134 150 152T320 142V240H0Z'), cut(near, 'M0 190Q110 172 200 186T320 180V240H0Z')]
}
const tree = (x: number, y: number, k: number, color: string, step: number) =>
  at(x, y, k, cut(C.wood, box(-3, -20, 6, 22, 1)), moving('sway', step, cut(color, 'M0 -66C18 -60 24 -40 18 -26C12 -14 -12 -14 -18 -26C-24 -40 -18 -60 0 -66Z')))
const lit = (scene: Scene) => (scene.sky === 'night' || scene.sky === 'sunset' ? '#fbd65b' : '#dff0ee')

/** An indoor wall with a real hole cut in it, so the sky and weather show through the window. */
function room(wall: string, floor: string, x: number, y: number, w: number, hgt: number): Node[] {
  return [
    s('path', { d: `M0 0H320V196H0Z ${box(x, y, w, hgt, 5)}`, fill: wall, 'fill-rule': 'evenodd' }),
    line(C.white, `M${x} ${y}h${w}v${hgt}h${-w}ZM${x + w / 2} ${y}v${hgt}`, 5),
    cut(floor, 'M0 194Q160 188 320 194V240H0Z'),
  ]
}

function awning(x: number, y: number, w: number, a: string, b: string): Node {
  const g = s('g', {})
  const step = w / 6
  for (let i = 0; i < 6; i++) g.append(cut(i % 2 ? b : a, `M${n(x + i * step)} ${y}h${n(step)}v18a${n(step / 2)} ${n(step / 2)} 0 0 1 ${n(-step)} 0Z`, 0.7))
  return g
}

const PLACE: Record<Scene['place'], (scene: Scene, rng: Rng) => Node[]> = {
  home: (scene, rng) => [
    ...ground(scene),
    tree(48, 178, 1, LAND[scene.sky][1], 1),
    at(196, 184, 1,
      cut(choose(rng, [C.white, C.blush, '#f3d9a4', C.mint]), box(-52, -62, 104, 62)),
      cut(choose(rng, [C.guava, C.deep, C.plum, C.brick]), poly(-64, -58, 0, -104, 64, -58), 1.4),
      cut(C.wood, box(-10, -36, 20, 36)),
      cut(lit(scene), box(-42, -46, 20, 20)),
      cut(lit(scene), box(22, -46, 20, 20)),
    ),
  ],
  bedroom: (_, rng) => [
    ...room(choose(rng, ['#8d7fa8', '#7f9fb0', '#c99aa0']), '#b98a68', 36, 30, 92, 78),
    at(212, 196, 1,
      cut(C.wood, box(-74, -74, 10, 76)), cut(C.wood, box(64, -46, 8, 48)),
      cut(C.white, box(-66, -46, 134, 34, 6)), cut(C.white, box(-60, -58, 38, 20, 8)),
      cut(choose(rng, [C.guava, C.sea, C.leaf]), 'M-22 -48H60q8 0 8 8V-10H-30Z'),
    ),
  ],
  kitchen: (_, rng) => [
    ...room(choose(rng, ['#a9cdb9', '#efd08a', '#e6a892']), '#c0906b', 112, 26, 96, 64),
    cut(C.white, box(0, 142, 320, 12, 1)),
    cut(choose(rng, [C.deep, C.sea, C.plum]), box(8, 153, 304, 44, 2)),
    line('#ffffff55', 'M84 158v34M160 158v34M236 158v34', 2),
    at(62, 142, 1, cut(C.brick, box(-22, -24, 44, 24, 5)), cut(C.ink, box(-26, -28, 52, 6, 3)),
      moving('steam', 0, line(C.white, 'M-8 -36q-5 -7 0 -13t0 -13', 3)), moving('steam', 2, line(C.white, 'M8 -36q-5 -7 0 -13t0 -13', 3))),
    at(262, 142, 1, cut(C.sun, box(-12, -34, 24, 34, 4)), cut(C.wood, box(-9, -40, 18, 7, 2))),
  ],
  office: (_, rng) => [
    ...room(choose(rng, ['#88aeb4', '#b9c4a8', '#d8b9a0']), '#8b7768', 28, 26, 124, 76),
    at(214, 176, 1,
      cut(C.wood, box(-84, -18, 168, 10)), cut(C.wood, box(-76, -8, 8, 32)), cut(C.wood, box(68, -8, 8, 32)),
      cut(C.ink, box(-6, -24, 12, 8)), cut(C.ink, box(-34, -70, 68, 48, 4)), cut('#9ed8cf', box(-29, -65, 58, 38, 2)),
      line(C.white, 'M-22 -56h26M-22 -48h38M-22 -40h20', 3), cut(C.guava, box(44, -34, 14, 16, 3)),
    ),
  ],
  school: (scene) => [
    ...ground(scene),
    at(172, 184, 1,
      cut('#efd08a', box(-96, -56, 192, 56)), cut(C.brick, box(-102, -64, 204, 12)),
      cut(C.white, box(-28, -86, 56, 86)), cut(C.brick, poly(-36, -84, 0, -110, 36, -84), 1.3),
      cut(C.sun, circle(0, -68, 9)), line(C.ink, 'M0 -73v5l4 3', 2), cut(C.deep, box(-11, -32, 22, 32)),
      ...[-84, -56, 40, 68].map((x) => cut(lit(scene), box(x, -42, 18, 20))),
    ),
    tree(24, 188, 0.8, C.leaf, 2),
  ],
  city: (scene, rng) => {
    const out: Node[] = []
    for (let i = 0; i < 7; i++) {
      const w = 40 + rng() * 14
      const hgt = 60 + rng() * 74
      const x = i * 46 - 6
      out.push(cut(choose(rng, ['#5d7f8f', '#7c6a90', '#c98a78', '#6f9a90', '#d9b27a']), box(x, 196 - hgt, w, hgt + 10)))
      for (let y = 204 - hgt; y < 178; y += 17) for (let k = 0; k < 2; k++) if (rng() > 0.25) out.push(s('path', { d: box(x + 8 + k * 16, y, 8, 9, 1), fill: lit(scene) }))
    }
    return [...out, cut('#56656b', 'M0 192H320V240H0Z')]
  },
  road: (scene) => [
    ...ground(scene), tree(34, 164, 0.7, C.leaf, 1), tree(286, 160, 0.8, C.deep, 3),
    cut('#56656b', 'M148 148Q172 146 180 150C196 178 236 206 268 240H60C96 206 138 178 148 148Z'),
    line('#fbe08a', 'M164 156v8M164 174v12M164 198v16M164 226v14', 4),
  ],
  sea: (scene) => {
    const dark = scene.sky === 'night'
    const w = dark ? ['#2c5878', '#254b69', '#1d3e59'] : ['#58b3bd', '#3a9dab', '#2f8f9d']
    return [
      cut(w[0], 'M0 134q20 -8 40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0V240H0Z'),
      moving('wave', 0, cut(w[1], 'M-20 156q20 -9 40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0V240H-20Z')),
      moving('wave', 2, cut(w[2], 'M-20 176q20 -9 40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0V240H-20Z')),
      cut(dark ? '#8a7f78' : '#f0d79c', 'M0 208Q90 188 190 202T320 194V240H0Z'),
    ]
  },
  hills: (scene, rng) => [
    cut(scene.sky === 'night' ? '#31507a' : '#6fa3a6', poly(-10, 170, 58, 78, 104, 128, 150, 66, 232, 170), 1.4),
    cut(scene.sky === 'night' ? '#3a5f86' : '#86b7ac', poly(150, 172, 236, 92, 330, 172), 1.4),
    ...ground(scene),
    ...[30, 70, 262, 296].map((x, i) => tree(x, 184 + rng() * 6, 0.6 + rng() * 0.35, i % 2 ? C.deep : C.leaf, i)),
  ],
  market: (scene, rng) => [
    ...ground(scene), cut('#d9b98f', 'M0 188H320V240H0Z'),
    ...[62, 162, 262].flatMap((x, i) => {
      const [a, fruit] = [[C.guava, '#f0923e'], [C.leaf, C.guava], [C.sea, C.sun]][(i + Math.floor(rng() * 3)) % 3]
      return [
        cut(C.wood, box(x - 40, 98, 5, 92)), cut(C.wood, box(x + 35, 98, 5, 92)),
        ...[-24, -8, 8, 24].map((o) => cut(fruit, circle(x + o, 152, 8), 0.6)),
        cut('#c48f60', box(x - 42, 156, 84, 34)), awning(x - 46, 90, 92, a, C.white),
      ]
    }),
  ],
  cafe: (scene, rng) => {
    const a = choose(rng, [C.guava, C.deep, C.plum])
    return [
      ...ground(scene), cut('#c9b79c', 'M0 190H320V240H0Z'),
      cut(choose(rng, ['#f3e3c3', C.mint, C.blush]), box(54, 70, 212, 122)),
      cut(lit(scene), box(72, 118, 98, 52)), line(C.white, 'M121 118v52', 4), cut(C.wood, box(196, 116, 46, 76)), cut(lit(scene), box(203, 124, 32, 32)),
      awning(48, 92, 224, a, C.white), cut(a, box(122, 50, 76, 26, 5)), line(C.white, 'M146 57h20v7q0 6 -10 6t-10 -6ZM166 59q7 0 6 4t-7 3', 2.5),
    ]
  },
  clinic: (scene) => [
    ...ground(scene), tree(40, 186, 0.8, C.leaf, 2),
    at(178, 186, 1,
      cut(C.white, box(-80, -78, 160, 78)), cut(C.sea, box(-86, -86, 172, 12)), cut(C.leaf, circle(0, -54, 15)),
      line(C.white, 'M0 -62v16M-8 -54h16', 5), cut(C.sea, box(-16, -34, 32, 34)),
      ...[-66, -42, 26, 50].map((x) => cut(lit(scene), box(x, -44, 16, 18))),
    ),
  ],
}

// ---- Things. Each stands on y = 0 and is about 50 wide.

const peg = (x: number, color: string, hair: string, k = 1) =>
  at(x, 0, k, cut(color, 'M-11 0C-13 -20 -9 -31 0 -31S13 -20 11 0Z'), cut('#d9a27c', circle(0, -38, 9)), cut(hair, 'M-10 -38a10 10 0 0 1 20 0q-6 -5 -10 -5t-10 5Z', 0.5))

const THING: Record<Scene['things'][number], (rng: Rng) => Node> = {
  person: (r) => at(0, 0, 1.2, peg(0, choose(r, [C.guava, C.sea, C.sun, C.plum]), C.ink)),
  friends: () => at(0, 0, 1.05, peg(-22, C.sea, '#4b2f28'), peg(22, C.sun, C.ink), peg(0, C.guava, '#6d4030', 1.12)),
  cat: (r) => {
    const f = choose(r, ['#e39a4c', C.grey, '#3d4c52', C.white])
    return s('g', {}, moving('sway', 0, line(f, 'M16 -6q16 -4 10 -22', 6)), cut(f, 'M-15 0C-19 -20 -8 -28 2 -28S20 -16 18 0Z'),
      cut(f, 'M-19 -46l4 7h12l5 -7l3 14c0 11 -7 15 -13 15s-14 -5 -13 -15Z'), s('path', { d: circle(-13, -33, 1.8) + circle(-3, -33, 1.8), fill: f === '#3d4c52' ? C.sun : C.ink }))
  },
  dog: (r) => {
    const f = choose(r, ['#c98c56', '#8a5d42', '#e8d3ae'])
    return s('g', {}, moving('wag', 0, line(f, 'M22 -24q10 -3 11 -14', 6)), cut(f, 'M-18 0V-20q0 -8 8 -8H16q9 0 9 9V0H16V-11H-8V0Z'), cut(f, box(-32, -48, 25, 23, 9)),
      cut('#5a3c2e', 'M-14 -49q12 0 9 20q-9 -1 -9 -20Z', 0.6), s('path', { d: circle(-24, -38, 1.9) + circle(-32, -34, 3), fill: C.ink }))
  },
  bird: (r) => moving('bob', 1, cut(choose(r, [C.sea, C.guava, C.sun]), 'M-20 -40q10 -16 26 -10q12 5 10 18q-3 14 -18 14q-14 0 -18 -14l-10 -2Z'), cut(C.white, 'M-4 -34q12 -4 16 4q-10 9 -16 -4Z', 0.6), s('path', { d: circle(-8, -42, 1.8), fill: C.ink }), line(C.ink, 'M-1 -18v16M6 -18v16', 2)),
  cup: (r) => s('g', {}, moving('steam', 1, line(C.white, 'M-5 -34q-5 -6 0 -11t0 -11', 3)), moving('steam', 3, line(C.white, 'M6 -34q-5 -6 0 -11t0 -11', 3)), line(C.white, 'M16 -22q13 -2 11 8t-13 7', 5), cut(C.white, 'M-18 -28H18L14 -3q-1 3 -4 3H-10q-3 0 -4 -3Z'), cut(choose(r, [C.guava, C.sea, C.leaf]), 'M-17 -20H17l-1.4 8H-15.6Z', 0.3)),
  meal: () => s('g', {}, moving('steam', 0, line(C.white, 'M0 -42q-5 -6 0 -11t0 -11', 3)), cut(C.white, 'M-24 -22q4 -20 24 -20t24 20Z'), cut(C.leaf, circle(9, -34, 4), 0.4), cut(C.guava, circle(-7, -33, 4), 0.4), cut(C.sea, 'M-29 -24H29q-2 24 -20 24H-9Q-27 0 -29 -24Z')),
  cake: () => s('g', {}, moving('flicker', 0, s('path', { d: 'M0 -60q6 8 0 12q-6 -4 0 -12Z', fill: C.sun })), line(C.sea, 'M0 -46v10', 4), cut(C.blush, box(-17, -36, 34, 18, 3)), cut(C.white, box(-27, -20, 54, 20, 3)), cut(C.guava, 'M-27 -20H27v5q-5 7 -9 0t-9 0t-9 0t-9 0t-9 0t-9 0Z', 0.3)),
  book: (r) => at(0, 0, 1, cut(choose(r, [C.guava, C.deep, C.plum]), box(-28, -31, 56, 31, 3)), cut(C.white, 'M0 -30q-12 -6 -25 -2V-4q13 -3 25 2q12 -5 25 -2V-32q-13 -4 -25 2Z', 0.4), line(C.grey, 'M0 -29V-3M-19 -24q7 -1 13 1M-19 -17q7 -1 13 1M6 -23q7 -2 13 -1M6 -16q7 -2 13 -1', 1.8)),
  laptop: () => s('g', {}, cut(C.ink, box(-23, -34, 46, 30, 3)), cut('#9ed8cf', box(-19, -30, 38, 23, 1)), cut(C.grey, 'M-31 -5H31l-3 5H-28Z')),
  phone: () => moving('wag', 0, cut(C.ink, box(-13, -48, 26, 48, 5)), cut('#9ed8cf', box(-10, -42, 20, 33, 1), 0.2), cut(C.guava, 'M0 -21c-9 -6 -6 -13 0 -9c6 -4 9 3 0 9Z', 0.3)),
  plant: () => s('g', {}, moving('sway', 1, cut(C.leaf, 'M0 -20Q-28 -28 -24 -50Q-4 -46 0 -20Z'), cut('#6cb584', 'M0 -20Q26 -26 26 -46Q6 -46 0 -20Z'), cut(C.deep, 'M0 -18Q-10 -44 0 -62Q12 -44 0 -18Z')), cut(C.brick, 'M-15 -20H15L11 0H-11Z')),
  flowers: () => s('g', {}, moving('sway', 2, line(C.leaf, 'M0 -18Q-6 -32 -15 -42M0 -18V-50M0 -18Q6 -32 15 -42', 3),
    ...[[-15, -42, C.guava], [0, -54, C.sun], [15, -42, C.plum]].map(([x, y, f]) => s('g', {}, cut(f as string, [0, 1, 2, 3, 4].map((i) => circle((x as number) + 6 * Math.cos(i * 1.257), (y as number) + 6 * Math.sin(i * 1.257), 5)).join(''), 0.4), s('path', { d: circle(x as number, y as number, 3.4), fill: C.white })))), cut('#9ed8cf', 'M-11 -24H11L8 0H-8Z')),
  car: (r) => moving('drive', 0, cut(choose(r, [C.guava, C.sea, C.sun]), 'M-34 -8V-20q0 -4 6 -5l9 -2l9 -13q2 -3 6 -3H10q4 0 7 3l9 13l5 2q4 1 4 6V-8Z'), cut('#dff0ee', 'M-13 -27l7 -10H1v10ZM5 -37h5l9 10H5Z', 0.2), cut(C.ink, circle(-18, -7, 7.5)), cut(C.ink, circle(19, -7, 7.5)), s('path', { d: circle(-18, -7, 3) + circle(19, -7, 3), fill: C.white })),
  bike: (r) => s('g', {}, line(C.ink, circle(-17, -13, 12) + circle(18, -13, 12), 3), line(choose(r, [C.guava, C.leaf, C.sun]), 'M-17 -13L-7 -33H10L1 -13ZM1 -13L-9 -38M18 -13L9 -41', 4), line(C.ink, 'M-15 -39h11M9 -41h9', 4)),
  boat: () => moving('bob', 0, cut(C.white, 'M2 -62V-20H30Q26 -46 2 -62Z'), cut(C.sun, 'M-3 -54V-20H-23Q-19 -42 -3 -54Z'), line(C.wood, 'M0 -64V-14', 3.5), cut(C.brick, 'M-33 -16H35Q29 0 17 0H-17Q-29 0 -33 -16Z')),
  plane: () => at(0, -84, 1, moving('bob', 2, cut(C.white, 'M-33 6L35 -17L8 23L1 10Z'), cut(C.grey, 'M35 -17L1 10L-3 22L-8 8Z', 0.4))),
  gift: (r) => s('g', {}, cut(choose(r, [C.sea, C.leaf, C.plum]), box(-21, -31, 42, 31)), cut(C.sun, box(-4, -31, 8, 31, 0), 0.2), cut(C.sun, box(-24, -37, 48, 9)), cut(C.sun, 'M0 -37C-19 -37 -19 -53 -8 -51Q-1 -49 0 -37C1 -49 8 -53 12 -50Q18 -44 0 -37Z')),
  ball: () => moving('hop', 0, cut('#ee8a3c', circle(0, -18, 18)), line(C.ink, 'M-18 -18H18M0 -36V0M-13 -31Q-3 -18 -13 -5M13 -31Q3 -18 13 -5', 1.8)),
  guitar: () => s('g', { transform: 'rotate(18)' }, cut(C.wood, box(-3.5, -68, 7, 42)), cut(C.ink, box(-6, -76, 12, 12)), cut('#df9a45', 'M0 -39C11 -39 13 -30 10 -24C19 -18 17 0 0 0S-19 -18 -10 -24C-13 -30 -11 -39 0 -39Z'), s('path', { d: circle(0, -20, 5), fill: C.ink })),
  camera: () => s('g', {}, cut(C.ink, 'M-26 -29q0 -4 4 -4h9l4 -7H9l4 7h9q4 0 4 4V-4q0 4 -4 4H-22q-4 0 -4 -4Z'), cut(C.white, circle(0, -17, 12)), cut(C.sea, circle(0, -17, 8), 0.3), s('path', { d: box(15, -29, 7, 4, 1), fill: C.sun })),
  umbrella: (r) => {
    const f = choose(r, [C.guava, C.sun, C.sea])
    return moving('sway', 0, line(C.wood, 'M0 -50V-6q0 7 7 6t6 -7', 4), cut(f, 'M-33 -40Q-29 -70 0 -70T33 -40Q27 -47 22 -40Q17 -47 11 -40Q5 -47 0 -40Q-5 -47 -11 -40Q-17 -47 -22 -40Q-27 -47 -33 -40Z'))
  },
  bag: (r) => s('g', {}, line(C.ink, 'M-10 -34q0 -14 10 -14t10 14', 4), cut(choose(r, [C.guava, C.deep, C.plum]), box(-21, -36, 42, 36, 7)), cut(C.white, box(-13, -20, 26, 14, 3), 0.4)),
  letter: () => moving('bob', 3, cut(C.white, box(-25, -38, 50, 34, 3)), line(C.grey, 'M-23 -36L0 -18L23 -36', 3), cut(C.guava, circle(0, -17, 5), 0.4)),
  money: () => s('g', {}, cut('#6cb584', box(-27, -34, 50, 26, 3)), cut('#8fcfa3', box(-22, -28, 50, 26, 3)), cut(C.white, circle(3, -15, 7), 0.2), cut(C.sun, circle(-19, -8, 8))),
  medicine: () => s('g', {}, cut(C.white, box(-15, -42, 28, 9, 2)), cut('#ee9a4a', box(-13, -34, 24, 34, 4)), cut(C.white, box(-13, -24, 24, 14, 0), 0.2), line(C.guava, 'M-1 -21v8M-5 -17h8', 3), at(24, 0, 1, cut(C.guava, 'M-7 -9H0V0H-7q-4 -1 -4 -4.500t4 -4.500Z'), cut(C.white, 'M0 -9H7q4 1 4 4.500T7 0H0Z'))),
  dumbbell: () => s('g', {}, line(C.grey, 'M-18 -15H18', 6), cut(C.ink, box(-28, -29, 11, 28, 3)), cut(C.ink, box(17, -29, 11, 28, 3)), cut(C.guava, box(-34, -23, 7, 16, 2)), cut(C.guava, box(27, -23, 7, 16, 2))),
  candle: () => s('g', {}, moving('flicker', 1, s('path', { d: 'M0 -60q9 12 0 18q-9 -6 0 -18Z', fill: C.sun })), line(C.ink, 'M0 -42v5', 2), cut(C.white, box(-9, -38, 18, 34, 3)), cut(C.wood, 'M-19 -6H19q-2 6 -8 6H-11q-6 0 -8 -6Z')),
}

// ---- Mood: small pieces that float over the scene

const MOOD: Record<Scene['mood'], (r: Rng) => Node[]> = {
  happy: (r) => scatter(r, 14, 'fall', (i) => cut([C.guava, C.sun, C.leaf, C.white][i % 4], i % 2 ? box(-3, -4, 6, 8, 1) : circle(0, 0, 3.4), 0.5)),
  excited: (r) => scatter(r, 7, 'twinkle', (i) => line([C.sun, C.guava, C.white][i % 3], 'M0 -10v5M0 5v5M-10 0h5M5 0h5M-7 -7l3 3M4 4l3 3M7 -7l-3 3M-4 4l-3 3', 2.6)),
  loved: (r) => scatter(r, 7, 'bob', (i) => cut(i % 2 ? C.blush : C.guava, 'M0 9C-15 0 -10 -12 0 -5C10 -12 15 0 0 9Z', 0.6)),
  calm: (r) => scatter(r, 6, 'fall', (i) => cut(i % 2 ? '#8fcfa3' : C.leaf, 'M-8 0Q0 -9 8 0Q0 9 -8 0Z', 0.6)),
  tired: (r) => scatter(r, 4, 'bob', (i) => line(C.white, i % 2 ? 'M-5 -5h10l-10 10h10' : 'M-3.500 -3.500h7l-7 7h7', 3)),
  sad: (r) => scatter(r, 7, 'fall', () => cut('#7fb2d6', 'M0 -9Q9 3 0 7Q-9 3 0 -9Z', 0.5)),
  worried: (r) => scatter(r, 5, 'sway', () => line('#d7d3e6', 'M0 0q5 -5 5 1t-9 5t-5 -11t15 -2', 2.4)),
  proud: (r) => {
    const colors = [C.guava, C.sun, C.sea, C.leaf, C.white]
    return [line(C.white, 'M-4 10Q160 52 324 10', 1.6), ...Array.from({ length: 11 }, (_, i) => {
      const x = 14 + i * 29
      return at(x, 10 + 21 * (1 - ((x - 160) / 164) ** 2), 1, moving('sway', i, cut(colors[(i + Math.floor(r() * 2)) % 5], poly(-8, 0, 8, 0, 0, 15), 0.6)))
    })]
  },
}

function scatter(r: Rng, count: number, movement: string, piece: (i: number) => Node) {
  return Array.from({ length: count }, (_, i) => at(16 + ((i + r() * 0.8) * 292) / count, 16 + r() * 92, 0.85 + r() * 0.4, moving(movement, i, piece(i))))
}

const SPOTS = [[160], [104, 218], [66, 160, 254]]

/** The same day and choices always give the same picture. */
export function drawScene(scene: Scene, seed: string, options: { still?: boolean; crop?: boolean } = {}): SVGElement {
  const rng = randomFrom(seed + scene.place + scene.mood)
  const spots = SPOTS[Math.max(0, scene.things.length - 1)]
  const indoor = scene.place === 'bedroom' || scene.place === 'kitchen' || scene.place === 'office'
  const svg = s('svg', {
    viewBox: options.crop ? '70 20 180 200' : '0 0 320 240',
    class: options.still ? 'scene' : 'scene alive',
    preserveAspectRatio: 'xMidYMid slice',
    role: 'img',
    'aria-label': sceneWords(scene),
  })
  svg.append(
    ...sky(scene, rng), ...weather(scene, rng), ...PLACE[scene.place](scene, rng),
    ...scene.things.map((name, i) => at(spots[i], 230 - (i % 2) * 5, 1.4, THING[name](rng))),
    ...(indoor && scene.mood === 'proud' ? [] : MOOD[scene.mood](rng)),
  )
  return svg
}

/** A page of plain sky and hills, for a day with nothing in it yet. */
export function drawEmptyDay(time: Scene['sky'], seed: string) {
  const scene: Scene = { sky: time, weather: 'clear', place: 'hills', things: [], mood: 'calm' }
  const rng = randomFrom(seed)
  const svg = s('svg', { viewBox: '0 0 320 240', class: 'scene alive', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' })
  svg.append(...sky(scene, rng), ...ground(scene))
  return svg
}

export async function sceneToPng(scene: Scene, seed: string): Promise<Blob> {
  const svg = drawScene(scene, seed, { still: true })
  svg.setAttribute('width', '1280')
  svg.setAttribute('height', '960')
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 1280
    canvas.height = 960
    canvas.getContext('2d')!.drawImage(img, 0, 0, 1280, 960)
    return await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be made'))), 'image/png'))
  } finally {
    URL.revokeObjectURL(url)
  }
}
