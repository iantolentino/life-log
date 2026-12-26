import { readDayRecord, readEntryRecord, type Batch, type DayRecord, type EntryRecord } from '../src/records.js'
import type { Db, Row } from './db.js'

const PAGE = 100
const MAX_ANSWER = 2_000_000
const time = (column: string) => `to_char(${column} at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`

/** Saves what the phone sends and returns everything after `since`. The latest change to an entry or a day wins. */
export async function exchange(db: Db, account: string, since: number, sent: Batch) {
  const [, , , , entryRows, dayRows] = await db(
    // One at a time for each account, so change numbers are handed out in the order they become visible.
    ['select pg_advisory_xact_lock(hashtextextended($1, 0))', [account]],
    [`insert into entries (account_id, id, day, kind, title, title_by_you, text, text_by_you, seconds, favorite, cut_short, feel, created_at, updated_at, deleted, version)
      select $1::uuid, x.id, x.day, x.kind, x.title, x."titleByYou", x.text, x."textByYou", x.seconds, x.favorite, x."cutShort", x.feel, x."createdAt", x."updatedAt", x.deleted, nextval('changes')
      from jsonb_to_recordset($2::jsonb) as x(id text, day date, kind text, title text, "titleByYou" boolean, text text, "textByYou" boolean, seconds real, favorite boolean, "cutShort" boolean, feel jsonb, "createdAt" timestamptz, "updatedAt" timestamptz, deleted boolean)
      on conflict (account_id, id) do update set day = excluded.day, kind = excluded.kind, title = excluded.title, title_by_you = excluded.title_by_you, text = excluded.text, text_by_you = excluded.text_by_you,
        seconds = excluded.seconds, favorite = excluded.favorite, cut_short = excluded.cut_short, feel = excluded.feel, updated_at = excluded.updated_at, deleted = excluded.deleted, version = excluded.version
      where entries.updated_at < excluded.updated_at`, [account, JSON.stringify(sent.entries)]],
    [`insert into days (account_id, day, scene, chosen, updated_at, version)
      select $1::uuid, x.day, x.scene, x.chosen, x."updatedAt", nextval('changes')
      from jsonb_to_recordset($2::jsonb) as x(day date, scene jsonb, chosen boolean, "updatedAt" timestamptz)
      on conflict (account_id, day) do update set scene = excluded.scene, chosen = excluded.chosen, updated_at = excluded.updated_at, version = excluded.version
      where days.updated_at < excluded.updated_at`, [account, JSON.stringify(sent.days)]],
    ['delete from days d where d.account_id = $1::uuid and not exists (select 1 from entries e where e.account_id = d.account_id and e.day = d.day and not e.deleted)', [account]],
    [`select id, day::text as day, kind, title, title_by_you as "titleByYou", text, text_by_you as "textByYou", seconds::float8 as seconds, favorite, cut_short as "cutShort", feel, deleted,
      ${time('created_at')} as "createdAt", ${time('updated_at')} as "updatedAt", version::float8 as version
      from entries where account_id = $1::uuid and version > $2 order by version limit ${PAGE + 1}`, [account, since]],
    [`select day::text as day, scene, chosen, ${time('updated_at')} as "updatedAt", version::float8 as version
      from days where account_id = $1::uuid and version > $2 order by version limit ${PAGE + 1}`, [account, since]],
  )
  // Both lists are cut at the same number, so nothing before it is skipped.
  const all = [...entryRows, ...dayRows].sort((a, b) => Number(a.version) - Number(b.version))
  const page: Row[] = []
  let size = 0
  for (const row of all) {
    size += 300 + String(row.text ?? '').length
    if (page.length && (page.length >= PAGE || size > MAX_ANSWER)) break
    page.push(row)
  }
  const read = <T>(rows: Row[], one: (row: unknown) => T | null) => rows.map(one).filter((x) => x !== null)
  return {
    entries: read<EntryRecord>(page.filter((r) => 'id' in r), readEntryRecord),
    days: read<DayRecord>(page.filter((r) => !('id' in r)), readDayRecord),
    since: Number(page.at(-1)?.version ?? since), more: page.length < all.length,
  }
}
