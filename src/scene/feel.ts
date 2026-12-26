import { MOODS, WEATHERS, type Scene } from './parts.js'

type Mood = Scene['mood']
type Weather = Scene['weather']

/** Feelings the user can tick, each with the face that is drawn when no mood was picked. */
export const EMOTIONS = {
  grateful: 'happy', hopeful: 'happy', peaceful: 'calm', relieved: 'calm', surprised: 'excited', curious: 'excited',
  bored: 'tired', lonely: 'sad', hurt: 'sad', angry: 'worried', confused: 'worried', nervous: 'worried',
} as const satisfies Record<string, Mood>
export type Emotion = keyof typeof EMOTIONS
export const EMOTION_NAMES = Object.keys(EMOTIONS) as Emotion[]

/** What the user picked while writing. Nothing here is required. */
export type Feel = { weather: Weather | null; mood: Mood | null; emotions: Emotion[] }

/** Turns anything (a backup, the database) into safe values. Returns undefined when nothing was picked. */
export function cleanFeel(value: unknown): Feel | undefined {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const feel: Feel = {
    weather: v.weather !== 'clear' && WEATHERS.includes(v.weather as Weather) ? (v.weather as Weather) : null,
    mood: MOODS.includes(v.mood as Mood) ? (v.mood as Mood) : null,
    emotions: EMOTION_NAMES.filter((e) => Array.isArray(v.emotions) && v.emotions.includes(e)),
  }
  return feel.weather || feel.mood || feel.emotions.length ? feel : undefined
}

/** What the user picked always wins over what the words or the AI suggest. The latest entry of the day wins. */
export function withFeel(scene: Scene, feels: (Feel | undefined)[]): Scene {
  const latest = [...feels].reverse()
  const weather = latest.find((f) => f?.weather)?.weather
  const said = latest.find((f) => f?.mood || f?.emotions.length)
  const mood = said?.mood ?? (said && EMOTIONS[said.emotions[0]])
  return { ...scene, weather: weather ?? scene.weather, mood: mood ?? scene.mood }
}

export const nice = (word: string) => (word === 'rain' ? 'Rainy' : word[0].toUpperCase() + word.slice(1))
export const feelWords = (feel: Feel | undefined) => (feel ? [feel.weather, feel.mood, ...feel.emotions].filter((x) => x !== null).map(nice) : [])
