import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newPicture, processEntry, processWaiting } from '../src/ai/process.js'
import { BackupError, makeBackup, openBackup } from '../src/backup.js'
import { addDraft, allEntries, deleteEntry, deleteEverything, entriesOn, getAudio, getDay, getDrafts, getEntry, getSettings, letAppChooseScene, moveEntry, patchEntry, saveScene, saveSettings } from '../src/db.js'
import { saveRecording, saveWriting } from '../src/entries.js'
import { pickScene } from '../src/scene/pick.js'

const DAY = '2026-12-25'
const when = new Date(2026, 11, 25, 20, 0)
const recording = () => ({ type: 'audio/mp4', data: new Uint8Array([1, 2, 3, 4]).buffer, seconds: 20, levels: [0.5], startedAt: when })
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const heard = (text = 'Pumunta kami sa dagat', duration = 20) => answer({ text, duration, words: [{ word: 'Pumunta', start: 0.1, end: 0.5 }] })
const picture = { title: 'Araw sa dagat', sky: 'sunset', weather: 'clear', place: 'sea', things: ['boat'], mood: 'happy' }
const chat = (body: unknown = picture) => answer({ choices: [{ message: { content: JSON.stringify(body) } }] })
const google = (body: unknown) => answer({ steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(body) }] }] })

let calls: string[]
function internet(handler: (url: string) => Response | Promise<Response>) {
  calls = []
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (calls.push(url), handler(url))))
}
const settle = async (id: string) => {
  await processEntry(id)
  await processEntry(id)
}

beforeEach(async () => {
  vi.stubGlobal('navigator', { onLine: true })
  vi.stubGlobal('FileReader', class {
    result = ''
    onload = () => {}
    readAsDataURL() {
      this.result = 'data:audio/mp4;base64,AQIDBA=='
      queueMicrotask(() => this.onload())
    }
  })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  internet(() => { throw new TypeError('no internet in this test') })
  await deleteEverything()
})
afterEach(async () => { await processEntry('none') })

describe('saving', () => {
  it('keeps the recording and clears the safety copy together', async () => {
    await addDraft({ startedAt: when.toISOString(), type: 'audio/mp4', seconds: 2, data: new ArrayBuffer(4) })
    const entry = await saveRecording(recording())
    expect(new Uint8Array((await getAudio(entry.id))!.data)).toEqual(new Uint8Array([1, 2, 3, 4]))
    expect(await getDrafts()).toHaveLength(0)
    expect(await getDay(DAY)).toBeDefined()
  })
  it('deletes the recording and the picture with the last entry of a day', async () => {
    const one = await saveRecording(recording())
    const two = await saveWriting('A second one', DAY)
    await settle(one.id)
    await deleteEntry(one.id)
    expect(await getAudio(one.id)).toBeUndefined()
    expect(await getDay(DAY)).toBeDefined()
    await deleteEntry(two.id)
    expect(await getDay(DAY)).toBeUndefined()
  })
  it('moves an entry to another day', async () => {
    const entry = await saveWriting('Lunch with mama', DAY)
    await settle(entry.id)
    await moveEntry(entry.id, '2026-12-20', { day: '2026-12-20', scene: pickScene('lunch', when), chosen: false })
    expect(await entriesOn('2026-12-20')).toHaveLength(1)
    expect(await getDay(DAY)).toBeUndefined()
  })
})

describe('AI steps', () => {
  it('writes down the voice, names it and picks the picture with Groq', async () => {
    await saveSettings({ groqKey: 'gsk_test_key' })
    internet((url) => (url.includes('transcriptions') ? heard() : chat()))
    const entry = await saveRecording(recording())
    await settle(entry.id)
    expect(await getEntry(entry.id)).toMatchObject({ text: 'Pumunta kami sa dagat', title: 'Araw sa dagat', todo: null, problem: null, cutShort: false })
    expect((await getDay(DAY))!.scene).toMatchObject({ place: 'sea', things: ['boat'] })
  })
  const drawing = { flies: false, shapes: [{ fill: 'red', d: 'M10 10 L90 10 L90 90 L10 90 Z' }, { fill: 'black', d: 'O 50 50 10' }] }
  const zoo = { ...picture, things: [], draw: 'a giraffe' }
  const isDrawing = (body: string) => body.includes('You draw one simple object')
  /** Answers the two questions apart, and keeps what was asked. */
  function zooDay(draw: () => Response) {
    const asked: string[] = []
    internet(() => { throw new Error('not used') })
    vi.stubGlobal('fetch', vi.fn(async (_: string, init: RequestInit) => {
      asked.push(String(init.body))
      return isDrawing(String(init.body)) ? draw() : chat(zoo)
    }))
    return () => asked.filter(isDrawing)
  }
  it('has the AI draw what is not on the lists, and keeps that drawing for the day', async () => {
    await saveSettings({ groqKey: 'gsk_test_key' })
    const drawings = zooDay(() => chat(drawing))
    const entry = await saveWriting('We saw giraffes at the zoo with Secret Person', DAY)
    await settle(entry.id)
    const own = (await getDay(DAY))!.scene.own!
    expect(own.name).toBe('giraffe')
    expect(own.shapes).toHaveLength(2)
    expect(drawings()).toHaveLength(1)
    // Only the object is sent the second time, not the diary.
    expect(drawings()[0]).not.toContain('Secret Person')
    await settle((await saveWriting('Then we went home', DAY)).id)
    expect(drawings()).toHaveLength(1)
    expect((await getDay(DAY))!.scene.own).toEqual(own)
    await letAppChooseScene(DAY)
    await newPicture(DAY)
    expect(drawings()).toHaveLength(2)
    const copy = await makeBackup()
    await deleteEverything()
    await openBackup(copy)
    expect((await getDay(DAY))!.scene.own).toEqual(own)
  })
  it('shows a ready-made doodle when the drawing fails, and tries again when the limit is over', async () => {
    await saveSettings({ groqKey: 'gsk_test_key' })
    zooDay(() => chat({ flies: false, shapes: [] }))
    const entry = await saveWriting('Zoo', DAY)
    await settle(entry.id)
    expect(await getEntry(entry.id)).toMatchObject({ title: 'Araw sa dagat', todo: null, problem: null })
    expect((await getDay(DAY))!.scene).toMatchObject({ place: 'sea' })
    expect((await getDay(DAY))!.scene.own).toBeUndefined()
    zooDay(() => answer({}, 429))
    await newPicture(DAY)
    expect(await getEntry(entry.id)).toMatchObject({ todo: 'describe', problem: 'limit' })
    zooDay(() => chat(drawing))
    await processWaiting()
    await settle(entry.id)
    expect(await getEntry(entry.id)).toMatchObject({ todo: null, problem: null })
    expect((await getDay(DAY))!.scene.own?.name).toBe('giraffe')
  })
  it('keeps the recording and says why when there is no key', async () => {
    const entry = await saveRecording(recording())
    await settle(entry.id)
    expect(await getEntry(entry.id)).toMatchObject({ todo: 'text', problem: 'no-key' })
    expect(calls).toEqual([])
  })
  it('moves on to Google when Groq is used up', async () => {
    await saveSettings({ groqKey: 'gsk_test_key', googleKey: 'google_test_key' })
    internet((url) => (url.includes('groq') ? answer({}, 429) : google(calls.filter((c) => c.includes('google')).length === 1 ? { text: 'Hello' } : picture)))
    const entry = await saveRecording(recording())
    await settle(entry.id)
    expect(await getEntry(entry.id)).toMatchObject({ text: 'Hello', title: 'Araw sa dagat', todo: null })
  })
  it('tries again later when the only key is used up, then finishes', async () => {
    await saveSettings({ groqKey: 'gsk_test_key' })
    internet(() => answer({}, 429))
    const entry = await saveRecording(recording())
    await settle(entry.id)
    expect(await getEntry(entry.id)).toMatchObject({ todo: 'text', problem: 'limit' })
    internet((url) => (url.includes('transcriptions') ? heard() : chat()))
    await processWaiting()
    await settle(entry.id)
    expect((await getEntry(entry.id))!.todo).toBeNull()
  })
  it('does not keep retrying a key that was refused', async () => {
    await saveSettings({ groqKey: 'gsk_wrong_key' })
    internet(() => answer({}, 401))
    const entry = await saveRecording(recording())
    await settle(entry.id)
    internet(() => heard())
    await processWaiting()
    await processEntry('none')
    expect(calls).toEqual([])
    expect((await getEntry(entry.id))!.problem).toBe('bad-key')
  })
  it('names a written entry by itself when no AI is available', async () => {
    const entry = await saveWriting('Umulan buong araw. Natulog lang ako.', DAY)
    await settle(entry.id)
    expect(await getEntry(entry.id)).toMatchObject({ title: 'Umulan buong araw', todo: null, problem: null })
    expect((await getDay(DAY))!.scene.weather).toBe('rain')
  })
  it('never replaces a title or picture the user chose', async () => {
    await saveSettings({ groqKey: 'gsk_test_key' })
    internet(() => chat())
    const entry = await saveWriting('Beach', DAY)
    await patchEntry(entry.id, () => ({ title: 'My title', titleByYou: true }))
    const mine = { ...pickScene('', when), place: 'market' as const }
    await saveScene({ day: DAY, scene: mine, chosen: true })
    await settle(entry.id)
    expect((await getEntry(entry.id))!.title).toBe('My title')
    expect((await getDay(DAY))!.scene.place).toBe('market')
  })
  it('does not lose an edit made while the AI is busy', async () => {
    await saveSettings({ groqKey: 'gsk_test_key' })
    let id = ''
    internet(async (url) => {
      if (url.includes('transcriptions')) {
        await patchEntry(id, () => ({ text: 'What I typed', textByYou: true }))
        return heard('What it heard')
      }
      return chat()
    })
    const saved = saveRecording(recording())
    id = (await allEntries())[0]?.id ?? (await saved).id
    await settle((await saved).id)
    expect((await getEntry(id))!.text).toBe('What I typed')
  })
  it('warns when the recording came out much shorter than the timer', async () => {
    await saveSettings({ groqKey: 'gsk_test_key' })
    internet((url) => (url.includes('transcriptions') ? heard('Half', 9) : chat()))
    const entry = await saveRecording(recording())
    await settle(entry.id)
    expect((await getEntry(entry.id))!.cutShort).toBe(true)
  })
})

describe('backup', () => {
  it('brings back every entry, recording and picture, without the keys', async () => {
    await saveSettings({ groqKey: 'gsk_secret_value' })
    internet((url) => (url.includes('transcriptions') ? heard() : chat()))
    const voice = await saveRecording(recording())
    const typed = await saveWriting('Ñandú 🌧️ sa "bahay"', DAY)
    await settle(voice.id)
    await settle(typed.id)
    const before = await allEntries()
    const file = await makeBackup()
    expect(await file.text()).not.toContain('gsk_secret_value')
    await deleteEverything()
    expect(await openBackup(file)).toBe(2)
    expect(await allEntries()).toEqual(before)
    expect(new Uint8Array((await getAudio(voice.id))!.data)).toEqual(new Uint8Array([1, 2, 3, 4]))
    expect((await getDay(DAY))!.scene.place).toBe('sea')
    expect((await getSettings()).groqKey).toBe('')
  })
  it('keeps the newer copy when an entry is in both places', async () => {
    const entry = await saveWriting('Old words', DAY)
    await settle(entry.id)
    const file = await makeBackup()
    await new Promise((r) => setTimeout(r, 5))
    await patchEntry(entry.id, () => ({ text: 'New words' }))
    expect(await openBackup(file)).toBe(0)
    expect((await getEntry(entry.id))!.text).toBe('New words')
  })
  it('refuses wrong, damaged and cut-off files and changes nothing', async () => {
    const entry = await saveRecording(recording())
    await settle(entry.id)
    const file = await makeBackup()
    await deleteEverything()
    await expect(openBackup(new Blob(['hello']))).rejects.toThrow(BackupError)
    await expect(openBackup(file.slice(0, 60))).rejects.toThrow(BackupError)
    await expect(openBackup(file.slice(0, file.size - 1))).rejects.toThrow(BackupError)
    expect(await allEntries()).toEqual([])
  })
})
