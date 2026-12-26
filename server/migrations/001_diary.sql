create table accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and char_length(email) between 3 and 254),
  password_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Only a fingerprint of each sign-in is kept, so a copy of this table cannot be used to sign in.
create table sessions (
  token_hash text primary key,
  account_id uuid not null references accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index sessions_account on sessions (account_id);

create table tries (
  bucket text primary key,
  count int not null,
  resets_at timestamptz not null
);

-- Every change takes the next number, so a phone can ask for "everything after number 120".
create sequence changes;

create table entries (
  account_id uuid not null references accounts (id) on delete cascade,
  id text not null,
  day date not null,
  kind text not null check (kind in ('voice', 'typed')),
  title text not null,
  title_by_you boolean not null,
  text text not null,
  text_by_you boolean not null,
  seconds real not null check (seconds >= 0),
  favorite boolean not null,
  cut_short boolean not null,
  feel jsonb,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  version bigint not null,
  primary key (account_id, id),
  check (not deleted or (text = '' and title = ''))
);

create index entries_version on entries (account_id, version);

create index entries_day on entries (account_id, day);

create table days (
  account_id uuid not null references accounts (id) on delete cascade,
  day date not null,
  scene jsonb not null,
  chosen boolean not null,
  updated_at timestamptz not null,
  version bigint not null,
  primary key (account_id, day)
);

create index days_version on days (account_id, version);
