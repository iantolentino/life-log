import { copyFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Db, Row } from '../server/db.js'
import { start, TEST_CODE } from '../server/local.js'
import { migrate } from '../server/migrate.js'

vi.setConfig({ testTimeout: 30_000 })
type Route = (r: Request) => Promise<Response>
type Me = { id: string; cookie: string }
let db: Db
let routes: Record<'account' | 'ai' | 'keys' | 'sync', Route>
let ana: Me
let ben: Me
let ip = 0
const KEY = 'gsk_shared_secret_9876'

const call = (route: Route, body: string | ArrayBuffer, me?: Me, headers: Record<string, string> = {}) =>
  route(new Request('http://localhost/', { method: 'POST', body, headers: { 'sec-fetch-site': 'same-origin', 'x-real-ip': `10.1.0.${++ip}`, ...(me && { 'x-account': me.id, cookie: me.cookie }), ...headers } }))
const keys = (me: Me | undefined, body: object) => call(routes.keys, JSON.stringify(body), me)
const ai = (me: Me | undefined, job = 'groq-describe', body: string | ArrayBuffer = '{}', headers = {}) => call(routes.ai, body, me, { 'x-job': job, ...headers })
async function join(name: string): Promise<Me> {
  const r = await call(routes.account, JSON.stringify({ do: 'create', email: `${name}@example.com`, password: 'a long password', code: TEST_CODE }))
  return { id: ((await r.json()) as { id: string }).id, cookie: r.headers.get('set-cookie')!.split(';')[0] }
}

beforeAll(async () => {
  ({ db, routes } = await start())
  ana = await join('ana')
  ben = await join('ben')
}, 60_000)
afterEach(() => vi.unstubAllGlobals())

describe('sharing a key', () => {
  it('needs a signed-in account of this app', async () => {
    expect((await keys(undefined, { do: 'share', service: 'groqKey', key: KEY })).status).toBe(401)
    expect((await ai(undefined)).status).toBe(401)
    expect((await call(routes.ai, '{}', ana, { 'x-job': 'groq-describe', 'sec-fetch-site': 'cross-site' })).status).toBe(403)
    expect((await keys(ana, { do: 'share', service: 'other', key: KEY })).status).toBe(400)
    expect((await keys(ana, { do: 'share', service: 'groqKey', key: 'bad key\n' })).status).toBe(400)
    expect((await ai(ana)).status).toBe(404)
  })
  it('lets the other account use it without ever seeing it', async () => {
    expect((await keys(ana, { do: 'share', service: 'groqKey', key: KEY })).status).toBe(200)
    const list = await (await call(routes.sync, JSON.stringify({ since: 0, entries: [], days: [] }), ben)).text()
    expect(JSON.parse(list).shared).toEqual([{ service: 'groqKey', mine: false, ending: null }])
    expect(list).not.toContain('9876')

    const sent = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ ok: 1 }))
    vi.stubGlobal('fetch', sent)
    const r = await ai(ben, 'groq-hear', new Uint8Array([1, 2, 3]).buffer, { 'content-type': 'multipart/form-data; boundary=x' })
    expect([r.status, await r.json()]).toEqual([200, { ok: 1 }])
    expect(sent.mock.calls[0][0]).toBe('https://api.groq.com/openai/v1/audio/transcriptions')
    expect(sent.mock.calls[0][1].headers).toMatchObject({ Authorization: `Bearer ${KEY}`, 'Content-Type': 'multipart/form-data; boundary=x' })
    expect(new Uint8Array(sent.mock.calls[0][1].body as ArrayBuffer)).toEqual(new Uint8Array([1, 2, 3]))
  })
  it('is unreadable in the database', async () => {
    const [rows] = await db(['select * from shared_keys'])
    expect(JSON.stringify(rows)).not.toContain(KEY)
    // A locked key moved to another service does not open.
    await db([`insert into shared_keys (service, account_id, locked, ending) select 'googleKey', account_id, locked, ending from shared_keys`])
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await ai(ben, 'google')).status).toBe(500)
    await db([`delete from shared_keys where service = 'googleKey'`])
  })
  it('can only be replaced or stopped by the account that shares it', async () => {
    expect((await keys(ben, { do: 'share', service: 'groqKey', key: 'gsk_from_ben_1111' })).status).toBe(409)
    await keys(ben, { do: 'stop', service: 'groqKey' })
    const [rows] = await db(['select ending from shared_keys'])
    expect(rows).toEqual([{ ending: '9876' }])
  })
  it('hides what the service answers when something is wrong', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    for (const [status, text, expected] of [[401, `bad ${KEY}`, 401], [400, `API_KEY_INVALID ${KEY}`, 401], [429, '', 429], [500, KEY, 502]] as const) {
      vi.stubGlobal('fetch', async () => new Response(text, { status }))
      const r = await ai(ben)
      expect(r.status).toBe(expected)
      expect(await r.text()).not.toContain(KEY)
    }
  })
  it('refuses unknown jobs and recordings that are too long', async () => {
    expect((await ai(ben, 'toString')).status).toBe(400)
    expect((await ai(ben, 'groq-hear', new ArrayBuffer(4_400_001))).status).toBe(413)
  })
  it('goes away with the account that shares it', async () => {
    const cara = await join('cara')
    await keys(cara, { do: 'share', service: 'googleKey', key: 'google_key_2222' })
    await call(routes.account, JSON.stringify({ do: 'remove' }), cara)
    const [rows] = await db(['select service from shared_keys'])
    expect(rows).toEqual([{ service: 'groqKey' }])
  })
})

it('adding the table leaves every account, sign-in, entry and day exactly as it was', async () => {
  const pg = new PGlite()
  const one: Db = (...list) => pg.transaction(async (tx) => {
    const out: Row[][] = []
    for (const [sql, values] of list) out.push((await tx.query<Row>(sql, values)).rows)
    return out
  })
  const before = mkdtempSync(`${tmpdir()}/lifelog-`)
  copyFileSync('server/migrations/001_diary.sql', `${before}/001_diary.sql`)
  await migrate(one, before)
  await one([`insert into accounts (email, password_hash) values ('me@example.com', 'hash')`],
    [`insert into sessions (token_hash, account_id, expires_at) select 't', id, now() + interval '1 day' from accounts`],
    [`insert into entries select id, 'entry-0001', '2026-12-26', 'typed', 'Title', false, 'Words', true, 0, false, false, null, now(), now(), false, nextval('changes') from accounts`],
    [`insert into days select id, '2026-12-26', '{"sky":"day"}', false, now(), nextval('changes') from accounts`])
  const everything = () => one(['select * from accounts'], ['select * from sessions'], ['select * from entries'], ['select * from days'],
    [`select table_name, column_name, data_type, is_nullable from information_schema.columns where table_name in ('accounts','sessions','entries','days','tries') order by 1, 2`],
    [`select conrelid::regclass::text, conname, pg_get_constraintdef(oid) from pg_constraint where conrelid::regclass::text in ('accounts','sessions','entries','days','tries') order by 1, 2`])
  const old = await everything()
  expect(old[2]).toHaveLength(1)
  await migrate(one, 'server/migrations')
  expect(await everything()).toEqual(old)
})
