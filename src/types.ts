import type { Look } from './doodle/look.js'
import type { Feel } from './scene/feel.js'
import type { Scene } from './scene/parts.js'

export type Word = { w: string; s: number; e: number }

/** Why an entry is still waiting. Shown to the user in plain words by ui/status.ts. */
export type Problem = 'no-key' | 'bad-key' | 'limit' | 'offline' | 'failed' | 'silent' | 'too-long'

export type Entry = {
  id: string
  day: string
  createdAt: string
  updatedAt: string
  kind: 'voice' | 'typed'
  title: string
  titleByYou: boolean
  text: string
  textByYou: boolean
  words: Word[]
  seconds: number
  levels: number[]
  favorite: boolean
  /** The step still to do: write down the speech, then name it and pick the picture. */
  todo: 'text' | 'describe' | null
  problem: Problem | null
  /** The recording came out shorter than the timer. */
  cutShort: boolean
  /** What the user picked while writing. Missing on entries without it. */
  feel?: Feel
}

export type Audio = { id: string; type: string; data: ArrayBuffer }

/** `updatedAt` is missing on days from before the database existed. */
export type Day = { day: string; scene: Scene; chosen: boolean; updatedAt?: string; summary?: Summary }

/** The AI's few words about a day with several logs. `of` says which words it was made from. It stays on this phone. */
export type Summary = { text: string; of: string; /** The day in at most three words. Days from before have none. */ words?: string }

export type KeyName = 'groqKey' | 'googleKey' | 'nvidiaKey'
/** A key that one account lets every account use. The key itself stays on the server. */
export type SharedKey = { service: KeyName; mine: boolean; ending: string | null }

export type Settings = {
  groqKey: string
  googleKey: string
  nvidiaKey: string
  language: 'auto' | 'tl' | 'en'
  lastBackupAt: string | null
  look: Look
}
