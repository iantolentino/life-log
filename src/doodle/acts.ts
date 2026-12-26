import type { Scene } from '../scene/parts.js'

// What the character is doing, on a 100 by 100 square with the ground at 89.
// h head, n neck, p hips, a arms (elbow, hand), l legs (knee, foot).
// Things around the character: l line, c color, b second color, w white, k ink. "back" is behind, "front" is in front.
type Limb = [number, number, number, number]
export type Pose = { h: [number, number]; n?: [number, number]; p?: [number, number]; a?: Limb[]; l?: Limb[]; move?: string; scale?: number }
type Act = { name: string; who: Pose[]; back?: string[]; front?: string[]; place: Scene['place']; thing?: Scene['things'][number]; weather?: Scene['weather'] }

const C = (x: number, y: number, r: number) => `M${x - r} ${y} A${r} ${r} 0 1 0 ${x + r} ${y} A${r} ${r} 0 1 0 ${x - r} ${y}`
const legs = (x: number): Limb[] => [[x - 5, 75, x - 7, 89], [x + 5, 75, x + 7, 89]]
/** Someone standing at x. */
const stand = (x: number, a: Limb[], l = legs(x)): Pose => ({ h: [x, 31], n: [x, 42], p: [x, 64], a, l })

/** Where each picture has room for the weather. Most have it at the top right. */
const ROOM: Partial<Record<string, [x: number, y: number, scale?: number]>> = {
  home: [90, 9, 0.7], friends: [92, 9, 0.6], city: [12, 14], book: [12, 14], travel: [11, 13], boat: [13, 14], music: [12, 13], bird: [11, 13], sick: [12, 14], sea: [84, 17], hills: [88, 14], gym: [91, 47],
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
} satisfies Record<string, Act>

export type ActName = keyof typeof ACTS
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

/** The scene to save when the user picks an activity, so it is drawn the same way later. */
export function sceneFor(name: ActName, mood: Scene['mood'], old: Scene): Scene {
  const a = act(name)
  return { sky: old.sky, weather: a.weather ?? (old.weather === 'rain' ? 'cloudy' : old.weather), place: a.place, things: a.thing ? [a.thing] : [], mood }
}
const SAID: Partial<Record<Scene['weather'], string>> = { sunny: ' Sunny.', cloudy: ' Cloudy.', windy: ' Windy.', rain: ' Raining.' }
export const doodleWords = (scene: Scene) => `Doodle: ${act(actOf(scene)).name.toLowerCase()}.${(weatherOf(scene).shapes.length && SAID[scene.weather]) || ''} Mood: ${scene.mood}.`
