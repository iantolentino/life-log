import { signedIn } from '../server/auth.js'
import { database } from '../server/db.js'
import { failed, fromThisApp, readJson, reply } from '../server/http.js'
import { canLock, isKeyName, listKeys, shareKey, stopSharing } from '../server/keys.js'

/** Shares an AI key with every account, or stops sharing it. The key goes in and never comes back out. */
export async function POST(request: Request): Promise<Response> {
  if (!fromThisApp(request)) return reply(403, { error: 'other-site' })
  const db = database()
  if (!db || !canLock()) return reply(503, { error: 'not-ready' })
  try {
    const me = await signedIn(db, request)
    if (!me) return reply(401, { error: 'signed-out' })
    const body = await readJson(request, 2000)
    if (!body || !isKeyName(body.service)) return reply(400, { error: 'bad-request' })
    if (body.do === 'stop') await stopSharing(db, me.account, body.service)
    else if (body.do === 'share') {
      if (typeof body.key !== 'string' || !/^[\x21-\x7e]{10,300}$/.test(body.key)) return reply(400, { error: 'bad-request' })
      if (!(await shareKey(db, me.account, body.service, body.key))) return reply(409, { error: 'already-shared' })
    } else return reply(400, { error: 'bad-request' })
    return reply(200, { shared: await listKeys(db, me.account) }, me.headers)
  } catch (error) {
    return failed('keys', error)
  }
}
