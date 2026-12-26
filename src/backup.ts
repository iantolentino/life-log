import { allDays, allEntries, getAudio, restore } from './db.js'
import { clock, isDayKey, longDay } from './dates.js'
import { cleanFeel } from './scene/feel.js'
import { cleanScene } from './scene/parts.js'
import { pickScene } from './scene/pick.js'
import type { Day, Entry, Word } from './types.js'

// One file: a first line that says what it is, the length of the list, the list itself, then every recording in order.
// Recordings are read one at a time, so a large diary does not have to fit in the phone's memory.
const FIRST_LINE = 'KWENTO-BACKUP-1\n'
const LENGTH_DIGITS = 12

type Manifest = { savedAt: string; entries: Entry[]; days: Day[]; audio: { id: string; type: string; size: number }[] }

export async function makeBackup(): Promise<Blob> {
  const entries = await allEntries()
  const audio: Manifest['audio'] = []
  const recordings: Blob[] = []
  for (const entry of entries) {
    const found = await getAudio(entry.id)
    if (!found) continue
    audio.push({ id: found.id, type: found.type, size: found.data.byteLength })
    recordings.push(new Blob([found.data]))
  }
  const manifest: Manifest = { savedAt: new Date().toISOString(), entries, days: await allDays(), audio }
  const list = new Blob([JSON.stringify(manifest)])
  return new Blob([FIRST_LINE, String(list.size).padStart(LENGTH_DIGITS, '0'), list, ...recordings], { type: 'application/octet-stream' })
}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '')
const number = (value: unknown, max: number) => (typeof value === 'number' && value >= 0 && value <= max ? value : 0)
const isTime = (value: unknown): value is string => typeof value === 'string' && value.length < 40 && !Number.isNaN(Date.parse(value))

function readEntry(raw: unknown): Entry | null {
  const v = (raw ?? {}) as Record<string, unknown>
  if (typeof v.id !== 'string' || !/^[\w-]{8,64}$/.test(v.id) || !isDayKey(v.day) || !isTime(v.createdAt) || !isTime(v.updatedAt)) return null
  const words = Array.isArray(v.words) ? (v.words as Record<string, unknown>[]) : []
  return {
    id: v.id, day: v.day, createdAt: v.createdAt, updatedAt: v.updatedAt,
    kind: v.kind === 'typed' ? 'typed' : 'voice',
    title: text(v.title, 200) || 'Untitled', titleByYou: v.titleByYou === true,
    text: text(v.text, 100_000), textByYou: v.textByYou === true,
    words: words.slice(0, 20_000).map((w): Word => ({ w: text(w?.w, 100), s: number(w?.s, 86_400), e: number(w?.e, 86_400) })),
    seconds: number(v.seconds, 86_400),
    levels: Array.isArray(v.levels) ? v.levels.slice(0, 200).map((l) => number(l, 1)) : [],
    favorite: v.favorite === true,
    todo: v.todo === 'text' || v.todo === 'describe' ? v.todo : null,
    problem: v.problem === 'silent' ? 'silent' : null,
    cutShort: v.cutShort === true,
    ...(cleanFeel(v.feel) && { feel: cleanFeel(v.feel) }),
  }
}

export class BackupError extends Error {}

export async function openBackup(file: Blob): Promise<number> {
  const start = FIRST_LINE.length + LENGTH_DIGITS
  const head = await file.slice(0, start).text()
  const size = Number(head.slice(FIRST_LINE.length))
  if (!head.startsWith(FIRST_LINE) || !Number.isInteger(size) || size <= 0) throw new BackupError('This is not a Lifelog backup file.')
  let manifest: Partial<Manifest>
  try {
    manifest = JSON.parse(await file.slice(start, start + size).text()) as Partial<Manifest>
  } catch {
    throw new BackupError('This backup file is damaged, so nothing was changed.')
  }
  const entries = (manifest.entries ?? []).map(readEntry).filter((e) => e !== null)
  const days = (manifest.days ?? []).filter((d) => isDayKey(d?.day)).map((d): Day => ({
    day: d.day, chosen: d.chosen === true, scene: cleanScene(d.scene, pickScene('', new Date())),
    ...(d.summary && { summary: { text: text(d.summary.text, 400), of: text(d.summary.of, 20_000), words: text(d.summary.words, 40) } }),
  }))
  const places = new Map<string, { type: string; from: number; to: number }>()
  let at = start + size
  for (const a of manifest.audio ?? []) {
    if (typeof a?.size !== 'number' || a.size < 0) throw new BackupError('This backup file is damaged, so nothing was changed.')
    places.set(String(a.id), { type: /^audio\/[\w.+-]+(;\s*codecs=[\w."-]+)?$/.test(a.type) ? a.type : 'audio/mp4', from: at, to: at + a.size })
    at += a.size
  }
  if (at > file.size) throw new BackupError('Part of this backup file is missing, so nothing was changed.')
  return restore(entries, days, async (id) => {
    const place = places.get(id)
    return place ? { id, type: place.type, data: await file.slice(place.from, place.to).arrayBuffer() } : null
  })
}

/** The words only, as a text file that opens anywhere. */
export async function makeText(): Promise<Blob> {
  const entries = (await allEntries()).sort((a, b) => a.day.localeCompare(b.day) || a.createdAt.localeCompare(b.createdAt))
  const parts = entries.map((e) => `${longDay(e.day)}, ${clock(e.createdAt)}\n${e.title}\n\n${e.text || '(recording, not written down yet)'}\n`)
  return new Blob([parts.join('\n----------\n\n')], { type: 'text/plain' })
}

/** Opens the iPhone share sheet when there is one, else downloads. Returns false if the user closed the sheet. */
export async function giveFile(blob: Blob, name: string): Promise<boolean> {
  const file = new File([blob], name, { type: blob.type })
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false
      console.warn('Sharing failed, downloading instead', error)
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
  return true
}
