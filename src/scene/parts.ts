import { cleanOwn, type Own } from './own.js'

// The small set of words every picture is made from. doodle/acts.ts turns them into a drawing.
export const SKIES = ['morning', 'day', 'sunset', 'night'] as const
/** "clear" means nothing was said about the weather, so nothing is drawn for it. */
export const WEATHERS = ['clear', 'sunny', 'cloudy', 'rain', 'windy'] as const
export const PLACES = ['home', 'bedroom', 'kitchen', 'office', 'school', 'city', 'road', 'sea', 'hills', 'market', 'cafe', 'clinic'] as const
export const THINGS = [
  'person', 'friends', 'cat', 'dog', 'bird', 'cup', 'meal', 'cake', 'book', 'laptop', 'phone', 'plant', 'flowers',
  'car', 'bike', 'boat', 'plane', 'gift', 'ball', 'guitar', 'camera', 'umbrella', 'bag', 'letter', 'money', 'medicine', 'dumbbell', 'candle',
  'scissors', 'laundry', 'broom', 'bath', 'dishes', 'clothes', 'tools', 'boxes', 'meeting', 'exam', 'diploma', 'grill', 'icecream', 'drinks',
  'baby', 'wedding', 'bus', 'train', 'motorbike', 'swim', 'fishing', 'campfire', 'kite', 'stars', 'game', 'movie', 'cards', 'karaoke', 'dance',
  'paint', 'basketball', 'run', 'yoga', 'fair', 'christmas', 'fireworks', 'memorial', 'heartbreak', 'argument', 'tooth',
] as const
export const MOODS = ['happy', 'calm', 'tired', 'sad', 'excited', 'loved', 'worried', 'proud'] as const

export type Scene = {
  sky: (typeof SKIES)[number]
  weather: (typeof WEATHERS)[number]
  place: (typeof PLACES)[number]
  things: (typeof THINGS)[number][]
  mood: (typeof MOODS)[number]
  /** Something the AI drew itself, because nothing on the lists fits. It is shown instead of the things and the place. */
  own?: Own
}

export const MAX_THINGS = 3

const oneOf = <T extends string>(list: readonly T[], value: unknown, fallback: T) =>
  list.includes(value as T) ? (value as T) : fallback

/** Turns anything (an AI answer, a backup file) into a scene that can be drawn. */
export function cleanScene(value: unknown, fallback: Scene): Scene {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const things = Array.isArray(v.things) ? v.things.filter((t): t is Scene['things'][number] => THINGS.includes(t)) : fallback.things
  const own = cleanOwn(v.own)
  return {
    sky: oneOf(SKIES, v.sky, fallback.sky),
    weather: oneOf(WEATHERS, v.weather, fallback.weather),
    place: oneOf(PLACES, v.place, fallback.place),
    things: [...new Set(things)].slice(0, MAX_THINGS),
    mood: oneOf(MOODS, v.mood, fallback.mood),
    ...(own && { own }),
  }
}
