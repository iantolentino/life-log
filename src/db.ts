import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction } from 'idb'
import { storageName } from './accounts.js'
import { FIRST_LOOK } from './doodle/look.js'
import type { DayRecord, EntryRecord } from './records.js'
import type { Audio, Day, Entry, Settings, SharedKey, Summary } from './types.js'

interface Schema extends DBSchema {
  entries: { key: string; value: Entry; indexes: { day: string; createdAt: string } }
  audio: { key: string; value: Audio }
  days: { key: string; value: Day }
  settings: { key: string; value: Settings }
  /** Pieces of a recording in progress, so a crash or a closed app loses at most two seconds. */
  drafts: { key: number; value: DraftPiece }
  /** What still has to be copied to the database: "e:" and an entry id, or "d:" and a day. */
  changes: { key: string; value: Change }
  sync: { key: string; value: SyncState }
}

/** `n` is new for every change, so a change made while copying is not lost. `gone` is set when the entry was deleted. */
export type Change = { key: string; n: string; gone?: { day: string; at: string } }
export type SyncState = { account: string; since: number; copiedAt: string | null; problem: 'signed-out' | 'failed' | null; /** Everything on the phone still has to be put on the list of changes. */ fresh?: boolean; shared?: SharedKey[] }

export type DraftPiece = { startedAt: string; type: string; seconds: number; data: ArrayBuffer }

export const DEFAULTS: Settings = { groqKey: '', googleKey: '', nvidiaKey: '', language: 'auto', lastBackupAt: null, look: FIRST_LOOK }

let opening: Promise<IDBPDatabase<Schema>> | undefined

const open = (name: string) =>
  openDB<Schema>(name, 2, {
    upgrade(d, from) {
      if (from < 2) {
        d.createObjectStore('changes', { keyPath: 'key' })
        d.createObjectStore('sync')
      }
      if (from >= 1) return
      const entries = d.createObjectStore('entries', { keyPath: 'id' })
      entries.createIndex('day', 'day')
      entries.createIndex('createdAt', 'createdAt')
      d.createObjectStore('audio', { keyPath: 'id' })
      d.createObjectStore('days', { keyPath: 'day' })
      d.createObjectStore('settings')
      d.createObjectStore('drafts', { autoIncrement: true })
    },
    // Lets a newer version of the app in another window update the storage.
    blocking() {
      void opening?.then((d) => d.close())
      opening = undefined
    },
  })

function db() {
  opening ??= open(storageName()).catch((error) => {
    opening = undefined
    throw error
  })
  return opening
}

const listeners = new Set<() => void>()
export const onChange = (fn: () => void) => void listeners.add(fn)
const changed = () => listeners.forEach((fn) => fn())
export const announce = changed

type Writing = IDBPTransaction<Schema, ('entries' | 'audio' | 'days' | 'settings' | 'drafts' | 'changes' | 'sync')[], 'readwrite'>
/** Notes a change in the same step that makes it, so neither can exist without the other. */
const note = (tx: unknown, key: string, gone?: Change['gone']) =>
  void (tx as Writing).objectStore('changes').put({ key, n: crypto.randomUUID(), ...(gone && { gone }) })
/** Always later than the last change, even if the phone's clock was set back. */
const later = (before?: string) => new Date(Math.max(Date.now(), before ? Date.parse(before) + 1 : 0)).toISOString()
const stamped = (day: Day, old?: Day): Day => ({ ...day, updatedAt: later(old?.updatedAt) })
const COPIED = ['title', 'titleByYou', 'text', 'textByYou', 'favorite', 'cutShort', 'feel', 'day'] as const

export async function addEntry(entry: Entry, audio: Audio | null, scene: Day) {
  const tx = (await db()).transaction(['entries', 'audio', 'days', 'drafts', 'changes'], 'readwrite')
  void tx.objectStore('entries').put(entry)
  note(tx, `e:${entry.id}`)
  if (audio) {
    void tx.objectStore('audio').put(audio)
    // The safety copy goes only in the same step that stores the finished recording.
    void tx.objectStore('drafts').clear()
  }
  const days = tx.objectStore('days')
  if (!(await days.get(entry.day))) {
    void days.put(stamped(scene))
    note(tx, `d:${entry.day}`)
  }
  await tx.done
  changed()
}

/** Reads and writes in one step, so a slow AI answer can't overwrite an edit made meanwhile. */
export async function patchEntry(id: string, change: (entry: Entry) => Partial<Entry>) {
  const tx = (await db()).transaction(['entries', 'changes'], 'readwrite')
  const entry = await tx.objectStore('entries').get(id)
  if (entry) {
    const next = { ...entry, ...change(entry) }
    // Waiting for a key or the internet is this phone's business. It must not beat a real edit made elsewhere.
    const edited = COPIED.some((k) => JSON.stringify(next[k]) !== JSON.stringify(entry[k]))
    if (edited) note(tx, `e:${id}`)
    await tx.objectStore('entries').put(edited ? { ...next, updatedAt: later(entry.updatedAt) } : next)
  }
  await tx.done
  changed()
}

export async function deleteEntry(id: string) {
  const tx = (await db()).transaction(['entries', 'audio', 'days', 'changes'], 'readwrite')
  const entries = tx.objectStore('entries')
  const entry = await entries.get(id)
  if (entry) {
    await entries.delete(id)
    note(tx, `e:${id}`, { day: entry.day, at: later(entry.updatedAt) })
    await tx.objectStore('audio').delete(id)
    if (!(await entries.index('day').count(entry.day))) await tx.objectStore('days').delete(entry.day)
  }
  await tx.done
  changed()
}

export async function moveEntry(id: string, day: string, scene: Day) {
  const tx = (await db()).transaction(['entries', 'days', 'changes'], 'readwrite')
  const entries = tx.objectStore('entries')
  const days = tx.objectStore('days')
  const entry = await entries.get(id)
  if (entry && entry.day !== day) {
    await entries.put({ ...entry, day, todo: entry.todo ?? 'describe', problem: null, updatedAt: later(entry.updatedAt) })
    note(tx, `e:${id}`)
    if (!(await days.get(day))) {
      await days.put(stamped(scene))
      note(tx, `d:${day}`)
    }
    if (!(await entries.index('day').count(entry.day))) await days.delete(entry.day)
  }
  await tx.done
  changed()
}

export async function saveScene(day: Day) {
  const tx = (await db()).transaction(['entries', 'days', 'changes'], 'readwrite')
  const old = await tx.objectStore('days').get(day.day)
  const hasEntries = await tx.objectStore('entries').index('day').count(day.day)
  // A picture the user picked stays until the user changes it.
  if (hasEntries && (day.chosen || !old?.chosen)) {
    await tx.objectStore('days').put(stamped({ ...(old?.summary && { summary: old.summary }), ...day }, old))
    note(tx, `d:${day.day}`)
  }
  await tx.done
  changed()
}

/** Only on this phone, so nothing has to be copied. */
export async function saveSummary(day: string, summary: Summary) {
  const tx = (await db()).transaction('days', 'readwrite')
  const old = await tx.store.get(day)
  if (old) await tx.store.put({ ...old, summary })
  await tx.done
  changed()
}

export async function letAppChooseScene(day: string) {
  const tx = (await db()).transaction(['days', 'changes'], 'readwrite')
  const old = await tx.objectStore('days').get(day)
  if (old) {
    await tx.objectStore('days').put(stamped({ ...old, scene: { ...old.scene, own: undefined }, chosen: false }, old))
    note(tx, `d:${day}`)
  }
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

/** Starts a new account's diary with some settings. */
export async function giveSettings(name: string, change: Partial<Settings>) {
  const other = await open(name)
  await other.put('settings', { ...DEFAULTS, ...change }, 'main')
  other.close()
}

/** Signs in a diary that is not the open one. */
export async function giveSync(name: string, state: SyncState) {
  const other = await open(name)
  await other.put('sync', state, 'main')
  other.close()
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
    const tx = d.transaction(['entries', 'audio', 'days', 'changes'], 'readwrite')
    void tx.objectStore('entries').put(entry)
    note(tx, `e:${entry.id}`)
    if (audio) void tx.objectStore('audio').put(audio)
    if (scene && !(await tx.objectStore('days').get(entry.day))) {
      void tx.objectStore('days').put(stamped(scene))
      note(tx, `d:${entry.day}`)
    }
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
  const tx = (await db()).transaction(['entries', 'audio', 'days', 'settings', 'drafts', 'changes', 'sync'], 'readwrite')
  await Promise.all((['entries', 'audio', 'days', 'settings', 'drafts', 'changes', 'sync'] as const).map((n) => tx.objectStore(n).clear()))
  await tx.done
  changed()
}

// ---- Copying to the database. sync.ts decides when, this part keeps the phone's side right.

export const getSync = async () => (await db()).get('sync', 'main')
export const setSync = async (state: SyncState | null) => void (state ? await (await db()).put('sync', state, 'main') : await (await db()).delete('sync', 'main'))
export const countChanges = async () => (await db()).count('changes')

/** After signing in, everything already on the phone has to be copied once. Notes about deleted entries stay. */
export async function noteEverything() {
  const tx = (await db()).transaction(['entries', 'days', 'changes'], 'readwrite')
  for (const id of await tx.objectStore('entries').getAllKeys()) note(tx, `e:${id}`)
  for (const day of await tx.objectStore('days').getAll()) {
    if (!day.updatedAt) void tx.objectStore('days').put(stamped(day))
    note(tx, `d:${day.day}`)
  }
  await tx.done
}

/** The next changes, with what they are about. Days wait until every entry is copied, because the database drops days without one. */
export async function nextChanges(limit: number) {
  const tx = (await db()).transaction(['entries', 'days', 'changes'])
  let list = await tx.objectStore('changes').getAll(IDBKeyRange.bound('e:', 'e;'), limit)
  if (!list.length) list = await tx.objectStore('changes').getAll(IDBKeyRange.bound('d:', 'd;'), limit)
  return Promise.all(list.map(async (change) => ({
    change,
    entry: change.key.startsWith('e:') ? await tx.objectStore('entries').get(change.key.slice(2)) : undefined,
    day: change.key.startsWith('d:') ? await tx.objectStore('days').get(change.key.slice(2)) : undefined,
  })))
}

export async function changesCopied(done: Change[]) {
  const tx = (await db()).transaction('changes', 'readwrite')
  for (const change of done) if ((await tx.store.get(change.key))?.n === change.n) await tx.store.delete(change.key)
  await tx.done
}

/** Brings in what changed elsewhere. Recordings and unsent newer changes on this phone are kept. Returns true if anything changed. */
export async function takeIn(records: EntryRecord[], days: DayRecord[]) {
  const tx = (await db()).transaction(['entries', 'audio', 'days', 'changes'], 'readwrite')
  const entries = tx.objectStore('entries')
  let any = false
  for (const { deleted, feel, ...record } of records) {
    const mine = await entries.get(record.id)
    const waiting = await tx.objectStore('changes').get(`e:${record.id}`)
    if ((mine && mine.updatedAt >= record.updatedAt) || (waiting?.gone && waiting.gone.at >= record.updatedAt) || (deleted && !mine)) continue
    any = true
    void tx.objectStore('changes').delete(`e:${record.id}`)
    if (deleted) {
      void entries.delete(record.id)
      void tx.objectStore('audio').delete(record.id)
      continue
    }
    const base = mine ?? { words: [], levels: [], todo: null, problem: null }
    // Someone wrote the words on another phone, so this recording needs no more writing down.
    const done = base.todo === 'text' && record.textByYou
    void entries.put({ ...base, ...record, feel: feel ?? undefined, ...(done && { todo: null, problem: null }) })
  }
  for (const day of days) {
    const mine = await tx.objectStore('days').get(day.day)
    if (mine?.updatedAt && mine.updatedAt >= day.updatedAt) continue
    any = true
    void tx.objectStore('days').put({ ...(mine?.summary && { summary: mine.summary }), ...day })
  }
  await tx.done
  return any
}

/** After everything is in: no picture without an entry, and no entry without a picture. */
export async function tidyDays(sceneFor: (entry: Entry) => Day) {
  const tx = (await db()).transaction(['entries', 'days'], 'readwrite')
  const byDay = tx.objectStore('entries').index('day')
  const known = new Set(await tx.objectStore('days').getAllKeys())
  for (const day of known) if (!(await byDay.count(day))) void tx.objectStore('days').delete(day)
  for (let cursor = await byDay.openCursor(null, 'nextunique'); cursor; cursor = await cursor.continue()) {
    if (!known.has(cursor.value.day)) void tx.objectStore('days').put(sceneFor(cursor.value))
  }
  await tx.done
  changed()
}
