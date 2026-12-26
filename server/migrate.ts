// Brings the database up to date. Vercel runs this on every live deploy: node server/migrate.ts
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Db, Statement } from './db.js'

export async function migrate(db: Db, folder: string) {
  await db(['create table if not exists migrations (name text primary key, done_at timestamptz not null default now())'])
  const [done] = await db(['select name from migrations'])
  for (const name of readdirSync(folder).sort()) {
    if (done.some((row) => row.name === name)) continue
    const parts = readFileSync(`${folder}/${name}`, 'utf8').split(/;\s*(?:\n|$)/).map((x) => x.trim()).filter(Boolean)
    await db(...parts.map((x): Statement => [x]), ['insert into migrations (name) values ($1)', [name]])
    console.log('Database updated:', name)
  }
}

if (process.argv[1]?.endsWith('migrate.ts')) {
  const url = process.env.DATABASE_URL
  if (!url || (process.env.VERCEL && process.env.VERCEL_ENV !== 'production')) console.log('Database step skipped.')
  else {
    const { neon } = await import('@neondatabase/serverless')
    const sql = neon(url)
    await migrate(async (...list) => (await sql.transaction(list.map(([text, values]) => sql.query(text, values ?? [])))) as never, fileURLToPath(new URL('./migrations', import.meta.url)))
  }
}
