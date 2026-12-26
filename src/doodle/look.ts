// Everything the user can change about how the diary looks. Pure data, so tests can read it without a browser.

export const CHARACTERS = {
  cat: 'Cat', bighead: 'Big-headed kid', curl: 'Curly hair', bird: 'Round bird', bunny: 'Bunny', noodle: 'Short hair', frog: 'Frog', bear: 'Bear', ghost: 'Little ghost',
  shadow: 'Shadow person', line: 'Thin line', tofu: 'Tofu', coat: 'Bun and coat', sprout: 'Sprout', hat: 'Tall hat', onion: 'Onion', all: 'A new one each day',
} as const

export const CALENDARS = {
  washing: 'Clothesline', month: 'Full month', five: 'Five across', cards: 'Big cards', comic: 'Comic page', house: 'Apartment', stamps: 'Stamps', train: 'Weekly train',
  climb: 'Mountain', booth: 'Photo strips', jars: 'Jars', crowd: 'Everyone together', phone: 'Latest day big', tearoff: 'Tear-off pad', loose: 'Loose sketches', planet: 'Small planet',
} as const

export type Character = keyof typeof CHARACTERS
export type Calendar = keyof typeof CALENDARS

export const FONTS = {
  kalam: ["Kalam, cursive", 1], hand: ["'Patrick Hand', cursive", 1.06], gaegu: ['Gaegu, cursive', 1.08], caveat: ['Caveat, cursive', 1.18],
  plain: ['Figtree, system-ui, sans-serif', 1], shantell: ["'Shantell Sans', sans-serif", 0.97],
} as const

export type Font = keyof typeof FONTS
export const FONT_NAMES: Record<Font | 'auto', string> = {
  auto: 'Goes with the colors', kalam: 'Neat pen', hand: 'Printed by hand', gaegu: 'Childhood notebook', caveat: 'Quick note', shantell: 'Marker', plain: 'Plain letters',
}

export type Palette = {
  name: string; paper: string; ink: string; accent: string; alt: string; skin: string; wash: string
  font: Font
  /** The day's picture sits on a block of color. */
  block?: boolean
  tints?: string[]
}

const PASTEL = ['#ffe3a3', '#ffd0cb', '#cfe8cf', '#cfe0f5', '#e6d6f2']

export const PALETTES = {
  sky: { name: 'Morning sky', paper: '#eef4f7', ink: '#26343d', accent: '#ff9f8c', alt: '#8cbcd6', skin: '#ffffff', wash: '#dbe9f0', font: 'kalam' },
  honey: { name: 'Honey', paper: '#fffdf6', ink: '#2b2a33', accent: '#ffc94d', alt: '#8fc7a4', skin: '#ffffff', wash: '#fff0c9', font: 'shantell' },
  brick: { name: 'Warm brick', paper: '#fdf6ec', ink: '#33272a', accent: '#f2866f', alt: '#f7c873', skin: '#ffffff', wash: '#f6dcc7', font: 'hand', block: true },
  comic: { name: 'Black and yellow', paper: '#ffffff', ink: '#151515', accent: '#ffe14a', alt: '#bcbcbc', skin: '#ffffff', wash: '#fff6c2', font: 'shantell' },
  post: { name: 'Post office', paper: '#ffffff', ink: '#2d2a3a', accent: '#f7a63c', alt: '#ffd66b', skin: '#ffffff', wash: '#cfe0f5', font: 'plain', block: true },
  rose: { name: 'Rose and mint', paper: '#fbfaf5', ink: '#30303a', accent: '#e98fa6', alt: '#a9cbb7', skin: '#ffffff', wash: '#f8dfe5', font: 'gaegu' },
  leaf: { name: 'Leaf', paper: '#f7f8f3', ink: '#22312b', accent: '#5aa77b', alt: '#f0bb4d', skin: '#ffffff', wash: '#dcebdf', font: 'hand' },
  pond: { name: 'Pond', paper: '#fff8ee', ink: '#25352a', accent: '#9bcf7a', alt: '#ffd166', skin: '#ffffff', wash: '#ffd9d2', font: 'shantell', block: true, tints: ['#ffd9d2', '#ffeab8', '#d5e6f7', '#eadcf4'] },
  lilac: { name: 'Lilac', paper: '#f6f2fa', ink: '#332c45', accent: '#b79be0', alt: '#f4c66a', skin: '#ffffff', wash: '#e6dcf3', font: 'caveat', tints: ['#f4c66a', '#b79be0', '#8fc7b8', '#f19a9a'] },
  candy: { name: 'Soft candy', paper: '#ffffff', ink: '#3b2c25', accent: '#d99a6c', alt: '#f3cf7a', skin: '#fffaf2', wash: '#ffe3a3', font: 'plain', block: true },
  shadow: { name: 'Black and coral', paper: '#fafaf8', ink: '#161616', accent: '#ff5a3c', alt: '#ffb8a8', skin: '#ffffff', wash: '#ececea', font: 'plain' },
  quiet: { name: 'Quiet white', paper: '#ffffff', ink: '#3a3a3a', accent: '#eadfce', alt: '#d6e0dc', skin: '#ffffff', wash: '#f5f5f3', font: 'plain' },
  kitchen: { name: 'Kitchen red', paper: '#f3efe6', ink: '#2b2622', accent: '#d9534a', alt: '#f0b95a', skin: '#fffdf8', wash: '#e9dfcc', font: 'kalam' },
  pencil: { name: 'Pencil', paper: '#fbf9f4', ink: '#444444', accent: '#e8c9b5', alt: '#c6d3c4', skin: '#fffefb', wash: '#f0ebe0', font: 'caveat' },
  blue: { name: 'Deep blue', paper: '#1f3a8a', ink: '#ffffff', accent: '#3f66d6', alt: '#6f8fe8', skin: '#1f3a8a', wash: '#2a4aa3', font: 'shantell', tints: ['#2a4aa3', '#3355b5', '#27449a'] },
  space: { name: 'Pale space', paper: '#f3f7fb', ink: '#23324a', accent: '#a5d6a7', alt: '#ffd27a', skin: '#ffffff', wash: '#dfeaf5', font: 'gaegu' },
} satisfies Record<string, Palette>

export type Colors = keyof typeof PALETTES
/** Kept with each account, so two people on one phone each have their own. */
export type Look = { calendar: Calendar; character: Character; colors: Colors; font: Font | 'auto'; /** Null follows the phone. */ theme: 'light' | 'dark' | null }

/** The ready-made designs. The first one is what a new diary starts with. */
export const DESIGNS: (Pick<Look, 'calendar' | 'character' | 'colors'> & { name: string })[] = [
  { name: 'Clothesline', calendar: 'washing', character: 'cat', colors: 'sky' },
  { name: 'The Whole Gang', calendar: 'crowd', character: 'all', colors: 'honey' },
  { name: 'Apartment', calendar: 'house', character: 'bighead', colors: 'brick' },
  { name: 'Comic Page', calendar: 'comic', character: 'curl', colors: 'comic' },
  { name: 'Bird Post', calendar: 'stamps', character: 'bird', colors: 'post' },
  { name: 'Bunny Train', calendar: 'train', character: 'bunny', colors: 'rose' },
  { name: 'The Climb', calendar: 'climb', character: 'noodle', colors: 'leaf' },
  { name: 'Photo Booth', calendar: 'booth', character: 'frog', colors: 'pond' },
  { name: 'Kept in Jars', calendar: 'jars', character: 'ghost', colors: 'lilac' },
  { name: 'Bear Cards', calendar: 'cards', character: 'bear', colors: 'candy' },
  { name: 'Shadow Person', calendar: 'five', character: 'shadow', colors: 'shadow' },
  { name: 'Quiet Line', calendar: 'phone', character: 'line', colors: 'quiet' },
  { name: 'Tear-off Pad', calendar: 'tearoff', character: 'onion', colors: 'kitchen' },
  { name: 'Pencil Sketches', calendar: 'loose', character: 'coat', colors: 'pencil' },
  { name: 'Tofu on Blue', calendar: 'month', character: 'tofu', colors: 'blue' },
  { name: 'Small Planet', calendar: 'planet', character: 'sprout', colors: 'space' },
]

export const FIRST_LOOK: Look = { calendar: 'washing', character: 'cat', colors: 'sky', font: 'auto', theme: null }

export function cleanLook(value: unknown): Look {
  const v = (value ?? {}) as Partial<Record<keyof Look, unknown>>
  const known = <T extends object>(list: T, key: unknown, other: keyof T) => (typeof key === 'string' && Object.hasOwn(list, key) ? (key as keyof T) : other)
  return { calendar: known(CALENDARS, v.calendar, 'washing'), character: known(CHARACTERS, v.character, 'cat'), colors: known(PALETTES, v.colors, 'sky'),
    font: known(FONT_NAMES, v.font, 'auto'), theme: v.theme === 'light' || v.theme === 'dark' ? v.theme : null }
}

export const designOf = (look: Look) => DESIGNS.find((d) => d.calendar === look.calendar && d.character === look.character && d.colors === look.colors)

const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
export const mix = (a: string, b: string, share: number) => {
  const [x, y] = [parts(a), parts(b)]
  return '#' + x.map((v, i) => Math.round(v * (1 - share) + y[i] * share).toString(16).padStart(2, '0')).join('')
}
const light = (hex: string) => {
  const [r, g, b] = parts(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a: string, b: string) => {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** The colors for one palette. At night, dark paper with light lines, like chalk. */
export function shades(key: Colors, night: boolean, letters: Look['font'] = 'auto') {
  const p: Palette = PALETTES[key]
  const tints = p.tints ?? PASTEL
  const isDark = light(p.paper) < 0.2
  const paper = night && !isDark ? mix(p.ink, '#0b0e10', 0.55) : night ? mix(p.paper, '#0b0e10', 0.5) : p.paper
  const flip = night && !isDark
  // A palette on dark paper already gets one step darker at night.
  const dim = (hex: string) => (night && isDark ? mix(hex, '#0b0e10', 0.5) : hex)
  const darkPage = night || isDark
  const danger = darkPage ? '#ffb3aa' : '#a3261f'
  const ink = flip ? mix(p.paper, '#e8e8e4', 0.4) : p.ink
  const [font, size] = FONTS[letters === 'auto' ? p.font : letters]
  return {
    paper, ink, size, block: Boolean(p.block),
    vars: {
      '--paper': paper, '--ink': ink, '--font': font,
      '--skin': flip ? mix(paper, ink, 0.07) : dim(p.skin),
      '--accent': flip ? mix(p.accent, paper, 0.18) : dim(p.accent),
      '--alt': flip ? mix(p.alt, paper, 0.25) : dim(p.alt),
      '--wash': flip ? mix(paper, p.accent, 0.2) : dim(p.wash),
      '--card': isDark ? dim(p.wash) : flip ? mix(paper, ink, 0.07) : p.skin === paper ? mix(paper, ink, 0.045) : p.skin,
      '--soft': mix(ink, paper, 0.2), '--line': mix(ink, paper, 0.82),
      '--danger': danger, '--on-danger': darkPage ? '#3a0d09' : '#ffffff', '--danger-wash': mix(paper, danger, 0.14),
      '--save': darkPage ? '#93d8b3' : '#1f6b4a', '--on-save': darkPage ? '#0c2418' : '#ffffff',
      '--calm': mix(paper, ink, 0.12),
      ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`--t${i}`, flip ? mix(tints[i % tints.length], paper, 0.72) : dim(tints[i % tints.length])])),
    } as Record<string, string>,
  }
}
