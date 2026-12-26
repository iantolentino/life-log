import { account, accounts, addAccount, changeAccount, openAccount, storageName } from './accounts.js'
import { changesCopied, countChanges, countEntries, getSync, giveSync, nextChanges, noteEverything, onChange, setSync, takeIn, tidyDays, type Change, type SyncState } from './db.js'
import { processWaiting, whenOf } from './ai/process.js'
import { MAX_ITEMS, readDayRecord, readEntryRecord, type Batch, type DayRecord, type EntryRecord } from './records.js'
import type { KeyName, SharedKey } from './types.js'
import { withFeel } from './scene/feel.js'
import { pickScene } from './scene/pick.js'

// The phone is always the first place anything is saved. This copies the words to the database when it can,
// and brings in what was changed elsewhere. If it fails, the list of changes simply waits.

const MAX_LETTERS = 700_000
const NOBODY = '1970-01-01T00:00:00.000Z'

export class OnlineError extends Error {}

async function ask(path: string, body: object, as = account().online): Promise<{ status: number; body: Record<string, unknown> }> {
  let response: Response
  try {
    response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(as && { 'x-account': as }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000) })
  } catch {
    throw new OnlineError('offline')
  }
  return { status: response.status, body: (await response.json().catch(() => ({}))) as Record<string, unknown> }
}

const listeners = new Set<() => void>()
export const onSync = (fn: () => void) => {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
const tell = () => listeners.forEach((fn) => fn())

let busy = false
export const syncing = () => busy

async function nextBatch() {
  const batch: Batch = { entries: [], days: [] }
  const sent: Change[] = []
  let letters = 0
  for (const { change, entry, day } of await nextChanges(MAX_ITEMS)) {
    if (letters > MAX_LETTERS) break
    sent.push(change)
    const record = entry ? readEntryRecord(entry)
      : change.gone ? readEntryRecord({ id: change.key.slice(2), day: change.gone.day, createdAt: NOBODY, updatedAt: change.gone.at, deleted: true }) : null
    if (record) {
      batch.entries.push(record)
      letters += record.text.length
    }
    const scene = day && readDayRecord(day)
    if (scene) batch.days.push(scene)
  }
  return { batch, sent }
}

async function run() {
  let state = await getSync()
  if (!state || state.problem === 'signed-out') return
  if (state.fresh) {
    await noteEverything()
    state = { ...state, fresh: false }
  }
  const before = state.shared ?? []
  let any = false
  for (let more = true; more; ) {
    const { batch, sent } = await nextBatch()
    const answer = await ask('/api/sync', { since: state.since, ...batch }, state.account)
    // Signed out or erased while waiting: nothing may be written into this diary any more.
    if (account().online !== state.account) return
    if (answer.status === 401) return setSync({ ...state, problem: 'signed-out' })
    if (answer.status !== 200) throw new OnlineError(String(answer.body.error ?? answer.status))
    const { entries, days, since } = answer.body as { entries: EntryRecord[]; days: DayRecord[]; since: number }
    any = (await takeIn(entries.map(readEntryRecord).filter((e) => e !== null), days.map(readDayRecord).filter((d) => d !== null))) || any
    await changesCopied(sent)
    state = { ...state, since, problem: null, shared: (answer.body.shared as SharedKey[] | undefined) ?? [] }
    more = answer.body.more === true || (sent.length > 0 && (await countChanges()) > 0)
    await setSync(more ? state : { ...state, copiedAt: new Date().toISOString() })
  }
  if (any) await tidyDays((e) => ({ day: e.day, chosen: false, scene: withFeel(pickScene(e.text, whenOf(e)), [e.feel]) }))
  // Recordings that waited for a key can be written down now.
  if (state.shared?.some((k) => !before.some((b) => b.service === k.service))) void processWaiting(true)
}

let again: ReturnType<typeof setTimeout>
/** Copies now, unless it is already doing that. Never throws: a failed copy is not a lost entry. */
export async function sync() {
  if (busy || !account().online || !navigator.onLine) return
  busy = true
  tell()
  try {
    // Two open windows must not copy at the same time.
    await (navigator.locks ? navigator.locks.request(`copy-${account().online}`, run) : run())
  } catch (error) {
    console.warn('Copying to the database failed', error instanceof Error ? error.message : error)
    const state = await getSync()
    if (state && navigator.onLine) await setSync({ ...state, problem: 'failed' })
    clearTimeout(again)
    again = setTimeout(() => void sync(), 60_000)
  } finally {
    busy = false
    tell()
  }
}

let soon: ReturnType<typeof setTimeout>
export function startSync() {
  onChange(() => {
    clearTimeout(soon)
    // Changes that came from the database itself are not on the list, so this does not go round in circles.
    soon = setTimeout(async () => (await countChanges()) > 0 && void sync(), 2000)
  })
  addEventListener('online', () => void sync())
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void sync())
  return sync()
}

// ---- Signing in and out

const WORDS: Record<string, string> = {
  offline: 'You need the internet for this. Your diary is safe on this phone.',
  'not-ready': 'The online database is not connected yet. Your diary is safe on this phone.',
  wrong: 'That email and password do not match. Check both and try again.',
  'too-many': 'Too many tries. Wait 15 minutes, then try again.',
  'wrong-code': 'That setup code is not right. Copy it again from the file on your computer.',
  'email-taken': 'That email already has an account. Log in instead.',
  'bad-email': 'Type your whole email address.',
  'wrong-old': 'The current password is not right.',
  'already-shared': 'Another account already shares a key for this service.',
  'signed-out': 'You were logged out. Log in again first.',
  'no-account': 'There is no account with that email.',
  'short-password': 'Use at least 10 characters. A short sentence works well.',
}
export const inWords = (error: unknown) => WORDS[error instanceof OnlineError ? error.message : ''] ?? 'That did not work. Please try again in a minute.'

export type SignIn = { do: 'signin' | 'create' | 'reset'; email: string; password: string; code?: string }

/** Another account on this phone that is signed in can vouch for a new one, so the setup code is needed only once. */
export const canVouch = () => accounts().find((a) => a.online && a.id !== account().id)?.online

/** Nothing in the app opens before this is false. It needs no internet, so a signed-in phone also opens offline. */
export async function mustSignIn() {
  const state = account().online ? await getSync() : undefined
  return !state || state.problem === 'signed-out'
}

/** `apart` puts the diary beside the one that is open, instead of joining the two. */
export async function signIn(details: SignIn, apart = false) {
  const { status, body } = await ask('/api/account', details, canVouch())
  if (status !== 200) throw new OnlineError(String(body.error))
  const state: SyncState = { account: String(body.id), since: 0, copiedAt: null, problem: null }
  const online = { online: String(body.id), email: String(body.email) }
  if (apart) {
    const own = accounts().find((a) => a.email === online.email) ?? addAccount(online.email.split('@')[0])
    await giveSync(storageName(own.id), { ...state, fresh: true })
    changeAccount(online, own.id)
    return openAccount(own.id)
  }
  await noteEverything()
  await setSync(state)
  changeAccount(online)
  void sync()
}

export async function changePassword(old: string, password: string) {
  const { status, body } = await ask('/api/account', { do: 'change', old, password })
  if (status !== 200) throw new OnlineError(String(body.error))
}

export async function signOut() {
  await ask('/api/account', { do: 'signout' }).catch(() => {})
  await setSync(null)
  changeAccount({ online: undefined })
}

/** Deletes the online account and its copy. The diary on this phone stays. */
export async function removeOnline() {
  const { status, body } = await ask('/api/account', { do: 'remove' })
  if (status !== 200) throw new OnlineError(String(body.error))
  await setSync(null)
  changeAccount({ online: undefined })
}

/** The key is locked on the server. Every account can use it, and none can read it. */
async function keys(body: object) {
  const { status, body: answer } = await ask('/api/keys', body)
  if (status !== 200) throw new OnlineError(String(answer.error))
  const state = await getSync()
  if (state) await setSync({ ...state, shared: answer.shared as SharedKey[] })
}
export const shareKey = (service: KeyName, key: string) => keys({ do: 'share', service, key })
export const stopSharing = (service: KeyName) => keys({ do: 'stop', service })
export const sharedKeys = async () => (account().online && (await getSync())?.shared) || []

/** One short line for Settings. */
export async function syncStatus() {
  const state = account().online ? await getSync() : undefined
  if (!state) return { on: false, short: 'Off', long: (await countEntries()) ? 'The words in this diary are only on this phone.' : 'Nothing to copy yet.', copiedAt: null, waiting: 0 }
  const waiting = await countChanges()
  const things = `${waiting} ${waiting === 1 ? 'change' : 'changes'} waiting`
  const [short, long] = state.problem === 'signed-out' ? ['Log in again', 'You were logged out. Log in again to go on copying. Nothing is lost.']
    : busy ? ['Copying…', 'Copying now…']
    : !navigator.onLine ? [waiting ? things : 'Offline', 'You are offline. Copying starts again by itself.']
    : state.problem ? [things, 'The database did not answer. The app tries again by itself.']
    : waiting ? [things, 'Copying starts in a moment.'] : ['Up to date', 'All your words are copied.']
  return { on: true, short, long, copiedAt: state.copiedAt, waiting }
}
