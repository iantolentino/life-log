import { signedIn } from '../server/auth.js'
import { database } from '../server/db.js'
import { exchange } from '../server/diary.js'
import { listKeys } from '../server/keys.js'
import { failed, fromThisApp, readJson, reply } from '../server/http.js'
import { MAX_BODY, MAX_ITEMS, readDayRecord, readEntryRecord } from '../src/records.js'

export async function POST(request: Request): Promise<Response> {
  if (!fromThisApp(request)) return reply(403, { error: 'other-site' })
  const db = database()
  if (!db) return reply(503, { error: 'not-ready' })
  try {
    const me = await signedIn(db, request)
    if (!me) return reply(401, { error: 'signed-out' })
    const body = await readJson(request, MAX_BODY)
    const { since, entries, days } = body ?? {}
    if (!Number.isSafeInteger(since) || (since as number) < 0 || !Array.isArray(entries) || !Array.isArray(days) || entries.length + days.length > MAX_ITEMS) return reply(400, { error: 'bad-request' })
    const cleanEntries = new Map(entries.map(readEntryRecord).filter((e) => e !== null).map((e) => [e.id, e]))
    const cleanDays = new Map(days.map(readDayRecord).filter((d) => d !== null).map((d) => [d.day, d]))
    // One broken item must not be reported as saved.
    if (cleanEntries.size !== entries.length || cleanDays.size !== days.length) return reply(422, { error: 'bad-items' })
    const result = await exchange(db, me.account, since as number, { entries: [...cleanEntries.values()], days: [...cleanDays.values()] })
    return reply(200, { ...result, shared: await listKeys(db, me.account) }, me.headers)
  } catch (error) {
    return failed('sync', error)
  }
}
