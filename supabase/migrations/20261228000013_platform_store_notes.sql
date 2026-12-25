create table if not exists store.platform_store_notes (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references store.stores(id) on delete cascade,
  author_id uuid references store.profiles(id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists platform_store_notes_store_idx on store.platform_store_notes (store_id, created_at desc);

alter table store.platform_store_notes enable row level security;
