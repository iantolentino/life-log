import { ownShapes } from '../scene/own.js'
import type { Scene } from '../scene/parts.js'

// What the character is doing, on a 100 by 100 square with the ground at 89.
// h head, n neck, p hips, a arms (elbow, hand), l legs (knee, foot).
// Things around the character: l line, c color, b second color, w white, k ink. "back" is behind, "front" is in front.
type Limb = [number, number, number, number]
export type Pose = { h: [number, number]; n?: [number, number]; p?: [number, number]; a?: Limb[]; l?: Limb[]; move?: string; scale?: number }
type Act = { name: string; who: Pose[]; back?: string[]; front?: string[]; place: Scene['place']; thing?: Scene['things'][number]; weather?: Scene['weather'] }

const C = (x: number, y: number, r: number) => `M${x - r} ${y} A${r} ${r} 0 1 0 ${x + r} ${y} A${r} ${r} 0 1 0 ${x - r} ${y}`
const heart = (x: number, y: number, r: number) => `M${x} ${y + r} Q${x - r * 1.7} ${y - r * 0.1} ${x - r * 0.9} ${y - r * 0.9} Q${x - r * 0.2} ${y - r * 1.3} ${x} ${y - r * 0.3} Q${x + r * 0.2} ${y - r * 1.3} ${x + r * 0.9} ${y - r * 0.9} Q${x + r * 1.7} ${y - r * 0.1} ${x} ${y + r} Z`
const around = (x: number, y: number, r: number, turn: number) => `${Math.round((x + r * Math.sin(turn)) * 10) / 10} ${Math.round((y - r * Math.cos(turn)) * 10) / 10}`
const star = (x: number, y: number, r: number) => `M${Array.from({ length: 10 }, (_, i) => around(x, y, i % 2 ? r * 0.45 : r, (i * Math.PI) / 5)).join(' L')} Z`
const burst = (x: number, y: number, r: number, color: 'c' | 'b') => {
  const turns = Array.from({ length: 7 }, (_, i) => (i * Math.PI * 2) / 7)
  return [`l:${turns.map((t) => `M${around(x, y, r * 0.3, t)} L${around(x, y, r * 0.62, t)}`).join(' ')}`, ...turns.map((t) => `${color}:${C(...(around(x, y, r, t).split(' ').map(Number) as [number, number]), 2.8)}`)]
}
const legs = (x: number): Limb[] => [[x - 5, 75, x - 7, 89], [x + 5, 75, x + 7, 89]]
/** Someone standing at x. */
const stand = (x: number, a: Limb[], l = legs(x)): Pose => ({ h: [x, 31], n: [x, 42], p: [x, 64], a, l })

/** Where each picture has room for the weather. Most have it at the top right. */
const ROOM: Partial<Record<string, [x: number, y: number, scale?: number]>> = {
  home: [90, 9, 0.7], friends: [92, 9, 0.6], city: [12, 14], book: [12, 14], travel: [11, 13], boat: [13, 14], music: [12, 13], bird: [11, 13], sick: [12, 14], sea: [84, 17], hills: [88, 14], gym: [91, 47],
  fishing: [58, 14, 0.8], movie: [82, 58, 0.7], wedding: [96, 5, 0.45], bath: [12, 13, 0.8], drinks: [50, 9, 0.7], dance: [12, 12, 0.8], kite: [10, 10, 0.7], clothes: [86, 11, 0.7], stars: [76, 72, 0.7],
  paint: [80, 11, 0.8], grill: [90, 11, 0.7], diploma: [11, 11, 0.7], exam: [78, 9, 0.7], meeting: [10, 11, 0.7], basketball: [11, 12, 0.8], fair: [14, 14, 0.9], christmas: [10, 11, 0.7],
  fireworks: [88, 66, 0.7], argument: [92, 8, 0.6], karaoke: [84, 11, 0.8], tooth: [68, 14, 0.8], tools: [87, 40, 0.8],
}
const CLOUD = 'M-8 5 Q-12 4 -10 0 Q-9 -3 -5 -2 Q-3 -8 2 -6 Q6 -5 5 -1 Q10 -2 10 2 Q10 5 6 5 Z'
const WEATHER: Record<Scene['weather'], string[]> = {
  clear: [],
  sunny: [`c:${C(0, 0, 6)}`, 'l:M0 -9 L0 -11.500 M0 9 L0 11.500 M-9 0 L-11 0 M9 0 L11 0 M-6.400 -6.400 L-8 -8 M6.400 -6.400 L8 -8 M-6.400 6.400 L-8 8 M6.400 6.400 L8 8'],
  cloudy: [`w:${CLOUD}`],
  rain: [`w:${CLOUD}`, 'l:M-5 9 L-6.500 13 M0 9 L-1.500 13 M5 9 L3.500 13'],
  windy: ['l:M-10 -4 L4 -4 Q9 -4 8 -8 Q6 -11 3 -8 M-7 1 L9 1 M-10 6 L2 6 Q6 6 5 9 Q3 12 1 9'],
}
/** Drawn in these activities when no weather was mentioned. */
const USUAL: Partial<Record<string, string>> = { sea: `c:${C(0, 0, 8)}`, hills: `w:${C(0, 0, 6)}` }
/** The weather to add beside an activity, and where. The rainy day drawing already has its own rain. */
export const weatherOf = (scene: Scene) => {
  if (scene.own) return { move: 'translate(88 11) scale(0.7)', scale: 0.7, shapes: WEATHER[scene.weather] }
  const name = actOf(scene)
  const [x, y, scale = 1] = ROOM[name] ?? [88, 13]
  const usual = scene.weather === 'clear' ? USUAL[name] : undefined
  return { move: `translate(${x} ${y}) scale(${scale})`, scale, shapes: name === 'rain' ? [] : usual ? [usual] : WEATHER[scene.weather] }
}
export const weatherShapes = (weather: Scene['weather']) => WEATHER[weather]

const TABLE = ['w:M10 66 L90 66 L90 70 L10 70 Z', 'l:M18 70 L16 89 M82 70 L84 89']
const BED = ['l:M5 40 L5 89 M5 77 L95 77 M95 60 L95 89', 'w:M8 66 Q8 58 26 58 Q42 59 40 70 Q38 76 24 76 Q8 76 8 66 Z']
const BLANKET = 'c:M33 66 Q38 54 56 57 Q76 49 93 63 L93 77 L31 77 Z'

export const ACTS = {
  home: { name: 'At home', place: 'home', who: [{ ...stand(50, [[39, 48, 31, 35], [61, 55, 64, 65]]), move: 'translate(43 23) scale(.74)', scale: 0.74 }], back: ['w:M10 46 L10 89 L62 89 L62 46 L36 21 Z', 'l:M3 52 L36 18 L69 52 M2 90 L98 90', 'c:M27 89 L27 62 L45 62 L45 89 Z', 'l:M52 28 L52 18 L58 18 L58 39 M41 76 L41 77'] },
  work: { name: 'Working', place: 'office', thing: 'laptop', who: [{ h: [32, 34], n: [32, 45], p: [31, 68], a: [[40, 58, 56, 58], [38, 61, 58, 61]], l: [[48, 69, 47, 88], [46, 72, 43, 89]] }], back: ['l:M18 44 L21 71 L38 71 M23 71 L21 89 M36 71 L38 89'], front: ['l:M52 64 L96 64 M58 64 L58 89 M91 64 L91 89', 'c:M62 63 L80 63 L88 42 L70 42 Z'] },
  coffee: { name: 'Coffee', place: 'cafe', thing: 'cup', who: [{ h: [42, 32], n: [42, 43], p: [42, 66], a: [[30, 56, 32, 65], [54, 57, 63, 57]], l: [[37, 76, 35, 89], [47, 76, 49, 89]] }], front: [...TABLE, 'c:M62 50 L76 50 L74 66 L64 66 Z', 'l:M76 54 Q84 54 82 59 Q80 63 75 62 M66 45 Q63 41 66 37 Q69 33 66 29 M73 45 Q70 41 73 37 Q76 33 73 29'] },
  eat: { name: 'Eating', place: 'kitchen', thing: 'meal', who: [{ h: [50, 28], n: [50, 39], p: [50, 66], a: [[34, 52, 37, 58], [70, 50, 69, 38]], l: [[45, 76, 43, 89], [55, 76, 57, 89]] }], front: [...TABLE, 'l:M80 38 L57 35 M80 43 L58 38 M30 46 Q27 42 30 38 M24 48 Q21 44 24 40', 'c:M33 51 L67 51 Q65 66 57 66 L43 66 Q35 66 33 51 Z'] },
  cook: { name: 'Cooking', place: 'kitchen', who: [stand(32, [[21, 54, 22, 65], [44, 51, 61, 41]])], front: ['w:M54 62 L94 62 L94 89 L54 89 Z', 'l:M60 71 L88 71 M62 66 L65 66 M83 66 L86 66', 'l:M61 41 L69 54', 'c:M59 47 L87 47 L85 61 L61 61 Z', 'l:M54 51 L59 51 M87 51 L92 51 M70 40 Q67 36 70 32 Q73 28 70 24 M79 40 Q76 36 79 32 Q82 28 79 24'] },
  friends: { name: 'With friends', place: 'city', thing: 'friends', who: [{ h: [31, 34], n: [31, 45], p: [31, 67], a: [[19, 52, 12, 40], [41, 54, 50, 52]], l: [[27, 78, 25, 89], [35, 78, 37, 89]] }, { h: [69, 34], n: [69, 45], p: [69, 67], a: [[59, 54, 50, 52], [81, 52, 88, 40]], l: [[65, 78, 63, 89], [73, 78, 75, 89]] }], front: ['c:M50 22 Q40 14 45 8 Q49 6 50 11 Q51 6 55 8 Q60 14 50 22 Z'] },
  phone: { name: 'On the phone', place: 'home', thing: 'phone', who: [stand(48, [[36, 54, 38, 65], [64, 51, 66, 36]])], front: ['k:M63 25 L70 25 L70 40 L63 40 Z', 'l:M76 26 Q80 32 76 38 M82 22 Q89 32 82 42', 'w:M6 10 L28 10 L28 26 L22 26 L18 32 L16 26 L6 26 Z', 'l:M11 16 L23 16 M11 21 L19 21'] },
  sea: { name: 'At the sea', place: 'sea', who: [{ h: [50, 34], n: [50, 45], p: [50, 64], a: [[36, 48, 27, 36], [64, 48, 73, 36]], l: [] }], front: ['c:M25 63 Q25 54 50 54 Q75 54 75 63 Q75 73 50 73 Q25 73 25 63 Z', 'l:M37 55 L35 71 M63 55 L65 71 M2 74 Q10 67 18 74 Q26 81 34 75 M66 75 Q74 68 82 75 Q90 82 98 74 M16 86 Q24 79 32 86 Q40 93 48 86 Q56 79 64 86 Q72 93 80 86'] },
  boat: { name: 'On a boat', place: 'sea', thing: 'boat', who: [{ h: [38, 32], n: [38, 43], p: [38, 64], a: [[26, 46, 18, 34], [50, 52, 60, 48]], l: [] }], back: ['l:M66 66 L66 12', 'w:M68 14 L94 54 L68 54 Z'], front: ['c:M14 64 L88 64 L76 81 L28 81 Z', 'l:M2 86 Q10 79 18 86 Q26 93 34 86 Q42 79 50 86 Q58 93 66 86 Q74 79 82 86 Q90 93 98 86'] },
  hills: { name: 'In the hills', place: 'hills', who: [{ ...stand(50, [[38, 46, 29, 34], [62, 46, 71, 34]]), move: 'translate(11 -3) scale(.62)', scale: 0.62 }], back: ['c:M2 90 L34 54 Q43 49 54 54 L98 90 Z', 'l:M62 60 L62 22 M20 80 L26 74 M70 82 L77 82', 'w:M62 22 L80 28 L62 35 Z'] },
  walk: { name: 'Walking', place: 'road', thing: 'bag', who: [{ h: [42, 28], n: [42, 39], p: [41, 62], a: [[33, 50, 28, 59], [51, 51, 58, 57]], l: [[53, 73, 58, 89], [33, 75, 23, 86]] }], back: ['l:M84 89 L84 56 M84 70 L90 64', 'w:M84 62 Q67 61 70 46 Q70 31 84 31 Q98 32 97 47 Q99 61 84 62 Z', 'c:M31 42 Q22 43 23 53 L25 64 L37 63 L38 41 Z', 'l:M2 90 L98 90'] },
  city: { name: 'Out in the city', place: 'city', who: [stand(48, [[36, 48, 27, 37], [59, 54, 61, 65]])], back: ['w:M4 44 L22 44 L22 89 L4 89 Z', 'b:M74 24 L95 24 L95 89 L74 89 Z', 'l:M10 52 L16 52 M10 62 L16 62 M10 72 L16 72 M80 33 L89 33 M80 43 L89 43 M80 53 L89 53 M80 63 L89 63 M80 73 L89 73 M2 90 L98 90'] },
  car: { name: 'In the car', place: 'road', thing: 'car', who: [{ h: [50, 34], n: [50, 45], p: [50, 60], a: [], l: [], move: 'translate(24 29) scale(.5)', scale: 0.5 }], back: ['c:M4 62 L16 61 L28 40 L66 40 L79 60 L95 64 L95 80 L4 80 Z', 'w:M32 45 L62 45 L72 60 L24 60 Z'], front: ['l:M49 61 L49 78 M55 67 L60 67 M2 90 L98 90', `k:${C(25, 80, 9)}`, `k:${C(75, 80, 9)}`, `w:${C(25, 80, 3.5)}`, `w:${C(75, 80, 3.5)}`] },
  bike: { name: 'Biking', place: 'road', thing: 'bike', who: [{ h: [52, 20], n: [50, 31], p: [42, 51], a: [[56, 43, 69, 46], [54, 45, 68, 47]], l: [[56, 59, 50, 74], [45, 64, 53, 80]] }], back: [`l:${C(24, 74, 15)} ${C(78, 74, 15)}`, 'l:M24 74 L41 55 L69 55 L51 75 L24 74 M41 55 L51 75 M78 74 L67 46 L75 44', 'k:M34 51 L48 51 L46 54 L36 54 Z', 'l:M3 38 L16 38 M1 48 L11 48'] },
  travel: { name: 'Travelling', place: 'road', thing: 'plane', who: [{ h: [32, 38], n: [32, 49], p: [32, 69], a: [[21, 54, 14, 43], [43, 60, 58, 61]], l: [[28, 80, 26, 89], [36, 80, 38, 89]] }], front: ['l:M63 68 L63 60 L78 60 L78 68', 'c:M58 68 L84 68 L84 88 L58 88 Z', 'l:M66 72 L66 84 M76 72 L76 84', 'w:M57 26 L85 15 Q93 12 94 17 Q94 21 87 23 L62 33 Q55 32 57 26 Z', 'l:M73 20 L66 9 M77 26 L84 37 M60 25 L55 17'] },
  shop: { name: 'Shopping', place: 'market', who: [stand(26, [[37, 53, 44, 53], [35, 57, 44, 55]])], front: ['c:M58 42 L70 42 L70 58 L58 58 Z', `b:${C(80, 50, 8)}`, 'l:M42 53 L50 54 L58 79 L88 79 M51 58 L94 58 L88 73 L56 73 M67 58 L68 73 M80 58 L79 73', `k:${C(62, 86, 3)}`, `k:${C(84, 86, 3)}`] },
  rain: { name: 'Rainy day', place: 'road', thing: 'umbrella', weather: 'rain', who: [{ h: [46, 43], n: [46, 53], p: [46, 72], a: [[56, 62, 61, 53], [37, 63, 35, 72]], l: [[43, 80, 41, 89], [50, 80, 52, 89]] }], front: ['l:M54 28 L62 58', 'c:M16 31 Q20 7 52 6 Q84 7 90 32 Q81 25 72 32 Q63 25 54 31 Q45 24 36 31 Q27 24 16 31 Z', 'l:M8 40 L5 50 M14 60 L11 70 M92 46 L89 56 M82 62 L79 72 M94 72 L91 82 M22 78 L20 85 M62 91 Q76 87 90 91'] },
  book: { name: 'Reading or studying', place: 'school', thing: 'book', who: [{ h: [44, 37], n: [44, 48], p: [44, 73], a: [[30, 62, 32, 68], [58, 62, 56, 68]], l: [[22, 82, 50, 88], [66, 82, 38, 88]] }], back: ['l:M86 89 L86 32 M78 89 L94 89', 'c:M75 32 L97 32 L91 16 L81 16 Z'], front: ['w:M44 62 Q36 56 25 60 L25 76 Q36 72 44 78 Q52 72 63 76 L63 60 Q52 56 44 62 Z', 'l:M44 62 L44 78'] },
  sleep: { name: 'Sleeping', place: 'bedroom', who: [{ h: [25, 55] }], back: BED, front: [BLANKET, 'l:M46 34 L57 34 L46 46 L57 46 M64 19 L71 19 L64 27 L71 27'] },
  sick: { name: 'Not feeling well', place: 'clinic', thing: 'medicine', who: [{ h: [25, 55] }], back: BED, front: [BLANKET, 'b:M66 25 L82 25 L82 47 L66 47 Z', 'w:M69 17 L79 17 L79 25 L69 25 Z', 'l:M74 31 L74 41 M69 36 L79 36'] },
  gym: { name: 'Exercise', place: 'city', thing: 'dumbbell', who: [{ h: [50, 41], n: [50, 52], p: [50, 71], a: [[35, 47, 29, 21], [65, 47, 71, 21]], l: [[43, 81, 39, 89], [57, 81, 61, 89]] }], back: ['l:M8 18 L92 18', 'c:M13 5 L21 5 L21 31 L13 31 Z', 'c:M79 5 L87 5 L87 31 L79 31 Z'] },
  ball: { name: 'Playing sports', place: 'city', thing: 'ball', who: [stand(34, [[23, 49, 14, 39], [46, 49, 55, 41]], [[30, 76, 25, 89], [45, 73, 55, 82]])], front: [`c:${C(75, 66, 12)}`, 'l:M63 66 L87 66 M75 54 L75 78 M91 50 L95 46 M92 60 L98 58'] },
  music: { name: 'Music', place: 'city', thing: 'guitar', who: [{ h: [40, 32], n: [40, 43], p: [40, 65], a: [[27, 49, 17, 37], [55, 54, 56, 46]], l: [[36, 77, 32, 89], [45, 77, 49, 89]] }], front: ['l:M56 43 L58 51', `k:${C(55, 40, 3.4)}`, 'l:M75 38 L75 17 L89 13 L89 34', `k:${C(71.5, 38, 3.6)}`, `k:${C(85.5, 34, 3.6)}`, 'c:M73 58 L95 58 L95 89 L73 89 Z', `w:${C(84, 77, 7)}`, `w:${C(84, 64, 2.6)}`] },
  cake: { name: 'Celebrating', place: 'home', thing: 'cake', who: [{ h: [30, 33], n: [30, 44], p: [30, 66], a: [[19, 50, 11, 36], [41, 50, 48, 36]], l: [[26, 77, 24, 89], [34, 77, 36, 89]] }], front: ['w:M50 67 L97 67 L97 71 L50 71 Z', 'l:M56 71 L55 89 M91 71 L92 89', 'c:M57 51 L90 51 L90 67 L57 67 Z', 'l:M57 57 Q62 63 68 57 Q74 63 79 57 Q84 63 90 57 M65 51 L65 42 M74 51 L74 42 M82 51 L82 42', 'k:M65 39 L66 36 L64 36 Z', 'k:M74 39 L75 36 L73 36 Z', 'k:M82 39 L83 36 L81 36 Z', 'l:M56 14 L59 19 M70 22 L75 20 M84 10 L86 15 M8 16 L12 19 M52 27 L55 25'] },
  gift: { name: 'A gift', place: 'home', thing: 'gift', who: [stand(30, [[19, 49, 11, 37], [42, 53, 52, 50]])], front: ['c:M54 60 L88 60 L88 89 L54 89 Z', 'b:M51 51 L91 51 L91 60 L51 60 Z', 'l:M71 51 L71 89 M71 51 Q57 37 58 46 Q60 51 71 51 M71 51 Q85 37 84 46 Q82 51 71 51'] },
  flowers: { name: 'Flowers', place: 'home', thing: 'flowers', who: [stand(36, [[25, 54, 26, 65], [48, 56, 58, 58]])], front: ['l:M62 64 L62 42 M62 62 L74 44 M62 62 L84 54', `c:${C(62, 37, 6)}`, `b:${C(76, 40, 6)}`, `c:${C(87, 52, 6)}`, 'w:M54 54 L72 60 L60 76 Z'] },
  cat: { name: 'With a cat', place: 'home', thing: 'cat', who: [{ h: [30, 39], n: [32, 50], p: [30, 73], a: [[44, 62, 58, 63], [40, 66, 56, 69]], l: [[45, 80, 33, 88], [40, 86, 24, 89]] }], front: ['c:M60 89 Q56 70 66 65 L64 51 L71 56 Q76 54 81 56 L88 51 L87 65 Q94 72 88 89 Z', 'l:M71 61 L71 63 M80 61 L80 63 M73 67 Q75.5 70 78 67 M88 86 Q99 84 95 70'] },
  dog: { name: 'With a dog', place: 'road', thing: 'dog', who: [stand(26, [[16, 54, 16, 64], [37, 53, 46, 53]])], front: ['l:M46 53 Q58 66 74 60 M62 76 L61 89 M68 77 L68 89 M79 77 L79 89 M85 76 L86 89 M59 67 Q51 62 52 53', 'c:M59 64 Q72 60 86 62 L87 77 Q72 80 60 77 Z', 'c:M74 46 Q86 41 91 49 L98 54 Q97 62 88 62 Q76 64 74 46 Z', 'k:M76 46 Q70 49 71 60 Q78 61 80 50 Z', `k:${C(88, 51, 1)}`] },
  bird: { name: 'Birds', place: 'hills', thing: 'bird', who: [stand(34, [[23, 54, 23, 65], [47, 54, 60, 48]])], front: ['c:M60 40 Q62 29 73 32 L90 24 L86 40 Q76 50 64 45 Z', 'l:M60 37 L54 39 M69 46 L68 51 M75 45 L75 50 M84 62 Q88 57 91 62 Q94 57 98 62', `k:${C(66, 37, 1)}`] },
  plant: { name: 'Plants', place: 'home', thing: 'plant', who: [{ h: [27, 31], n: [27, 42], p: [27, 64], a: [[17, 53, 17, 63], [38, 52, 47, 50]], l: [[23, 76, 21, 89], [31, 76, 33, 89]] }], front: ['c:M48 43 L64 43 L64 57 L48 57 Z', 'l:M64 54 L76 42 M72 40 L79 46 M52 43 Q56 35 60 43 M80 50 L80 54 M85 48 L85 52 M83 57 L83 60', 'w:M71 78 L91 78 L88 89 L74 89 Z', 'l:M81 78 L81 67', 'c:M81 73 Q70 71 70 62 Q80 63 81 73 Z', 'c:M81 71 Q83 62 93 62 Q92 71 81 71 Z'] },
  camera: { name: 'Taking photos', place: 'hills', thing: 'camera', who: [stand(34, [[26, 57, 48, 53], [46, 58, 54, 55]])], front: ['k:M46 43 L66 43 L66 57 L46 57 Z', 'k:M51 43 L53 39 L59 39 L61 43 Z', `w:${C(56, 50, 4.4)}`, 'l:M72 43 L78 39 M73 50 L81 50 M72 57 L78 61 M89 89 L89 77 M89 84 L94 80', `c:${C(89, 71, 6)}`] },
  letter: { name: 'A letter or email', place: 'home', thing: 'letter', who: [stand(34, [[23, 54, 24, 65], [45, 57, 53, 58]])], front: ['w:M52 46 L88 46 L88 70 L52 70 Z', 'l:M52 46 L70 60 L88 46', 'c:M70 40 Q62 34 66 29 Q69 28 70 32 Q71 28 74 29 Q78 34 70 40 Z'] },
  money: { name: 'Money', place: 'office', thing: 'money', who: [stand(34, [[23, 54, 24, 65], [46, 54, 52, 47]])], front: [`b:${C(56, 41, 7)}`, 'l:M56 38 L56 44', 'c:M62 80 L82 80 L82 89 L62 89 Z', 'c:M64 71 L84 71 L84 80 L64 80 Z', 'c:M62 62 L82 62 L82 71 L62 71 Z', `b:${C(92, 82, 6)}`] },
  pray: { name: 'Prayer', place: 'home', thing: 'candle', who: [stand(34, [[22, 57, 33, 54], [46, 57, 35, 54]])], front: ['w:M69 58 L81 58 L81 82 L69 82 Z', 'c:M75 39 Q83 49 75 55 Q67 49 75 39 Z', 'l:M75 58 L75 55 M60 83 L90 83 M65 83 L65 89 M85 83 L85 89 M61 45 L56 42 M89 45 L94 42 M75 33 L75 28'] },
  // ---- Every day
  scissors: { name: 'A haircut', place: 'market', thing: 'scissors', who: [{ h: [38, 34], n: [38, 45], p: [38, 66], a: [], l: [[46, 76, 44, 89], [51, 74, 50, 89]] }], back: ['b:M20 48 L26 48 L28 74 L51 74 L51 79 L22 79 Z', 'l:M36 79 L36 89 M27 89 L46 89'], front: ['c:M38 46 Q53 50 56 72 L20 72 Q23 50 38 46 Z', 'w:M79 60 L83 57 L91 32 Q92 27 88 30 Z', 'w:M87 60 L83 57 L75 32 Q74 27 78 30 Z', `l:${C(76, 65, 5.5)} ${C(90, 65, 5.5)}`, 'l:M62 84 Q66 81 67 86 M72 88 Q76 84 78 88 M84 85 Q88 82 89 87'] },
  laundry: { name: 'Laundry', place: 'home', thing: 'laundry', who: [stand(24, [[14, 54, 14, 65], [36, 54, 49, 45]])], front: ['c:M44 34 L51 30 Q55 34 59 30 L66 34 L63 41 L59 39 L59 47 L51 47 L51 39 L47 41 Z', 'w:M54 51 L92 51 L92 89 L54 89 Z', `b:${C(73, 72, 11)}`, 'l:M65 73 Q69 69 73 73 Q77 77 81 73 M59 57 L69 57', `k:${C(85, 57, 1.8)}`] },
  broom: { name: 'Cleaning', place: 'home', thing: 'broom', who: [stand(38, [[49, 50, 58, 45], [47, 60, 62, 57]])], front: ['l:M55 32 L70 74', 'c:M64 76 L76 72 L88 87 L64 89 Z', 'l:M70 78 L73 87 M75 77 L81 86 M91 80 Q94 76 97 80 M92 88 Q95 85 98 88', 'b:M5 74 L20 74 L18 89 L7 89 Z', 'l:M5 74 Q12 62 20 74'] },
  bath: { name: 'A bath', place: 'home', thing: 'bath', who: [{ h: [42, 36], n: [42, 47], p: [42, 66], a: [[30, 50, 23, 40], [54, 54, 62, 59]], l: [] }], back: ['l:M88 64 L88 16 Q88 9 80 9 L74 9'], front: ['k:M67 9 L80 9 L83 15 L64 15 Z', 'l:M68 20 L67 26 M74 20 L74 28 M80 20 L81 26', 'w:M8 62 L92 62 Q92 83 78 83 L22 83 Q8 83 8 62 Z', 'l:M22 83 L20 89 M78 83 L80 89', `w:${C(22, 60, 5)}`, `w:${C(32, 58, 6)}`, `w:${C(43, 60, 5)}`, `w:${C(54, 59, 5.5)}`, `w:${C(15, 44, 2.5)}`, 'c:M66 61 Q65 54 72 55 Q71 48 77 48 Q83 49 81 55 L82 61 Z', `k:${C(77, 52, 0.8)}`] },
  dishes: { name: 'Washing dishes', place: 'kitchen', thing: 'dishes', who: [stand(36, [[25, 54, 30, 61], [48, 56, 53, 55]])], front: ['w:M6 63 L94 63 L94 89 L6 89 Z', 'b:M44 63 L78 63 L75 75 L47 75 Z', 'l:M84 63 L84 44 Q84 37 77 37 Q70 37 70 44 M70 48 L70 58 M6 80 L94 80', `w:${C(58, 53, 8)}`, `l:${C(58, 53, 4.5)}`, `w:${C(50, 65, 3)}`, `w:${C(57, 66, 3.5)}`, `w:${C(65, 65, 3)}`, 'c:M10 59 L25 59 L23 63 L12 63 Z', 'c:M10 55 L25 55 L23 59 L12 59 Z'] },
  clothes: { name: 'New clothes', place: 'market', thing: 'clothes', who: [stand(28, [[17, 54, 16, 65], [41, 52, 58, 44]])], back: ['l:M52 24 L97 24 M56 24 L56 89 M94 24 L94 89 M51 89 L61 89 M89 89 L99 89'], front: ['l:M68 30 L68 24 M83 30 L83 24', 'c:M59 35 L64 30 Q68 34 72 30 L77 35 L74 42 L72 40 L72 56 L64 56 L64 40 L62 42 Z', 'b:M80 30 L86 30 L85 40 L91 62 L75 62 L81 40 Z'] },
  tools: { name: 'Fixing things', place: 'home', thing: 'tools', who: [stand(30, [[19, 54, 18, 65], [42, 52, 52, 44]])], front: ['b:M49 46 L54 49 L66 28 L61 25 Z', 'b:M59 27 Q54 17 63 12 L63 20 L68 23 L75 19 Q75 30 65 30 Z', 'c:M56 68 L94 68 L94 89 L56 89 Z', 'l:M66 68 L66 59 L84 59 L84 68 M56 76 L94 76', 'k:M72 73 L78 73 L78 80 L72 80 Z'] },
  boxes: { name: 'Moving boxes', place: 'home', thing: 'boxes', who: [stand(28, [[36, 60, 46, 66], [20, 60, 36, 67]])], front: ['c:M35 50 L58 50 L58 69 L35 69 Z', 'l:M46.5 50 L46.5 57', 'b:M64 66 L95 66 L95 89 L64 89 Z', 'c:M69 44 L90 44 L90 66 L69 66 Z', 'l:M79.5 66 L79.5 73 M79.5 44 L79.5 51 M84 82 L90 82'] },
  meeting: { name: 'A meeting', place: 'office', thing: 'meeting', who: [stand(28, [[17, 54, 16, 65], [40, 51, 50, 43]])], back: ['l:M64 54 L58 89 M86 54 L92 89', 'w:M52 14 L97 14 L97 56 L52 56 Z'], front: ['c:M59 40 L67 40 L67 50 L59 50 Z', 'b:M71 32 L79 32 L79 50 L71 50 Z', 'c:M83 22 L91 22 L91 50 L83 50 Z', 'l:M56 50 L94 50 M50 43 L62 33'] },
  exam: { name: 'An exam', place: 'school', thing: 'exam', who: [{ h: [32, 30], n: [32, 41], p: [32, 66], a: [[21, 56, 27, 65], [44, 58, 53, 55]], l: [[28, 77, 26, 89], [37, 77, 39, 89]] }], front: [...TABLE, 'w:M60 20 L93 20 L93 66 L60 66 Z', 'l:M65 31 L68 34 L73 27 M77 31 L88 31 M65 43 L68 46 L73 39 M77 43 L88 43 M77 55 L88 55', 'c:M48 58 L53 61 L64 48 L60 44 Z', 'k:M60 44 L64 48 L67 41 Z'] },
  diploma: { name: 'Graduation', place: 'school', thing: 'diploma', who: [stand(34, [[23, 49, 14, 38], [46, 51, 55, 43]])], front: ['w:M47 43 L63 35 L66 41 L50 49 Z', 'c:M54 39 L58 37 L61 43 L57 45 Z', 'k:M60 15 L78 7 L96 15 L78 23 Z', 'k:M69 20 L69 27 Q78 32 87 27 L87 20 L78 24 Z', 'l:M96 15 L96 28', 'c:M66 62 L92 62 L92 89 L66 89 Z', 'w:M61 55 L97 55 L97 62 L61 62 Z', `w:${star(79, 76, 7)}`] },
  // ---- Food
  grill: { name: 'A barbecue', place: 'home', thing: 'grill', who: [stand(28, [[17, 54, 17, 65], [40, 53, 52, 47]])], front: ['l:M64 72 L58 89 M84 72 L90 89', 'k:M54 58 L94 58 Q92 75 74 75 Q56 75 54 58 Z', 'c:M61 54 Q58 50 62 48 L72 48 Q76 51 72 54 Z', `b:${C(84, 51, 4.5)}`, 'l:M52 47 L61 50 M66 42 Q63 38 66 34 Q69 30 66 26 M80 41 Q77 37 80 33 Q83 29 80 25'] },
  icecream: { name: 'Ice cream', place: 'cafe', thing: 'icecream', who: [stand(34, [[23, 54, 23, 65], [47, 60, 62, 60]])], front: ['w:M56 48 L78 48 L67 76 Z', 'l:M62 48 L71 66 M72 48 L63 66', `c:${C(67, 40, 10)}`, `b:${C(67, 26, 8)}`, `k:${C(67, 16, 2.2)}`] },
  drinks: { name: 'Having drinks', place: 'city', thing: 'drinks', who: [{ h: [23, 36], n: [23, 47], p: [23, 68], a: [[13, 56, 12, 67], [34, 56, 43, 50]], l: [[19, 78, 17, 89], [27, 78, 29, 89]] }, { h: [77, 36], n: [77, 47], p: [77, 68], a: [[66, 56, 57, 50], [87, 56, 88, 67]], l: [[73, 78, 71, 89], [81, 78, 83, 89]] }], front: ['c:M41 39 L49 39 L49 53 L41 53 Z', 'w:M40 39 Q40 33 45 35 Q50 33 50 39 Z', 'c:M51 39 L59 39 L59 53 L51 53 Z', 'w:M50 39 Q50 33 55 35 Q60 33 60 39 Z', 'l:M50 27 L50 21 M44 28 L41 23 M56 28 L59 23'] },
  // ---- People
  baby: { name: 'With a baby', place: 'home', thing: 'baby', who: [stand(26, [[15, 54, 15, 65], [39, 56, 53, 63]]), { ...stand(50, [[37, 50, 27, 42], [63, 46, 71, 34]]), move: 'translate(43 44) scale(.51)', scale: 0.51 }], front: [`c:${heart(68, 34, 6)}`, `b:${C(92, 83, 6)}`, 'l:M86 83 L98 83'] },
  wedding: { name: 'A wedding', place: 'city', thing: 'wedding', who: [{ h: [31, 38], n: [31, 49], p: [31, 70], a: [[21, 57, 20, 68], [41, 58, 48, 60]], l: [[27, 80, 25, 89], [35, 80, 37, 89]] }, { h: [69, 38], n: [69, 49], p: [69, 70], a: [[59, 58, 52, 60], [79, 57, 80, 68]], l: [[65, 80, 63, 89], [73, 80, 75, 89]] }], back: ['l:M7 89 L7 34 Q7 4 50 4 Q93 4 93 34 L93 89', `c:${C(9, 26, 4)}`, `b:${C(20, 12, 4)}`, `c:${C(36, 6, 4)}`, `b:${C(64, 6, 4)}`, `c:${C(80, 12, 4)}`, `b:${C(91, 26, 4)}`, 'w:M68 18 Q90 22 91 70 L74 66 Z'], front: ['w:M44 58 L56 58 L50 70 Z', `c:${C(45, 55, 4)}`, `b:${C(55, 55, 4)}`, `c:${C(50, 51, 4)}`, `c:${heart(50, 24, 5)}`] },
  // ---- Getting around
  bus: { name: 'On the bus', place: 'road', thing: 'bus', who: [{ h: [50, 34], n: [50, 45], p: [50, 55], a: [], l: [], move: 'translate(26 31) scale(.44)', scale: 0.44 }], back: ['c:M3 34 Q3 26 11 26 L89 26 Q97 26 97 34 L97 79 L3 79 Z', 'w:M9 34 L30 34 L30 58 L9 58 Z', 'w:M36 34 L60 34 L60 58 L36 58 Z', 'w:M66 34 L92 34 L92 58 L66 58 Z'], front: ['l:M3 66 L97 66 M2 90 L98 90', `k:${C(23, 80, 9)}`, `k:${C(76, 80, 9)}`, `w:${C(23, 80, 3.5)}`, `w:${C(76, 80, 3.5)}`, `w:${C(92, 72, 2.5)}`] },
  train: { name: 'On the train', place: 'road', thing: 'train', who: [{ h: [50, 34], n: [50, 45], p: [50, 55], a: [], l: [], move: 'translate(24 30) scale(.44)', scale: 0.44 }], back: ['b:M2 28 L72 28 Q92 32 97 64 L97 75 L2 75 Z', 'w:M7 35 L28 35 L28 56 L7 56 Z', 'w:M34 33 L58 33 L58 57 L34 57 Z', 'w:M65 36 L74 36 Q84 42 87 56 L65 56 Z'], front: ['c:M2 63 L96 63 L97 70 L2 70 Z', `k:${C(16, 78, 5)}`, `k:${C(30, 78, 5)}`, `k:${C(66, 78, 5)}`, `k:${C(80, 78, 5)}`, 'l:M2 84 L98 84 M10 85 L8 91 M27 85 L25 91 M44 85 L42 91 M61 85 L59 91 M78 85 L76 91 M95 85 L93 91'] },
  motorbike: { name: 'On a motorbike', place: 'road', thing: 'motorbike', who: [{ h: [44, 24], n: [43, 35], p: [38, 55], a: [[53, 46, 64, 45], [51, 50, 63, 47]], l: [[53, 60, 50, 75], [50, 64, 46, 77]] }], back: [`k:${C(21, 76, 13)}`, `w:${C(21, 76, 6)}`, `k:${C(80, 76, 13)}`, `w:${C(80, 76, 6)}`, 'l:M66 43 L80 76', 'c:M22 62 L48 60 L62 50 L71 52 L70 66 L58 78 L36 78 L30 68 Z', 'k:M20 57 L46 57 L46 62 L22 62 Z'], front: ['l:M61 44 L70 41', `w:${C(74, 50, 4)}`, 'l:M4 66 L1 66 M4 73 L0 73 M2 90 L98 90'] },
  // ---- Outdoors
  swim: { name: 'Swimming', place: 'sea', thing: 'swim', who: [{ h: [38, 46], n: [38, 57], p: [38, 74], a: [[25, 50, 17, 36], [51, 56, 61, 47]], l: [] }], back: ['l:M78 78 L78 44 Q78 37 84 37 M92 78 L92 44 Q92 37 98 37 M78 52 L92 52 M78 62 L92 62'], front: ['b:M2 72 Q10 65 18 72 Q26 79 34 72 Q42 65 50 72 Q58 79 66 72 Q74 65 82 72 Q90 79 98 72 L98 93 L2 93 Z', 'l:M12 84 Q17 80 22 84 M42 86 Q47 82 52 86 M72 85 Q77 81 82 85'] },
  fishing: { name: 'Fishing', place: 'sea', thing: 'fishing', who: [{ h: [26, 34], n: [26, 45], p: [26, 66], a: [[37, 57, 47, 53], [35, 61, 44, 57]], l: [[42, 67, 43, 82], [38, 69, 37, 83]] }], back: ['l:M10 74 L10 93 M42 74 L42 93', 'w:M2 69 L50 69 L50 75 L2 75 Z'], front: ['l:M40 60 L86 20 L86 62', 'c:M88 66 Q82 58 72 65 L65 60 L65 74 L72 69 Q82 76 88 66 Z', `k:${C(83, 65, 1)}`, 'l:M52 84 Q60 77 68 84 Q76 91 84 84 Q91 77 98 83 M54 93 Q62 87 70 93'] },
  campfire: { name: 'A campfire', place: 'hills', thing: 'campfire', who: [{ h: [24, 38], n: [24, 49], p: [24, 71], a: [[34, 61, 45, 58], [32, 65, 43, 62]], l: [[39, 75, 38, 89], [34, 77, 31, 89]] }], back: ['c:M6 75 L38 75 L38 84 L6 84 Z'], front: ['l:M42 61 L60 53', 'w:M59 49 L66 47 L68 53 L61 55 Z', 'l:M60 90 L94 83 M60 83 L94 90', 'c:M77 85 Q62 78 68 63 Q71 70 74 67 Q71 56 79 48 Q80 60 86 65 Q88 63 88 59 Q97 76 77 85 Z', 'w:M78 85 Q71 79 78 70 Q85 79 78 85 Z', `b:${star(54, 14, 4)}`, `b:${star(72, 26, 3.5)}`] },
  kite: { name: 'Flying a kite', place: 'hills', thing: 'kite', who: [stand(28, [[17, 54, 17, 65], [41, 52, 50, 44]])], front: ['l:M50 44 Q62 48 77 22', 'c:M77 5 L92 20 L77 42 L64 20 Z', 'l:M77 5 L77 42 M64 20 L92 20 M77 42 Q86 48 79 55 Q72 62 81 70', 'b:M79 55 L72 51 L73 59 Z', 'b:M79 55 L86 52 L85 60 Z', 'l:M2 90 Q50 86 98 90'] },
  stars: { name: 'Looking at the stars', place: 'hills', thing: 'stars', who: [{ h: [32, 48], n: [32, 59], p: [35, 80], a: [[21, 71, 17, 86], [44, 70, 50, 84]], l: [[54, 72, 60, 89], [60, 76, 71, 89]] }], front: ['c:M76 8 Q62 18 74 34 Q80 40 90 38 Q80 48 68 42 Q54 33 60 18 Q65 8 76 8 Z', `b:${star(91, 18, 5)}`, `b:${star(46, 12, 4)}`, `b:${star(14, 18, 5)}`, `b:${star(86, 58, 4)}`, 'l:M2 90 L98 90 M26 8 L20 12'] },
  // ---- Fun
  game: { name: 'Playing games', place: 'home', thing: 'game', who: [{ h: [32, 37], n: [32, 48], p: [32, 73], a: [[18, 58, 20, 64], [46, 58, 44, 64]], l: [[10, 83, 40, 88], [54, 83, 24, 88]] }], front: ['c:M20 60 Q32 56 44 60 Q50 74 42 73 L38 68 L26 68 L22 73 Q14 74 20 60 Z', 'l:M23 64 L29 64 M26 61 L26 67 M38 64 L39 64', 'k:M58 34 L98 34 L98 62 L58 62 Z', 'b:M61 37 L95 37 L95 59 L61 59 Z', 'l:M66 48 L74 48 M70 44 L70 52', `c:${C(84, 51, 3)}`, `c:${C(90, 45, 3)}`, 'l:M78 62 L78 70', 'w:M60 70 L96 70 L96 89 L60 89 Z', 'l:M60 79 L96 79'] },
  movie: { name: 'Watching a movie', place: 'home', thing: 'movie', who: [{ h: [28, 38], n: [28, 49], p: [28, 70], a: [[17, 60, 20, 70], [40, 62, 47, 62]], l: [[41, 74, 42, 89], [47, 72, 49, 89]] }], back: ['c:M8 50 L17 50 L19 74 L48 74 L48 81 L10 81 Z', 'l:M14 81 L14 89 M44 81 L44 89'], front: ['w:M46 52 Q44 45 50 46 Q53 41 57 45 Q64 45 62 52 Z', 'c:M46 52 L62 52 L60 70 L48 70 Z', 'l:M51 52 L52 70 M57 52 L56 70', 'w:M54 8 L98 8 L98 37 L54 37 Z', 'b:M71 15 L71 30 L84 22.5 Z', 'l:M76 37 L76 42 M68 42 L84 42'] },
  cards: { name: 'Cards and board games', place: 'home', thing: 'cards', who: [{ h: [50, 26], n: [50, 37], p: [50, 66], a: [[33, 52, 37, 57], [67, 52, 63, 57]], l: [[45, 76, 43, 89], [55, 76, 57, 89]] }], front: [...TABLE, 'w:M33 48 L42 45 L48 60 L39 63 Z', 'w:M67 48 L58 45 L52 60 L61 63 Z', 'c:M44 43 L56 43 L56 60 L44 60 Z', `w:${heart(50, 52, 3.5)}`, 'w:M75 55 L86 55 L86 66 L75 66 Z', `k:${C(78.5, 58.5, 1)}`, `k:${C(82.5, 62.5, 1)}`, 'b:M15 66 L26 66 L23 56 L18 56 Z', `b:${C(20.5, 53, 4)}`] },
  karaoke: { name: 'Karaoke', place: 'city', thing: 'karaoke', who: [stand(32, [[21, 49, 12, 38], [46, 60, 56, 53]])], front: ['l:M56 54 L54 45', `k:${C(54, 42, 4)}`, 'b:M66 26 L98 26 L98 50 L66 50 Z', 'l:M71 34 L92 34 M71 42 L85 42 M82 50 L82 57', 'c:M70 57 L94 57 L94 89 L70 89 Z', `w:${C(82, 77, 7)}`, `w:${C(82, 64, 2.6)}`, 'l:M56 20 L56 9 L65 7 L65 18', `k:${C(53.5, 20, 2.8)}`, `k:${C(62.5, 18, 2.8)}`] },
  dance: { name: 'Dancing', place: 'city', thing: 'dance', who: [{ h: [44, 30], n: [45, 41], p: [48, 62], a: [[31, 40, 25, 24], [60, 50, 71, 57]], l: [[38, 72, 27, 80], [59, 74, 60, 89]] }], front: ['l:M80 1 L80 10', `b:${C(80, 20, 10)}`, 'l:M71 16 L89 16 M71 24 L89 24 M76 11 Q73 20 76 29 M84 11 Q87 20 84 29 M66 34 L62 38 M80 36 L80 42 M94 34 L97 38', 'l:M14 44 Q9 52 14 60 M80 66 Q86 73 80 80 M6 90 L94 90'] },
  paint: { name: 'Painting', place: 'home', thing: 'paint', who: [stand(28, [[18, 58, 23, 65], [40, 55, 50, 50]])], back: ['l:M66 60 L58 89 M88 60 L96 89 M77 64 L77 89'], front: ['w:M57 24 L97 24 L97 65 L57 65 Z', `c:${C(86, 35, 5)}`, 'b:M58 64 L71 43 L80 56 L86 49 L96 64 Z', 'l:M46 53 L62 42', 'c:M8 64 Q7 55 17 56 Q29 56 29 64 Q27 70 21 66 Q12 73 8 64 Z', `k:${C(14, 61, 1.2)}`, `k:${C(20, 60, 1.2)}`] },
  basketball: { name: 'Basketball', place: 'city', thing: 'basketball', who: [{ h: [30, 38], n: [30, 49], p: [30, 67], a: [[20, 48, 14, 38], [43, 52, 50, 37]], l: [[23, 76, 16, 82], [37, 77, 41, 84]] }], front: [`c:${C(53, 24, 9)}`, 'l:M44 24 L62 24 M53 15 L53 33', 'l:M95 89 L95 26 L89 26', 'w:M84 10 L89 10 L89 38 L84 38 Z', 'c:M64 33 L84 33 L84 36 L64 36 Z', 'l:M66 36 L69 51 M82 36 L79 51 M71 36 L75 51 M77 36 L73 51 M67 43 L81 43', 'l:M14 90 L44 90'] },
  run: { name: 'Running', place: 'road', thing: 'run', who: [{ h: [48, 26], n: [47, 37], p: [44, 59], a: [[35, 48, 27, 40], [59, 51, 67, 42]], l: [[58, 68, 59, 88], [36, 73, 20, 74]] }], front: ['l:M5 34 L18 34 M2 45 L14 45 M5 56 L16 56 M2 90 L98 90', 'c:M80 89 L87 68 L94 89 Z', 'l:M84 78 L90 78'] },
  yoga: { name: 'Stretching', place: 'home', thing: 'yoga', who: [{ h: [50, 40], n: [50, 51], p: [50, 73], a: [[30, 50, 22, 24], [70, 50, 78, 24]], l: [[26, 82, 58, 87], [74, 82, 42, 87]] }], back: ['c:M10 86 L90 86 L95 94 L5 94 Z'], front: ['b:M84 62 L93 62 L93 84 L84 84 Z', 'k:M86 56 L91 56 L91 62 L86 62 Z', 'l:M8 40 Q13 36 18 40 M6 48 Q11 44 16 48'] },
  fair: { name: 'At the fair', place: 'city', thing: 'fair', who: [{ ...stand(50, [[38, 46, 29, 34], [62, 46, 71, 34]]), move: 'translate(-11 34) scale(.62)', scale: 0.62 }], back: [`l:${C(65, 37, 27)}`, 'l:M65 10 L65 64 M41.6 23.5 L88.4 50.5 M41.6 50.5 L88.4 23.5 M65 37 L51 89 M65 37 L79 89 M44 90 L98 90', `c:${C(65, 10, 5)}`, `b:${C(88.4, 23.5, 5)}`, `c:${C(88.4, 50.5, 5)}`, `b:${C(65, 64, 5)}`, `c:${C(41.6, 50.5, 5)}`, `b:${C(41.6, 23.5, 5)}`, `w:${C(65, 37, 4)}`] },
  // ---- Special days
  christmas: { name: 'Christmas', place: 'home', thing: 'christmas', who: [stand(26, [[15, 54, 15, 65], [39, 53, 50, 48]])], front: ['w:M69 80 L77 80 L77 89 L69 89 Z', 'b:M73 14 L86 37 L80 37 L91 58 L84 58 L98 80 L48 80 L62 58 L55 58 L66 37 L60 37 Z', `c:${star(73, 11, 7)}`, `c:${C(71, 33, 2.6)}`, `w:${C(78, 47, 2.6)}`, `c:${C(67, 53, 2.6)}`, `w:${C(60, 72, 2.6)}`, `c:${C(74, 67, 2.6)}`, `w:${C(87, 73, 2.6)}`, `c:${C(52, 51, 3.5)}`] },
  fireworks: { name: 'Fireworks', place: 'city', thing: 'fireworks', who: [{ ...stand(50, [[38, 46, 29, 34], [62, 46, 71, 34]]), move: 'translate(16 28) scale(.68)', scale: 0.68 }], front: [...burst(22, 22, 18, 'c'), ...burst(76, 22, 19, 'b'), 'l:M22 46 Q25 56 20 66 M77 47 Q74 57 79 67 M2 90 L98 90'] },
  // ---- Hard days
  memorial: { name: 'Remembering someone', place: 'hills', thing: 'memorial', who: [stand(30, [[22, 60, 37, 63], [42, 60, 39, 65]])], front: ['l:M39 66 L42 52', `c:${C(43, 49, 4.5)}`, 'w:M60 89 L60 58 Q60 42 76 42 Q92 42 92 58 L92 89 Z', `c:${heart(76, 62, 7)}`, `b:${C(66, 85, 4)}`, `c:${C(74, 86, 4)}`, 'w:M50 79 L55 79 L55 89 L50 89 Z', 'c:M52.5 69 Q57 74 52.5 77 Q48 74 52.5 69 Z', 'l:M2 90 L98 90'] },
  heartbreak: { name: 'A broken heart', place: 'bedroom', thing: 'heartbreak', who: [{ h: [30, 46], n: [30, 57], p: [28, 78], a: [[19, 68, 15, 86], [41, 67, 50, 71]], l: [[52, 66, 52, 89], [48, 68, 45, 89]] }], front: ['c:M72 32 Q65 21 58 26 Q50 33 57 46 Q62 55 71 63 L68 53 L75 46 L68 39 Z', 'c:M80 32 Q87 21 94 26 Q101 34 94 46 Q89 55 79 64 L76 54 L83 47 L76 40 Z', 'l:M6 89 L94 89'] },
  argument: { name: 'An argument', place: 'home', thing: 'argument', who: [{ h: [22, 38], n: [22, 49], p: [22, 69], a: [[11, 58, 18, 66], [34, 57, 43, 55]], l: [[18, 79, 16, 89], [26, 79, 28, 89]] }, { h: [78, 38], n: [78, 49], p: [78, 69], a: [[66, 57, 57, 55], [89, 58, 82, 66]], l: [[74, 79, 72, 89], [82, 79, 84, 89]] }], front: ['c:M53 22 L43 40 L50 40 L46 54 L59 35 L52 35 L58 22 Z', 'l:M50 16 Q38 14 41 7 Q46 1 54 5 Q62 9 56 14 Q49 17 47 10 Q50 5 58 8'] },
  tooth: { name: 'At the dentist', place: 'clinic', thing: 'tooth', who: [stand(26, [[15, 54, 15, 65], [38, 58, 50, 57]])], front: ['b:M48 38 L53 38 L53 66 L48 66 Z', 'w:M53 38 L58 38 L58 49 L53 49 Z', 'w:M64 46 Q63 33 73 34 Q80 38 87 34 Q97 33 96 46 Q96 54 92 60 Q91 78 86 78 Q82 78 81 66 Q80 62 79 66 Q78 78 74 78 Q69 78 68 60 Q64 54 64 46 Z', 'l:M90 20 L90 28 M86 24 L94 24 M70 44 Q70 40 74 40'] },
} satisfies Record<string, Act>

export type ActName = keyof typeof ACTS
/** The same pictures under short headings, so one is easy to find by hand. */
export const GROUPS: [title: string, names: ActName[]][] = [
  ['Every day', ['home', 'sleep', 'work', 'meeting', 'book', 'exam', 'broom', 'laundry', 'dishes', 'bath', 'scissors', 'clothes', 'shop', 'money', 'phone', 'letter', 'tools', 'boxes']],
  ['Food', ['coffee', 'eat', 'cook', 'grill', 'icecream', 'drinks']],
  ['People and pets', ['friends', 'baby', 'cat', 'dog', 'bird']],
  ['Going places', ['walk', 'city', 'car', 'bus', 'train', 'motorbike', 'bike', 'travel', 'boat']],
  ['Outdoors', ['sea', 'swim', 'fishing', 'hills', 'campfire', 'kite', 'stars', 'plant', 'rain']],
  ['Fun', ['game', 'movie', 'cards', 'music', 'karaoke', 'dance', 'paint', 'camera', 'ball', 'basketball', 'gym', 'run', 'yoga', 'fair']],
  ['Special days', ['cake', 'gift', 'flowers', 'wedding', 'diploma', 'christmas', 'fireworks', 'pray']],
  ['Hard days', ['sick', 'tooth', 'heartbreak', 'argument', 'memorial']],
]
export const ACT_NAMES = Object.keys(ACTS) as ActName[]
export const act = (name: ActName): Act => ACTS[name]

const BY_THING = Object.fromEntries(ACT_NAMES.filter((n) => act(n).thing).map((n) => [act(n).thing, n])) as Partial<Record<Scene['things'][number], ActName>>
const BY_PLACE: Record<Scene['place'], ActName> = {
  home: 'home', bedroom: 'sleep', kitchen: 'cook', office: 'work', school: 'book', city: 'city', road: 'walk', sea: 'sea', hills: 'hills', market: 'shop', cafe: 'coffee', clinic: 'sick',
}

/** What to draw for a saved scene. The first thing mentioned wins, then the weather, then the place. */
export function actOf(scene: Scene): ActName {
  for (const thing of scene.things) {
    if (thing === 'person') {
      if (scene.mood === 'loved') return 'friends'
      continue
    }
    const found = BY_THING[thing]
    if (found) return found
  }
  return scene.weather === 'rain' ? 'rain' : BY_PLACE[scene.place]
}

/** The whole picture for a scene: the AI's own drawing next to the character, or one of the ready-made ones. */
export const pictureOf = (scene: Scene): Act =>
  scene.own ? { name: scene.own.name, place: scene.place, who: [stand(26, [[15, 54, 15, 65], [38, 53, 46, 46]])], front: ownShapes(scene.own) } : act(actOf(scene))

/** The scene to save when the user picks an activity, so it is drawn the same way later. */
export function sceneFor(name: ActName, mood: Scene['mood'], old: Scene): Scene {
  const a = act(name)
  return { sky: old.sky, weather: a.weather ?? (old.weather === 'rain' ? 'cloudy' : old.weather), place: a.place, things: a.thing ? [a.thing] : [], mood }
}
const SAID: Partial<Record<Scene['weather'], string>> = { sunny: ' Sunny.', cloudy: ' Cloudy.', windy: ' Windy.', rain: ' Raining.' }
export const doodleWords = (scene: Scene) => `Doodle: ${pictureOf(scene).name.toLowerCase()}.${(weatherOf(scene).shapes.length && SAID[scene.weather]) || ''} Mood: ${scene.mood}.`
