import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Db } from '../server/db.js'
import { start, TEST_CODE } from '../server/local.js'
import type { EntryRecord } from '../src/records.js'

type Route = (r: Request) => Promise<Response>
let db: Db
let routes: { account: Route; sync: Route }
let ip = 0
// Checking a password is slow on purpose, and slower still on a busy computer.
vi.setConfig({ testTimeout: 30_000 })
beforeAll(async () => { ({ db, routes } = await start()) }, 30_000)

const PASSWORD = 'mahabang salita 99'
type Me = { id: string; cookie: string }
const call = (route: Route, body: unknown, me?: Me, headers: Record<string, string> = {}) =>
  route(new Request('http://localhost/', { method: 'POST', body: JSON.stringify(body), headers: { 'sec-fetch-site': 'same-origin', 'x-real-ip': `10.0.0.${++ip}`, ...(me && { 'x-account': me.id, cookie: me.cookie }), ...headers } }))
async function join(name: string, extra: object = {}): Promise<Me> {
  const email = `${name.replaceAll(' ', '.')}@Example.com`
  const r = await call(routes.account, { do: 'create', email, password: PASSWORD, code: TEST_CODE, ...extra })
  expect(r.status).toBe(200)
  return { id: ((await r.json()) as { id: string }).id, cookie: r.headers.get('set-cookie')!.split(';')[0] }
}
const entry = (id: string, more: Partial<EntryRecord> = {}): EntryRecord => ({
  id, day: '2026-12-25', createdAt: '2026-12-25T10:00:00.000Z', updatedAt: '2026-12-25T10:00:00.000Z', kind: 'typed', title: 'Title', titleByYou: false, text: 'Words', textByYou: true, seconds: 0, favorite: false, cutShort: false, feel: null, deleted: false, ...more,
})
const day = (updatedAt = '2026-12-25T10:00:00.000Z') => ({ day: '2026-12-25', chosen: false, updatedAt, scene: { sky: 'day', weather: 'sunny', place: 'home', things: [], mood: 'happy' } })
const sync = async (me: Me, since = 0, entries: unknown[] = [], days: unknown[] = []) => {
  const r = await call(routes.sync, { since, entries, days }, me)
  expect(r.status).toBe(200)
  return (await r.json()) as { entries: EntryRecord[]; days: unknown[]; since: number; more: boolean }
}

describe('who gets in', () => {
  it('makes an account only with the setup code or from a signed-in account', async () => {
    expect((await call(routes.account, { do: 'create', email: 'stranger@example.com', password: PASSWORD })).status).toBe(403)
    expect((await call(routes.account, { do: 'create', email: 'stranger@example.com', password: PASSWORD, code: 'WRONG' })).status).toBe(403)
    const me = await join('Owner')
    const r = await call(routes.account, { do: 'create', email: 'second@example.com', password: PASSWORD }, me)
    expect(r.status).toBe(200)
    expect((await call(routes.account, { do: 'create', email: 'owner@example.com', password: PASSWORD, code: TEST_CODE })).status).toBe(409)
    expect((await call(routes.account, { do: 'create', email: 'weak@example.com', password: 'short', code: TEST_CODE })).status).toBe(400)
  })
  it('keeps passwords and sign-ins unreadable in the database', async () => {
    const me = await join('Hidden')
    const [accounts, sessions] = await db(['select * from accounts'], ['select * from sessions'])
    const all = JSON.stringify([accounts, sessions])
    expect(all).not.toContain(PASSWORD)
    expect(all).not.toContain(me.cookie.split('=')[1])
    expect(me.cookie).toMatch(/^__Host-/)
  })
  it('signs in with the right password only, and gives the same answer for unknown names', async () => {
    await join('Ana')
    const good = await call(routes.account, { do: 'signin', email: 'ana@example.com', password: PASSWORD })
    expect(good.status).toBe(200)
    expect(good.headers.get('set-cookie')).toMatch(/HttpOnly; Secure; SameSite=Strict/)
    const wrong = await call(routes.account, { do: 'signin', email: 'ana@example.com', password: 'not the password' })
    const unknown = await call(routes.account, { do: 'signin', email: 'nobody@example.com', password: PASSWORD })
    expect([wrong.status, await wrong.json()]).toEqual([unknown.status, await unknown.json()])
  })
  it('stops guessing after ten tries', async () => {
    const guess = () => call(routes.account, { do: 'signin', email: 'ana@example.com', password: 'guess guess guess' }, undefined, { 'x-real-ip': '6.6.6.6' })
    for (let i = 0; i < 10; i++) expect((await guess()).status).toBe(401)
    expect((await guess()).status).toBe(429)
  }, 20_000)
  it('ends every other sign-in when the password is reset, and needs the code for it', async () => {
    const me = await join('Forgot')
    expect((await call(routes.account, { do: 'reset', email: 'forgot@example.com', password: 'a brand new password' }, me)).status).toBe(403)
    expect((await call(routes.account, { do: 'reset', email: 'forgot@example.com', password: 'a brand new password', code: 'test code only here' })).status).toBe(200)
    expect((await call(routes.sync, { since: 0, entries: [], days: [] }, me)).status).toBe(401)
    expect((await call(routes.account, { do: 'signin', email: 'forgot@example.com', password: PASSWORD })).status).toBe(401)
  })
  it('changes the password only with the old one, and signs out other phones', async () => {
    const me = await join('Changer')
    const other = await call(routes.account, { do: 'signin', email: 'changer@example.com', password: PASSWORD })
    const second = { id: me.id, cookie: other.headers.get('set-cookie')!.split(';')[0] }
    expect((await call(routes.account, { do: 'change', old: 'wrong wrong', password: 'another password' }, me)).status).toBe(403)
    expect((await call(routes.account, { do: 'change', old: PASSWORD, password: 'short' }, me)).status).toBe(400)
    expect((await call(routes.account, { do: 'change', old: PASSWORD, password: 'another password' })).status).toBe(401)
    const done = await call(routes.account, { do: 'change', old: PASSWORD, password: 'another password' }, me)
    expect(done.status).toBe(200)
    expect((await call(routes.sync, { since: 0, entries: [], days: [] }, second)).status).toBe(401)
    expect((await call(routes.sync, { since: 0, entries: [], days: [] }, { id: me.id, cookie: done.headers.get('set-cookie')!.split(';')[0] })).status).toBe(200)
    expect((await call(routes.account, { do: 'signin', email: 'changer@example.com', password: PASSWORD })).status).toBe(401)
  })
  it('refuses other sites, signed-out phones and nonsense', async () => {
    const me = await join('Strict')
    expect((await call(routes.sync, { since: 0, entries: [], days: [] }, me, { 'sec-fetch-site': 'cross-site' })).status).toBe(403)
    expect((await call(routes.sync, { since: 0, entries: [], days: [] })).status).toBe(401)
    await call(routes.account, { do: 'signout' }, me)
    expect((await call(routes.sync, { since: 0, entries: [], days: [] }, me)).status).toBe(401)
    const again = await join('Strict2')
    for (const bad of [{}, { since: -1, entries: [], days: [] }, { since: 0, entries: Array(101).fill(entry('aaaaaaaa')), days: [] }]) expect((await call(routes.sync, bad, again)).status).toBe(400)
    expect((await call(routes.sync, { since: 0, entries: [{ id: 'x' }], days: [] }, again)).status).toBe(422)
  })
})

describe('keeping diaries apart', () => {
  it('never shows or changes another account, even with the same entry id', async () => {
    const [ana, ben] = [await join('Apart A'), await join('Apart B')]
    await sync(ana, 0, [entry('same-id-1', { text: 'Private to A' })], [day()])
    expect((await sync(ben)).entries).toEqual([])
    await sync(ben, 0, [entry('same-id-1', { text: 'From B', updatedAt: '2026-12-26T10:00:00.000Z' })])
    expect((await sync(ana)).entries[0].text).toBe('Private to A')
    // B's cookie with A's id, and the other way around.
    expect((await call(routes.sync, { since: 0, entries: [], days: [] }, { id: ana.id, cookie: ben.cookie })).status).toBe(401)
    expect((await call(routes.sync, { since: 0, entries: [], days: [] }, { id: ana.id, cookie: ben.cookie.replace(ben.id, ana.id) })).status).toBe(401)
  })
  it('removes one account completely and leaves the rest', async () => {
    const [gone, stays] = [await join('Gone'), await join('Stays')]
    await sync(gone, 0, [entry('gone-entry')], [day()])
    await sync(stays, 0, [entry('stay-entry')], [day()])
    expect((await call(routes.account, { do: 'remove' }, gone)).status).toBe(200)
    const [left] = await db(['select count(*)::int as n from entries where account_id = $1', [gone.id]])
    expect(left[0].n).toBe(0)
    expect((await sync(stays)).entries).toHaveLength(1)
  })
})

describe('copying the diary', () => {
  it('gives back exactly what was sent, with feelings and odd letters', async () => {
    const me = await join('Same')
    const sent = entry('round-trip', { text: `Ñandú 😀 '); drop table entries; --\0`, feel: { weather: 'sunny', mood: 'proud', emotions: ['grateful'] }, seconds: 12.5, title: 'half \ud83d' })
    const got = await sync(me, 0, [sent], [day()])
    expect(got.entries).toEqual([{ ...sent, text: sent.text.replace('\0', ''), title: 'half \ufffd' }])
    expect(got.days).toEqual([day()])
    const drawn = { ...day('2026-12-25T11:00:00.000Z'), scene: { ...day().scene, own: { name: 'giraffe', shapes: ['c:M50 50 L60 60', 'k:O70 40 3 3'] } } }
    const again = await sync(me, got.since, [], [drawn])
    expect(again.days).toEqual([drawn])
    got.since = again.since
    expect(await sync(me, got.since)).toEqual({ entries: [], days: [], since: got.since, more: false, shared: [] })
  })
  it('lets the latest change win, whichever arrives first', async () => {
    const me = await join('Latest')
    await sync(me, 0, [entry('edit-both', { text: 'new', updatedAt: '2026-12-25T12:00:00.000Z' })])
    const got = await sync(me, 0, [entry('edit-both', { text: 'old', updatedAt: '2026-12-25T11:00:00.000Z' })])
    expect(got.entries[0].text).toBe('new')
  })
  it('erases the words of a deleted entry and its day, and keeps it deleted', async () => {
    const me = await join('Erase')
    await sync(me, 0, [entry('to-delete', { text: 'secret' })], [day()])
    const got = await sync(me, 0, [entry('to-delete', { text: 'secret', deleted: true, updatedAt: '2026-12-25T13:00:00.000Z' })])
    expect(got.entries).toMatchObject([{ deleted: true, text: '', title: '' }])
    expect(got.days).toEqual([])
    expect((await sync(me, 0, [entry('to-delete', { text: 'secret' })])).entries[0].deleted).toBe(true)
  })
  it('hands over a long diary in pages without missing anything', async () => {
    const me = await join('Long')
    for (let p = 0; p < 3; p++) await sync(me, 0, Array.from({ length: 90 }, (_, i) => entry(`long-${p}-${String(i).padStart(3, '0')}`)))
    const seen = new Set<string>()
    let since = 0
    let pages = 0
    for (let more = true; more; pages++) {
      const got = await sync(me, since)
      got.entries.forEach((e) => seen.add(e.id))
      ;({ since, more } = got)
    }
    expect([seen.size, pages]).toEqual([270, 3])
  })
})
