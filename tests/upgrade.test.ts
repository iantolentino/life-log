import { openDB } from 'idb'
import { expect, it } from 'vitest'
import { allEntries, countChanges, getAudio, getDay, noteEverything, patchEntry, takeIn } from '../src/db.js'

it('opens a diary from before the database, with everything still in it', async () => {
  const old = await openDB('kwento', 1, {
    upgrade(d) {
      const entries = d.createObjectStore('entries', { keyPath: 'id' })
      entries.createIndex('day', 'day')
      entries.createIndex('createdAt', 'createdAt')
      d.createObjectStore('audio', { keyPath: 'id' })
      d.createObjectStore('days', { keyPath: 'day' })
      d.createObjectStore('settings')
      d.createObjectStore('drafts', { autoIncrement: true })
    },
  })
  const at = '2026-12-20T10:00:00.000Z'
  await old.put('entries', { id: 'old-entry', day: '2026-12-20', createdAt: at, updatedAt: at, kind: 'voice', title: 'Old', titleByYou: false, text: 'Old words', textByYou: false, words: [{ w: 'Old', s: 0, e: 1 }], seconds: 3, levels: [0.5], favorite: false, todo: null, problem: null, cutShort: false })
  await old.put('audio', { id: 'old-entry', type: 'audio/mp4', data: new ArrayBuffer(4) })
  await old.put('days', { day: '2026-12-20', chosen: true, scene: { sky: 'day', weather: 'clear', place: 'sea', things: [], mood: 'happy' } })
  old.close()

  expect((await allEntries()).map((e) => e.text)).toEqual(['Old words'])
  expect(await getAudio('old-entry')).toBeDefined()
  expect((await getDay('2026-12-20'))?.chosen).toBe(true)
  await noteEverything()
  expect(await countChanges()).toBe(2)

  // Waiting for a key is not an edit, so it must not win over a real edit from another phone.
  await patchEntry('old-entry', () => ({ problem: 'no-key' }))
  expect((await allEntries())[0].updatedAt).toBe(at)
  const [mine] = await allEntries()
  await takeIn([{ id: mine.id, day: mine.day, createdAt: at, updatedAt: '2026-12-21T10:00:00.000Z', kind: 'voice', title: 'New', titleByYou: true, text: 'New words', textByYou: true, seconds: 3, favorite: true, cutShort: false, feel: null, deleted: false }], [])
  expect((await allEntries())[0]).toMatchObject({ text: 'New words', favorite: true, words: [{ w: 'Old' }], levels: [0.5] })
  expect(await getAudio('old-entry')).toBeDefined()
})
