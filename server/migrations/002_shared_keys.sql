-- A new table of its own. Nothing that already exists is changed.
-- The key is locked with KEY_SECRET, which is not in the database, so a copy of this table is useless by itself.
create table shared_keys (
  service text primary key check (service in ('groqKey', 'googleKey', 'nvidiaKey')),
  account_id uuid not null,
  locked text not null,
  ending text not null check (char_length(ending) = 4),
  shared_at timestamptz not null default now()
);
