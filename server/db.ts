import { neon } from '@neondatabase/serverless'

export type Row = Record<string, unknown>
export type Statement = [sql: string, values?: unknown[]]
/** Runs a list of statements as one step: all of them happen, or none. */
export type Db = (...list: Statement[]) => Promise<Row[][]>

let current: Db | null = null
/** Tests and the local preview use a throwaway database. */
export const useDb = (db: Db) => void (current = db)

export const connect = (url: string): Db => {
  const sql = neon(url)
  return async (...list) => (await sql.transaction(list.map(([text, values]) => sql.query(text, values ?? [])), { fetchOptions: { signal: AbortSignal.timeout(12_000) } })) as Row[][]
}

export function database(): Db | null {
  if (!current && process.env.DATABASE_URL) current = connect(process.env.DATABASE_URL)
  return current
}
