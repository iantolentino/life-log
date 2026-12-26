import { processEntry } from './ai/process.js'
import { addEntry } from './db.js'
import { clock, dayKey } from './dates.js'
import type { Recording } from './recorder.js'
import { pickScene, pickTitle } from './scene/pick.js'
import { withFeel, type Feel } from './scene/feel.js'
import type { Entry } from './types.js'

const blank = (when: Date, kind: Entry['kind']): Entry => ({
  id: crypto.randomUUID(), day: dayKey(when), createdAt: when.toISOString(), updatedAt: new Date().toISOString(),
  kind, title: '', titleByYou: false, text: '', textByYou: false, words: [], seconds: 0, levels: [],
  favorite: false, todo: null, problem: null, cutShort: false,
})

const place = (day: string, text: string, when: Date) => ({ day, scene: pickScene(text, when), chosen: false })

export async function saveRecording(recording: Recording) {
  const when = recording.startedAt
  const entry: Entry = {
    ...blank(when, 'voice'), title: `Recording at ${clock(when.toISOString())}`,
    seconds: Math.round(recording.seconds * 10) / 10, levels: recording.levels, todo: 'text',
  }
  await addEntry(entry, { id: entry.id, type: recording.type, data: recording.data }, place(entry.day, '', when))
  void processEntry(entry.id)
  return entry
}

export async function saveWriting(text: string, day: string, feel?: Feel) {
  const now = new Date()
  const entry: Entry = { ...blank(now, 'typed'), day, text, textByYou: true, title: pickTitle(text), todo: 'describe', ...(feel && { feel }) }
  const first = place(day, text, now)
  await addEntry(entry, null, { ...first, scene: withFeel(first.scene, [feel]) })
  void processEntry(entry.id)
  return entry
}
