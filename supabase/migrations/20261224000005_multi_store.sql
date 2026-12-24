set search_path to store, public, extensions;

create type store.store_status as enum ('pending_payment', 'pending_review', 'active', 'suspended', 'cancelled');
create type store.member_role as enum ('owner', 'staff');
create type store.domain_status as enum ('none', 'pending', 'verified', 'active', 'failed');
create type store.subscription_payment_status as enum ('submitted', 'approved', 'rejected');

create table store.plans (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  price numeric(12,2) not null default 0 check (price >= 0),
  currency char(3) not null default 'PKR',
  duration_days int not null default 30 check (duration_days > 0),
  max_products int check (max_products is null or max_products > 0),
  max_staff int check (max_staff is null or max_staff >= 0),
  custom_domain boolean not null default true,
  features text[] not null default '{}',
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table store.stores (
  id uuid primary key default gen_random_uuid(),
  slug citext not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  name text not null,
  owner_id uuid references store.profiles(id) on delete set null,
  status store.store_status not null default 'pending_payment',
  plan_id uuid references store.plans(id) on delete set null,
  currency char(3) not null default 'PKR',
  current_period_end timestamptz,
  custom_domain citext unique,
  domain_status store.domain_status not null default 'none',
  domain_checked_at timestamptz,
  domain_provider_id text,
  suspended_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index stores_owner_idx on store.stores(owner_id);
create index stores_status_idx on store.stores(status);

create table store.store_members (
  store_id uuid not null references store.stores(id) on delete cascade,
  user_id uuid not null references store.profiles(id) on delete cascade,
  role store.member_role not null default 'staff',
  created_at timestamptz not null default now(),
  primary key (store_id, user_id)
);
create index store_members_user_idx on store.store_members(user_id);

create table store.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references store.stores(id) on delete cascade,
  plan_id uuid references store.plans(id) on delete set null,
  submitted_by uuid references store.profiles(id) on delete set null,
  amount numeric(12,2) not null check (amount >= 0),
  currency char(3) not null,
  method text not null,
  reference text,
  receipt_path text,
  status store.subscription_payment_status not null default 'submitted',
  review_note text,
  reviewed_by uuid references store.profiles(id) on delete set null,
  reviewed_at timestamptz,
  period_start timestamptz,
  period_end timestamptz,
  created_at timestamptz not null default now()
);
create index subscription_payments_store_idx on store.subscription_payments(store_id, created_at desc);
create index subscription_payments_status_idx on store.subscription_payments(status, created_at desc);

create table store.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table store.profiles add column platform_role text not null default 'user' check (platform_role in ('user', 'super_admin'));

insert into store.plans (name, description, price, currency, duration_days, max_products, max_staff, features, sort_order) values
  ('Starter', 'Everything you need to start selling online.', 2500, 'PKR', 30, 100, 1, array['Up to 100 products', 'Unlimited orders', 'Free subdomain', 'Connect your own domain', 'Cash on delivery'], 1),
  ('Business', 'For growing stores with a team.', 6000, 'PKR', 30, 2000, 5, array['Up to 2,000 products', 'Unlimited orders', 'Own domain with free SSL', '5 staff accounts', 'Discount codes and reports'], 2)
on conflict (name) do nothing;

insert into store.platform_settings (key, value) values
  ('payment_methods', jsonb_build_object('instructions', 'Send the plan amount to one of the accounts below, then upload a screenshot of the receipt. Your store is activated once we verify the payment, usually within a few hours.', 'methods', jsonb_build_array(
    jsonb_build_object('id', 'bank', 'type', 'bank', 'title', 'Bank transfer', 'accountName', 'Account title', 'accountNumber', '0000000000000', 'iban', 'PK00XXXX0000000000000000', 'bank', 'Bank name', 'qrUrl', ''),
    jsonb_build_object('id', 'easypaisa', 'type', 'easypaisa', 'title', 'Easypaisa', 'accountName', 'Account title', 'accountNumber', '03XX-XXXXXXX', 'qrUrl', ''),
    jsonb_build_object('id', 'jazzcash', 'type', 'jazzcash', 'title', 'JazzCash', 'accountName', 'Account title', 'accountNumber', '03XX-XXXXXXX', 'qrUrl', '')
  ))),
  ('platform', jsonb_build_object('name', 'HK Store', 'tagline', 'Launch your online store in minutes.', 'supportEmail', 'support@hkstore.men', 'graceDays', 3))
on conflict (key) do nothing;

insert into store.stores (slug, name, status, currency, current_period_end)
values ('halkon', 'Halkon', 'active', 'USD', now() + interval '100 years')
on conflict (slug) do nothing;

do $$
declare
  default_store uuid := (select id from store.stores where slug = 'halkon');
  t text;
begin
  foreach t in array array[
    'categories', 'collections', 'products', 'product_variants', 'discounts', 'carts', 'wishlist_items',
    'shipping_methods', 'tax_rates', 'orders', 'reviews', 'support_tickets', 'store_settings', 'banners',
    'customer_groups', 'analytics_events'
  ]
  loop
    execute format('alter table store.%I add column if not exists store_id uuid references store.stores(id) on delete cascade', t);
    execute format('update store.%I set store_id = $1 where store_id is null', t) using default_store;
    execute format('alter table store.%I alter column store_id set not null', t);
    execute format('create index if not exists %I on store.%I(store_id)', t || '_store_idx', t);
  end loop;
  foreach t in array array['notifications', 'email_outbox', 'audit_logs']
  loop
    execute format('alter table store.%I add column if not exists store_id uuid references store.stores(id) on delete cascade', t);
    execute format('update store.%I set store_id = $1 where store_id is null', t) using default_store;
    execute format('create index if not exists %I on store.%I(store_id)', t || '_store_idx', t);
  end loop;
end;
$$;

alter table store.categories drop constraint categories_slug_key, add constraint categories_store_slug_key unique (store_id, slug);
alter table store.collections drop constraint collections_slug_key, add constraint collections_store_slug_key unique (store_id, slug);
alter table store.products drop constraint products_slug_key, add constraint products_store_slug_key unique (store_id, slug);
alter table store.product_variants drop constraint product_variants_sku_key, add constraint product_variants_store_sku_key unique (store_id, sku);
alter table store.discounts drop constraint discounts_code_key, add constraint discounts_store_code_key unique (store_id, code);
alter table store.customer_groups drop constraint customer_groups_name_key, add constraint customer_groups_store_name_key unique (store_id, name);
alter table store.carts drop constraint carts_user_id_key, add constraint carts_store_user_key unique (store_id, user_id);
drop index store.tax_rates_region_idx;
create unique index tax_rates_region_idx on store.tax_rates(store_id, country, coalesce(region, ''));
alter table store.store_settings drop constraint store_settings_pkey, add primary key (store_id, key);

create table store.store_customers (
  store_id uuid not null references store.stores(id) on delete cascade,
  user_id uuid not null references store.profiles(id) on delete cascade,
  group_id uuid references store.customer_groups(id) on delete set null,
  status store.account_status not null default 'active',
  created_at timestamptz not null default now(),
  primary key (store_id, user_id)
);
create index store_customers_user_idx on store.store_customers(user_id);

insert into store.store_members (store_id, user_id, role)
select (select id from store.stores where slug = 'halkon'), id, case when role = 'admin' then 'owner'::store.member_role else 'staff'::store.member_role end
from store.profiles where role in ('admin', 'staff')
on conflict do nothing;

insert into store.store_customers (store_id, user_id, group_id, status)
select (select id from store.stores where slug = 'halkon'), id, group_id, status from store.profiles
on conflict do nothing;

update store.stores set owner_id = (select user_id from store.store_members m where m.store_id = stores.id and m.role = 'owner' order by created_at limit 1) where slug = 'halkon';

drop trigger if exists profiles_guard_privileges on store.profiles;
drop function if exists store.guard_profile_privileges();

create or replace function store.guard_profile_privileges()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and auth.uid() = new.id and not store.is_admin() then
    new.platform_role = old.platform_role;
    new.status = old.status;
  end if;
  return new;
end;
$$;

create or replace function store.current_role_name()
returns store.user_role
language sql
stable
security definer
set search_path = store, public, extensions
as $$
  select case when platform_role = 'super_admin' then 'admin'::store.user_role else 'customer'::store.user_role end
  from store.profiles where id = auth.uid() and status = 'active';
$$;

alter table store.profiles drop column role, drop column group_id;

create trigger profiles_guard_privileges
before update on store.profiles
for each row execute function store.guard_profile_privileges();

do $$
declare
  t text;
begin
  foreach t in array array['plans', 'stores']
  loop
    execute format('create trigger %I before update on store.%I for each row execute function store.touch_updated_at()', t || '_touch', t);
  end loop;
  foreach t in array array['plans', 'stores', 'store_members', 'store_customers', 'subscription_payments', 'platform_settings']
  loop
    execute format('alter table store.%I enable row level security', t);
    execute format('create policy %I on store.%I for all to authenticated using (store.is_staff()) with check (store.is_staff())', t || '_staff_all', t);
  end loop;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-receipts', 'payment-receipts', false, 8388608, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false;

insert into store.email_templates (key, name, subject, html) values
('platform_payment_submitted', 'Platform: payment submitted', 'Payment receipt from {{storeName}}', '<h1>New payment to verify</h1><p><strong>{{storeName}}</strong> ({{storeSlug}}) submitted {{amount}} via {{method}} for the {{planName}} plan.</p><p>Reference: {{reference}}</p><p><a class="btn" href="{{reviewUrl}}">Review payment</a></p>'),
('platform_payment_approved', 'Platform: payment approved', 'Your store {{storeName}} is active', '<h1>Payment confirmed.</h1><p>Your {{planName}} plan for <strong>{{storeName}}</strong> is active until {{periodEnd}}.</p><p><a class="btn" href="{{dashboardUrl}}">Open your dashboard</a></p>'),
('platform_payment_rejected', 'Platform: payment rejected', 'We could not verify your payment for {{storeName}}', '<h1>Payment not verified.</h1><p>We could not verify the payment you submitted for <strong>{{storeName}}</strong>.</p><blockquote>{{note}}</blockquote><p><a class="btn" href="{{billingUrl}}">Submit a new receipt</a></p>'),
('platform_store_suspended', 'Platform: store suspended', '{{storeName}} has been suspended', '<h1>Your store is paused.</h1><p>{{reason}}</p><p><a class="btn" href="{{billingUrl}}">Renew your plan</a></p>'),
('platform_store_expiring', 'Platform: plan expiring', 'Your plan for {{storeName}} ends on {{periodEnd}}', '<h1>Your plan ends soon.</h1><p>Your {{planName}} plan for <strong>{{storeName}}</strong> ends on {{periodEnd}}. Renew now to keep your store online.</p><p><a class="btn" href="{{billingUrl}}">Renew plan</a></p>')
on conflict (key) do nothing;

alter table store.notifications drop constraint if exists notifications_audience_check;
alter table store.notifications add constraint notifications_audience_check check (audience in ('customer', 'admin', 'platform'));

alter table store.stores add column if not exists expiry_reminded_at timestamptz;
