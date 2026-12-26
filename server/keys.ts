import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import type { KeyName, SharedKey } from '../src/types.js'
import type { Db } from './db.js'

const NAMES: KeyName[] = ['groqKey', 'googleKey', 'nvidiaKey']
export const isKeyName = (v: unknown): v is KeyName => NAMES.includes(v as KeyName)

const secret = () => {
  const bytes = Buffer.from(process.env.KEY_SECRET ?? '', 'base64')
  return bytes.length === 32 ? bytes : null
}
export const canLock = () => secret() !== null

/** The service name is sealed in too, so a locked key cannot be moved to another service. */
function lock(service: KeyName, key: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', secret()!, iv).setAAD(Buffer.from(service))
  const body = Buffer.concat([cipher.update(key, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), body].map((x) => x.toString('base64url')).join('.')
}
function unlock(service: KeyName, locked: string) {
  const [iv, tag, body] = locked.split('.').map((x) => Buffer.from(x, 'base64url'))
  const decipher = createDecipheriv('aes-256-gcm', secret()!, iv, { authTagLength: 16 }).setAAD(Buffer.from(service)).setAuthTag(tag)
  return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8')
}

/** What may be told to an account: which services are shared, never the key. Only the owner sees its last 4 letters. */
export async function listKeys(db: Db, account: string): Promise<SharedKey[]> {
  const [rows] = await db(['select service, account_id = $1::uuid as mine, ending from shared_keys order by service', [account]])
  return rows.map((r) => ({ service: r.service as KeyName, mine: r.mine === true, ending: r.mine ? String(r.ending) : null }))
}

/** One shared key for each service. Only the account that shares it can replace it. Returns false when someone else shares one. */
export async function shareKey(db: Db, account: string, service: KeyName, key: string) {
  const [rows] = await db([`insert into shared_keys (service, account_id, locked, ending) values ($1, $2::uuid, $3, $4)
    on conflict (service) do update set locked = excluded.locked, ending = excluded.ending, shared_at = now()
    where shared_keys.account_id = excluded.account_id returning service`, [service, account, lock(service, key), key.slice(-4)]])
  return rows.length > 0
}
export const stopSharing = (db: Db, account: string, service: KeyName) => db(['delete from shared_keys where service = $1 and account_id = $2::uuid', [service, account]])

export async function keyFor(db: Db, service: KeyName) {
  if (!canLock()) return null
  const [rows] = await db(['select locked from shared_keys where service = $1', [service]])
  return rows.length ? unlock(service, String(rows[0].locked)) : null
}
