// The server on this computer, for `npm run dev` and the tests. Its database lives in memory and is gone afterwards, unless LOCAL_DB is set.
import { createHash } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { POST as account } from '../api/account.js'
import { POST as ai } from '../api/ai.js'
import { POST as keys } from '../api/keys.js'
import { POST as nvidia } from '../api/nvidia.js'
import { POST as sync } from '../api/sync.js'
import { useDb, type Db, type Row } from './db.js'
import { migrate } from './migrate.js'

export const TEST_CODE = 'TEST-CODE-ONLY-HERE'

/** Stands in for Groq when the shared key is used, so the browser tests need no real key. */
function fakeAi() {
  const real = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    if (!url.startsWith('https://api.groq.com/')) return real(input, init)
    if (new Headers(init?.headers).get('authorization') !== 'Bearer gsk_good_key_1234') return Response.json({}, { status: 401 })
    if (url.endsWith('/transcriptions')) return Response.json({ text: 'Written down with the shared key', duration: 3, words: [] })
    return Response.json({ choices: [{ message: { content: JSON.stringify({ title: 'Shared title', sky: 'day', weather: 'sunny', place: 'sea', things: [], mood: 'happy' }) } }] })
  }
}

export async function start() {
  if (process.env.FAKE_AI) fakeAi()
  process.env.SETUP_CODE_HASH = createHash('sha256').update(TEST_CODE.replaceAll('-', '')).digest('hex')
  // Every browser test makes its own account.
  process.env.MAX_ACCOUNTS ??= '1000'
  // The same every time, so a local copy can still open the keys it saved.
  process.env.KEY_SECRET = createHash('sha256').update('only on this computer').digest('base64')
  // LOCAL_DB is a folder, for a local copy that keeps its accounts after a restart.
  const pg = new PGlite(process.env.LOCAL_DB)
  const db: Db = (...list) => pg.transaction(async (tx) => {
    const results: Row[][] = []
    for (const [sql, values] of list) results.push((await tx.query<Row>(sql, values)).rows)
    return results
  })
  await migrate(db, 'server/migrations')
  useDb(db)
  return { db, routes: { account, ai, keys, nvidia, sync } }
}
