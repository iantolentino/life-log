import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { Db } from './db.js'

const DAYS = 180
const COST = { N: 2 ** 16, r: 8, p: 2, maxmem: 2 ** 27 }
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

const sha = (text: string) => createHash('sha256').update(text).digest('hex')
const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b)
const stretch = (password: string, salt: Buffer) =>
  new Promise<Buffer>((ok, no) => scrypt(password.normalize('NFKC'), salt, 32, COST, (error, key) => (error ? no(error) : ok(key))))

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `scrypt.${salt.toString('base64url')}.${(await stretch(password, salt)).toString('base64url')}`
}
/** A missing account takes as long as a wrong password, so nobody can find out which emails exist. */
export async function passwordFits(password: string, stored: string | undefined) {
  const [, salt = '', key = ''] = stored?.split('.') ?? []
  const made = await stretch(password, Buffer.from(salt || 'no such account', 'base64url'))
  return same(made, Buffer.from(key, 'base64url'))
}

/** The setup code is long and random, so a plain fingerprint of it is safe to keep. */
export const codeFits = (code: unknown) => {
  const wanted = process.env.SETUP_CODE_HASH
  return Boolean(wanted) && typeof code === 'string' && same(Buffer.from(sha(code.toUpperCase().replace(/[^A-Z0-9]/g, ''))), Buffer.from(wanted!))
}

/** Counts a try and says whether there were too many in the last 15 minutes. */
export async function tooMany(db: Db, request: Request, who: string) {
  const ip = request.headers.get('x-real-ip') ?? 'unknown'
  const count = `insert into tries (bucket, count, resets_at) values ($1, 1, now() + interval '15 minutes')
    on conflict (bucket) do update set count = tries.count + 1 returning count`
  const [, [a], [b]] = await db(['delete from tries where resets_at < now()'], [count, [`ip:${sha(ip)}`]], [count, [`who:${sha(who)}`]])
  return Number(a.count) > 10 || Number(b.count) > 30
}

// Each account has its own cookie, so several can stay signed in on one phone.
const cookieName = (account: string) => `__Host-kwento-${account}`
const cookie = (account: string, value: string, seconds: number) => `${cookieName(account)}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${seconds}`
export const noCookie = (account: string) => ({ 'Set-Cookie': cookie(account, '', 0) })

export async function startSession(db: Db, account: string) {
  const token = randomBytes(32).toString('base64url')
  await db(['delete from sessions where expires_at < now()'], ['insert into sessions (token_hash, account_id, expires_at) values ($1, $2, now() + make_interval(days => $3))', [sha(token), account, DAYS]])
  return { 'Set-Cookie': cookie(account, token, DAYS * 86_400) }
}

function readToken(request: Request) {
  const account = request.headers.get('x-account') ?? ''
  if (!UUID.test(account)) return null
  const found = (request.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${cookieName(account)}=`))
  const token = found?.slice(cookieName(account).length + 1)
  return token ? { account, token } : null
}

/** Who is asking? The one place that decides it. Everything else uses only the account id returned here. */
export async function signedIn(db: Db, request: Request): Promise<{ account: string; headers: Record<string, string> } | null> {
  const sent = readToken(request)
  if (!sent) return null
  const [rows] = await db(['select expires_at < now() + make_interval(days => $3) as aging from sessions where token_hash = $1 and account_id = $2 and expires_at > now()', [sha(sent.token), sent.account, DAYS - 30]])
  if (!rows.length) return null
  if (!rows[0].aging) return { account: sent.account, headers: {} }
  await db(['update sessions set expires_at = now() + make_interval(days => $2) where token_hash = $1', [sha(sent.token), DAYS]])
  return { account: sent.account, headers: { 'Set-Cookie': cookie(sent.account, sent.token, DAYS * 86_400) } }
}

export async function endSession(db: Db, request: Request) {
  const sent = readToken(request)
  if (sent) await db(['delete from sessions where token_hash = $1 and account_id = $2', [sha(sent.token), sent.account]])
  return sent ? noCookie(sent.account) : {}
}
