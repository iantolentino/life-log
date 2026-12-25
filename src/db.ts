import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { FIRST_LOOK } from './doodle/look.js'
import type { Audio, Day, Entry, Settings } from './types.js'

interface Schema extends DBSchema {
  entries: { key: string; value: Entry; indexes: { day: string; createdAt: string } }
  audio: { key: string; value: Audio }
  days: { key: string; value: Day }
  settings: { key: string; value: Settings }
  /** Pieces of a recording in progress, so a crash or a closed app loses at most two seconds. */
  drafts: { key: number; value: DraftPiece }
}

export type DraftPiece = { startedAt: string; type: string; seconds: number; data: ArrayBuffer }

export const DEFAULTS: Settings = { groqKey: '', googleKey: '', nvidiaKey: '', language: 'auto', lastBackupAt: null, look: FIRST_LOOK }

let opening: Promise<IDBPDatabase<Schema>> | undefined

function db() {
  opening ??= openDB<Schema>('kwento', 1, {
    upgrade(d) {
      const entries = d.createObjectStore('entries', { keyPath: 'id' })
      entries.createIndex('day', 'day')
      entries.createIndex('createdAt', 'createdAt')
      d.createObjectStore('audio', { keyPath: 'id' })
      d.createObjectStore('days', { keyPath: 'day' })
      d.createObjectStore('settings')
      d.createObjectStore('drafts', { autoIncrement: true })
    },
  }).catch((error) => {
    opening = undefined
    throw error
  })
  return opening
}

const listeners = new Set<() => void>()
export const onChange = (fn: () => void) => void listeners.add(fn)
const changed = () => listeners.forEach((fn) => fn())
export const announce = changed

export async function addEntry(entry: Entry, audio: Audio | null, scene: Day) {
  const tx = (await db()).transaction(['entries', 'audio', 'days', 'drafts'], 'readwrite')
  void tx.objectStore('entries').put(entry)
  if (audio) {
    void tx.objectStore('audio').put(audio)
    // The safety copy goes only in the same step that stores the finished recording.
    void tx.objectStore('drafts').clear()
  }
  const days = tx.objectStore('days')
  if (!(await days.get(entry.day))) void days.put(scene)
  await tx.done
  changed()
}

/** Reads and writes in one step, so a slow AI answer can't overwrite an edit made meanwhile. */
export async function patchEntry(id: string, change: (entry: Entry) => Partial<Entry>) {
  const tx = (await db()).transaction('entries', 'readwrite')
  const entry = await tx.store.get(id)
  if (entry) await tx.store.put({ ...entry, ...change(entry), updatedAt: new Date().toISOString() })
  await tx.done
  changed()
}

export async function deleteEntry(id: string) {
  const tx = (await db()).transaction(['entries', 'audio', 'days'], 'readwrite')
  const entries = tx.objectStore('entries')
  const entry = await entries.get(id)
  if (entry) {
    await entries.delete(id)
    await tx.objectStore('audio').delete(id)
    if (!(await entries.index('day').count(entry.day))) await tx.objectStore('days').delete(entry.day)
  }
  await tx.done
  changed()
}

export async function moveEntry(id: string, day: string, scene: Day) {
  const tx = (await db()).transaction(['entries', 'days'], 'readwrite')
  const entries = tx.objectStore('entries')
  const days = tx.objectStore('days')
  const entry = await entries.get(id)
  if (entry && entry.day !== day) {
    await entries.put({ ...entry, day, todo: entry.todo ?? 'describe', problem: null, updatedAt: new Date().toISOString() })
    if (!(await days.get(day))) await days.put(scene)
    if (!(await entries.index('day').count(entry.day))) await days.delete(entry.day)
  }
  await tx.done
  changed()
}

export async function saveScene(day: Day) {
  const tx = (await db()).transaction(['entries', 'days'], 'readwrite')
  const old = await tx.objectStore('days').get(day.day)
  const hasEntries = await tx.objectStore('entries').index('day').count(day.day)
  // A picture the user picked stays until the user changes it.
  if (hasEntries && (day.chosen || !old?.chosen)) await tx.objectStore('days').put(day)
  await tx.done
  changed()
}

export async function letAppChooseScene(day: string) {
  const tx = (await db()).transaction('days', 'readwrite')
  const old = await tx.store.get(day)
  if (old) await tx.store.put({ ...old, chosen: false })
  await tx.done
}

export const getEntry = async (id: string) => (await db()).get('entries', id)
export const getAudio = async (id: string) => (await db()).get('audio', id)
export const getDay = async (day: string) => (await db()).get('days', day)
export const countEntries = async () => (await db()).count('entries')
export const allDays = async () => (await db()).getAll('days')

export async function entriesOn(day: string) {
  const list = await (await db()).getAllFromIndex('entries', 'day', day)
  return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export const daysBetween = async (from: string, to: string) =>
  (await db()).getAll('days', IDBKeyRange.bound(from, to))

export const entriesBetween = async (from: string, to: string) =>
  (await db()).getAllFromIndex('entries', 'day', IDBKeyRange.bound(from, to))

export const allEntries = async () => (await db()).getAllFromIndex('entries', 'createdAt')

/** Newest first, stopping as soon as `limit` matches are found. */
export async function findEntries(match: (entry: Entry) => boolean, limit: number) {
  const found: Entry[] = []
  let cursor = await (await db()).transaction('entries').store.index('createdAt').openCursor(null, 'prev')
  while (cursor && found.length < limit) {
    if (match(cursor.value)) found.push(cursor.value)
    cursor = await cursor.continue()
  }
  return found
}

export const getSettings = async (): Promise<Settings> => ({ ...DEFAULTS, ...(await (await db()).get('settings', 'main')) })

export async function saveSettings(change: Partial<Settings>) {
  const tx = (await db()).transaction('settings', 'readwrite')
  await tx.store.put({ ...DEFAULTS, ...(await tx.store.get('main')), ...change }, 'main')
  await tx.done
}

export const addDraft = async (piece: DraftPiece) => void (await (await db()).add('drafts', piece))
export const getDrafts = async () => (await db()).getAll('drafts')
export const clearDrafts = async () => (await db()).clear('drafts')

/** Adds what is missing and keeps whichever copy of an entry was changed last. Returns how many came in. */
export async function restore(entries: Entry[], days: Day[], audioFor: (id: string) => Promise<Audio | null>) {
  let count = 0
  const d = await db()
  for (const entry of entries) {
    const mine = await d.get('entries', entry.id)
    if (mine && mine.updatedAt >= entry.updatedAt) continue
    const audio = await audioFor(entry.id)
    const scene = days.find((x) => x.day === entry.day)
    const tx = d.transaction(['entries', 'audio', 'days'], 'readwrite')
    void tx.objectStore('entries').put(entry)
    if (audio) void tx.objectStore('audio').put(audio)
    if (scene && !(await tx.objectStore('days').get(entry.day))) void tx.objectStore('days').put(scene)
    if (mine && mine.day !== entry.day && !(await tx.objectStore('entries').index('day').count(mine.day))) {
      void tx.objectStore('days').delete(mine.day)
    }
    await tx.done
    count++
  }
  changed()
  return count
}

export async function deleteEverything() {
  const tx = (await db()).transaction(['entries', 'audio', 'days', 'settings', 'drafts'], 'readwrite')
  await Promise.all((['entries', 'audio', 'days', 'settings', 'drafts'] as const).map((n) => tx.objectStore(n).clear()))
  await tx.done
  changed()
}
