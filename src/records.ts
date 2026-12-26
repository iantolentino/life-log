import { isDayKey } from './dates.js'
import { cleanFeel, type Feel } from './scene/feel.js'
import { cleanScene, type Scene } from './scene/parts.js'
import type { Day, Entry } from './types.js'

// The part of the diary that is copied to the database: words only. The phone and the server share these checks.
// Recordings, their word timings, AI keys and designs are not here on purpose.

export type EntryRecord = Pick<Entry, 'id' | 'day' | 'createdAt' | 'updatedAt' | 'kind' | 'title' | 'titleByYou' | 'text' | 'textByYou' | 'seconds' | 'favorite' | 'cutShort'> & { feel: Feel | null; deleted: boolean }
export type DayRecord = { day: string; scene: Scene; chosen: boolean; updatedAt: string }
export type Batch = { entries: EntryRecord[]; days: DayRecord[] }

export const MAX_ITEMS = 100
export const MAX_BODY = 3_000_000
const MAX_TEXT = 200_000

const PLAIN: Scene = { sky: 'day', weather: 'clear', place: 'home', things: [], mood: 'calm' }
const isTime = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v) && !Number.isNaN(Date.parse(v))
// The database refuses zero bytes and half emoji, so one bad letter could block everything after it.
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max).replaceAll('\0', '').toWellFormed() : '')

export function readEntryRecord(raw: unknown): EntryRecord | null {
  const v = (raw ?? {}) as Record<string, unknown>
  if (typeof v.id !== 'string' || !/^[\w-]{8,64}$/.test(v.id) || !isDayKey(v.day) || !isTime(v.createdAt) || !isTime(v.updatedAt)) return null
  const deleted = v.deleted === true
  return {
    id: v.id, day: v.day, createdAt: v.createdAt, updatedAt: v.updatedAt, kind: v.kind === 'typed' ? 'typed' : 'voice',
    title: deleted ? '' : text(v.title, 200), titleByYou: v.titleByYou === true, text: deleted ? '' : text(v.text, MAX_TEXT), textByYou: v.textByYou === true,
    seconds: typeof v.seconds === 'number' && v.seconds >= 0 && v.seconds <= 86_400 ? v.seconds : 0,
    favorite: v.favorite === true, cutShort: v.cutShort === true, feel: (!deleted && cleanFeel(v.feel)) || null, deleted,
  }
}

export function readDayRecord(raw: unknown): DayRecord | null {
  const v = (raw ?? {}) as Partial<Day>
  return isDayKey(v.day) && isTime(v.updatedAt) ? { day: v.day, scene: cleanScene(v.scene, PLAIN), chosen: v.chosen === true, updatedAt: v.updatedAt } : null
}
