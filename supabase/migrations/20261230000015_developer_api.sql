create table if not exists store.api_keys (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references store.stores(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  prefix text not null,
  key_hash text not null unique,
  scopes text[] not null default '{}',
  created_by uuid references store.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists api_keys_store_idx on store.api_keys (store_id) where revoked_at is null;

create table if not exists store.webhook_endpoints (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references store.stores(id) on delete cascade,
  url text not null check (url ~ '^https?://'),
  events text[] not null,
  secret text not null,
  is_active boolean not null default true,
  created_by uuid references store.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists webhook_endpoints_store_idx on store.webhook_endpoints (store_id) where is_active;

create table if not exists store.webhook_deliveries (
  id bigserial primary key,
  endpoint_id uuid not null references store.webhook_endpoints(id) on delete cascade,
  store_id uuid not null references store.stores(id) on delete cascade,
  event text not null,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'delivered', 'failed')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_status int,
  last_error text,
  created_at timestamptz not null default now(),
  delivered_at timestamptz
);
create index if not exists webhook_deliveries_due_idx on store.webhook_deliveries (next_attempt_at) where status = 'pending';
create index if not exists webhook_deliveries_endpoint_idx on store.webhook_deliveries (endpoint_id, created_at desc);

alter table store.api_keys enable row level security;
alter table store.webhook_endpoints enable row level security;
alter table store.webhook_deliveries enable row level security;
