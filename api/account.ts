import { codeFits, endSession, hashPassword, noCookie, passwordFits, signedIn, startSession, tooMany } from '../server/auth.js'
import { database, type Db } from '../server/db.js'
import { failed, fromThisApp, readJson, reply } from '../server/http.js'

const maxAccounts = () => Number(process.env.MAX_ACCOUNTS) || 20
const MIN_PASSWORD = 10

/** A new password signs out every phone, then signs this one in again. */
async function setPassword(db: Db, account: string, password: string) {
  await db(['update accounts set password_hash = $2, updated_at = now() where id = $1', [account, await hashPassword(password)]], ['delete from sessions where account_id = $1', [account]])
  return startSession(db, account)
}

/** One address for signing in and out. `do` says what is wanted. */
export async function POST(request: Request): Promise<Response> {
  if (!fromThisApp(request)) return reply(403, { error: 'other-site' })
  const body = await readJson(request, 10_000)
  if (!body) return reply(400, { error: 'bad-request' })
  const db = database()
  if (!db) return reply(503, { error: 'not-ready' })
  try {
    const me = await signedIn(db, request)
    if (body.do === 'status') return reply(200, { signedIn: me !== null }, me?.headers)
    if (body.do === 'signout') return reply(200, {}, await endSession(db, request))
    if (body.do === 'remove') {
      if (!me) return reply(401, { error: 'signed-out' })
      await db(['delete from shared_keys where account_id = $1::uuid', [me.account]], ['delete from accounts where id = $1', [me.account]])
      return reply(200, {}, noCookie(me.account))
    }

    const password = body.password
    if (typeof password !== 'string' || !password || password.length > 200) return reply(400, { error: 'bad-request' })

    if (body.do === 'change') {
      if (!me) return reply(401, { error: 'signed-out' })
      if (await tooMany(db, request, me.account)) return reply(429, { error: 'too-many' })
      const [[found]] = await db(['select password_hash from accounts where id = $1', [me.account]])
      if (typeof body.old !== 'string' || !(await passwordFits(body.old, found?.password_hash as string | undefined))) return reply(403, { error: 'wrong-old' })
      if (password.length < MIN_PASSWORD) return reply(400, { error: 'short-password' })
      return reply(200, {}, await setPassword(db, me.account, password))
    }

    if (body.do !== 'signin' && body.do !== 'create' && body.do !== 'reset') return reply(400, { error: 'bad-request' })
    const email = typeof body.email === 'string' ? body.email.normalize('NFKC').trim().toLowerCase() : ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return reply(400, { error: 'bad-email' })
    if (await tooMany(db, request, email)) return reply(429, { error: 'too-many' })

    if (body.do === 'signin') {
      const [[found]] = await db(['select id, password_hash from accounts where email = $1', [email]])
      if (!(await passwordFits(password, found?.password_hash as string | undefined))) return reply(401, { error: 'wrong' })
      return reply(200, { id: found.id, email }, await startSession(db, String(found.id)))
    }

    // The site is public, so new accounts need the setup code, or someone who is already signed in.
    if (!codeFits(body.code) && !(body.do === 'create' && me)) return reply(403, { error: 'wrong-code' })
    if (password.length < MIN_PASSWORD) return reply(400, { error: 'short-password' })
    if (body.do === 'create') {
      const [rows] = await db([`insert into accounts (email, password_hash) select $1, $2 where (select count(*) from accounts) < ${maxAccounts()} on conflict (email) do nothing returning id`, [email, await hashPassword(password)]])
      if (!rows.length) return reply(409, { error: 'email-taken' })
      return reply(200, { id: rows[0].id, email }, await startSession(db, String(rows[0].id)))
    }
    const [[found]] = await db(['select id from accounts where email = $1', [email]])
    if (!found) return reply(404, { error: 'no-account' })
    return reply(200, { id: found.id, email }, await setPassword(db, String(found.id), password))
  } catch (error) {
    return failed('account', error)
  }
}
