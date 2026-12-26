import { account } from '../accounts.js'
import { announce, entriesOn, findEntries, getAudio, getDay, getEntry, getSettings, getSync, patchEntry, saveScene, saveSummary } from '../db.js'
import { clock, fromKey } from '../dates.js'
import { seedOf } from '../seed.js'
import { withFeel } from '../scene/feel.js'
import { readDrawing } from '../scene/own.js'
import { pickScene, pickTitle } from '../scene/pick.js'
import type { Entry, KeyName, Problem, Settings } from '../types.js'
import { readDescription, userText, type Description } from './prompt.js'
import { AiError, describeWithGoogle, describeWithGroq, describeWithNvidia, drawWithGoogle, drawWithGroq, drawWithNvidia, hearWithGoogle, hearWithGroq, SHARED, type Heard } from './providers.js'

export const working = new Set<string>()

type Try<T> = [service: KeyName, run: (key: string) => Promise<T>]

/** Tries each service that has a key, in order: first the user's own keys, then the shared ones. The problem reported is the one the user can act on. */
async function firstThatWorks<T>(settings: Settings, tries: Try<T>[]): Promise<T> {
  // The user's own key is not tried a second time through the server.
  const shared = (account().online && (await getSync())?.shared || []).filter((k) => !(k.mine && settings[k.service])).map((k) => k.service)
  const ready = [
    ...tries.map(([service, run]) => [settings[service], run] as const),
    ...tries.filter(([service]) => shared.includes(service)).map(([, run]) => [SHARED, run] as const),
  ].filter(([key]) => key)
  if (!ready.length) throw new AiError('no-key', 'No key is set')
  const problems: Problem[] = []
  for (const [key, run] of ready) {
    try {
      return await run(key)
    } catch (error) {
      console.warn('AI step failed', error instanceof Error ? error.message : error)
      problems.push(error instanceof AiError ? error.problem : 'failed')
    }
  }
  const order: Problem[] = ['offline', 'limit', 'too-long', 'bad-key', 'failed', 'no-key']
  throw new AiError(order.find((p) => problems.includes(p)) ?? 'failed', problems.join(', '))
}

async function hear(entry: Entry, settings: Settings): Promise<Heard> {
  const audio = await getAudio(entry.id)
  if (!audio) throw new AiError('failed', 'The recording is missing')
  return firstThatWorks(settings, [
    ['groqKey', (key) => hearWithGroq(key, audio, settings.language)],
    ['googleKey', (key) => hearWithGoogle(key, audio, settings.language)],
  ])
}

/** Changes when a log is added, removed or rewritten. */
export const wordsOf = (entries: Entry[]) => entries.filter((e) => e.text).map((e) => `${e.id}:${e.text.length}:${seedOf(e.text)}`).join(' ')

export const whenOf = (entry: Pick<Entry, 'day' | 'createdAt'>) => {
  const made = new Date(entry.createdAt)
  const day = fromKey(entry.day)
  day.setHours(made.getHours(), made.getMinutes())
  return day
}

const willPass = (problem: Problem) => problem === 'offline' || problem === 'limit'
const whyFailed = (error: unknown): Problem => (error instanceof AiError ? error.problem : 'failed')

/** Has the AI draw something that is not on the lists. The day keeps its drawing until something else is asked for. */
async function drawOwn(day: string, name: string, settings: Settings) {
  const before = await getDay(day)
  if (before?.chosen) return undefined
  if (before?.scene.own?.name.toLowerCase() === name.toLowerCase()) return before.scene.own
  return firstThatWorks(settings, [
    ['groqKey', async (key) => readDrawing(await drawWithGroq(key, name), name)],
    ['googleKey', async (key) => readDrawing(await drawWithGoogle(key, name), name)],
    ['nvidiaKey', async (key) => readDrawing(await drawWithNvidia(key, name), name)],
  ])
}

async function describe(entry: Entry, settings: Settings) {
  const all = await entriesOn(entry.day)
  const others = all.filter((e) => e.id !== entry.id && e.text).map((e) => `${clock(e.createdAt)}: ${e.text}`).join('\n')
  const fallback = pickScene(`${entry.text}\n${others}`, whenOf(entry))
  const text = userText(`${clock(entry.createdAt)}: ${entry.text}`, others, fallback.sky)
  const read = (answer: string): Description => readDescription(answer, fallback)
  let result: Description
  let problem: Problem | null = null
  try {
    result = await firstThatWorks(settings, [
      ['groqKey', async (key) => read(await describeWithGroq(key, text))],
      ['googleKey', async (key) => read(await describeWithGoogle(key, text))],
      ['nvidiaKey', async (key) => read(await describeWithNvidia(key, text))],
    ])
  } catch (error) {
    // A picture and title always appear. Only problems that pass by themselves are tried again later.
    const why = whyFailed(error)
    if (willPass(why)) problem = why
    result = { title: pickTitle(entry.text), summary: '', words: '', scene: fallback, draw: '' }
  }
  if (result.draw) {
    try {
      result.scene.own = await drawOwn(entry.day, result.draw, settings)
    } catch (error) {
      // The ready-made doodle is shown meanwhile.
      const why = whyFailed(error)
      if (willPass(why)) problem = why
    }
  }
  await saveScene({ day: entry.day, scene: withFeel(result.scene, all.map((e) => e.feel)), chosen: false })
  // Made from the words as they were sent, so a summary of older words is never shown.
  if (result.words || (result.summary && others)) await saveSummary(entry.day, { text: others ? result.summary : '', words: result.words, of: wordsOf(all.map((e) => (e.id === entry.id ? entry : e))) })
  await patchEntry(entry.id, (now) => ({
    title: now.titleByYou ? now.title : result.title,
    // If the words or day changed while the AI was thinking, go again with the new ones.
    todo: problem || now.text !== entry.text || now.day !== entry.day || JSON.stringify(now.feel) !== JSON.stringify(entry.feel) ? 'describe' : null,
    problem,
  }))
}

async function run(id: string) {
  const settings = await getSettings()
  let entry = await getEntry(id)
  if (!entry?.todo) return
  if (entry.todo === 'text') {
    const heard = await hear(entry, settings)
    await patchEntry(id, (now) => {
      if (now.textByYou) return { todo: 'describe', problem: null }
      if (!heard.text) return { todo: null, problem: 'silent' }
      return {
        text: heard.text, words: heard.words, todo: 'describe', problem: null,
        cutShort: heard.seconds !== null && now.seconds - heard.seconds > Math.max(4, now.seconds * 0.15),
      }
    })
    entry = await getEntry(id)
  }
  if (entry?.todo === 'describe') await describe(entry, settings)
}

let queue: Promise<void> = Promise.resolve()

/** One entry at a time, to stay inside the free limits. */
export function processEntry(id: string): Promise<void> {
  if (working.has(id)) return queue
  working.add(id)
  queue = queue.then(async () => {
    try {
      await run(id)
    } catch (error) {
      const problem = error instanceof AiError ? error.problem : 'failed'
      if (!(error instanceof AiError)) console.error('Entry could not be processed', error)
      await patchEntry(id, () => ({ problem }))
    } finally {
      working.delete(id)
      announce()
    }
    // The words were edited while the AI was busy, so go once more with the new ones.
    const after = await getEntry(id)
    if (after?.todo && !after.problem) void processEntry(id)
  }).catch((error) => console.error('Entry could not be saved', error))
  return queue
}

/** `all` also retries entries that need a new key, for use after Settings change. */
export async function processWaiting(all = false) {
  if (!navigator.onLine) return
  const waiting = await findEntries((e) => e.todo !== null && (all || (e.problem !== 'bad-key' && e.problem !== 'no-key' && e.problem !== 'too-long')), 50)
  for (const entry of waiting.reverse()) void processEntry(entry.id)
}

export async function newPicture(day: string) {
  const last = (await entriesOn(day)).filter((e) => e.text).at(-1)
  if (last && (await getDay(day))) {
    await patchEntry(last.id, () => ({ todo: 'describe', problem: null }))
    await processEntry(last.id)
  }
}
