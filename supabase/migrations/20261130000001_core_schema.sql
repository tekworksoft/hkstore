create schema if not exists store;
create schema if not exists extensions;
set search_path to store, public, extensions;

create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create type store.user_role as enum ('customer', 'staff', 'admin');
create type store.account_status as enum ('active', 'suspended');
create type store.product_status as enum ('draft', 'active', 'archived');
create type store.discount_type as enum ('percentage', 'fixed', 'free_shipping');
create type store.order_status as enum ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded', 'partially_refunded');
create type store.payment_status as enum ('unpaid', 'pending', 'paid', 'failed', 'refunded', 'partially_refunded');
create type store.fulfillment_status as enum ('unfulfilled', 'packed', 'shipped', 'delivered', 'returned');
create type store.review_status as enum ('pending', 'approved', 'rejected');
create type store.ticket_status as enum ('open', 'pending', 'closed');
create type store.email_status as enum ('queued', 'sending', 'sent', 'failed');

create or replace function store.tags_to_text(tags text[])
returns text
language sql
immutable
parallel safe
as $$ select coalesce(array_to_string(tags, ' '), '') $$;

create table store.customer_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table store.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email citext not null unique,
  full_name text,
  phone text,
  role store.user_role not null default 'customer',
  status store.account_status not null default 'active',
  group_id uuid references store.customer_groups(id) on delete set null,
  marketing_opt_in boolean not null default false,
  welcomed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_role_idx on store.profiles(role);
create index profiles_group_idx on store.profiles(group_id);

create table store.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references store.categories(id) on delete set null,
  name text not null,
  slug text not null unique,
  description text,
  image_url text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  seo_title text,
  seo_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index categories_parent_idx on store.categories(parent_id);

create table store.collections (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text,
  image_url text,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 0,
  seo_title text,
  seo_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table store.products (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text not null default '',
  status store.product_status not null default 'draft',
  category_id uuid references store.categories(id) on delete set null,
  brand text,
  price numeric(12,2) not null check (price >= 0),
  compare_at_price numeric(12,2) check (compare_at_price is null or compare_at_price >= 0),
  is_featured boolean not null default false,
  is_bestseller boolean not null default false,
  tags text[] not null default '{}',
  option_names text[] not null default '{}',
  seo_title text,
  seo_description text,
  rating_avg numeric(3,2) not null default 0,
  rating_count int not null default 0,
  sales_count int not null default 0,
  published_at timestamptz,
  search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(brand, '')), 'B') ||
    setweight(to_tsvector('simple', store.tags_to_text(tags)), 'B') ||
    setweight(to_tsvector('simple', coalesce(description, '')), 'C')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_status_idx on store.products(status, created_at desc);
create index products_category_idx on store.products(category_id) where status = 'active';
create index products_price_idx on store.products(price) where status = 'active';
create index products_featured_idx on store.products(is_featured) where status = 'active' and is_featured;
create index products_sales_idx on store.products(sales_count desc) where status = 'active';
create index products_search_idx on store.products using gin(search);
create index products_title_trgm_idx on store.products using gin(title gin_trgm_ops);
create index products_tags_idx on store.products using gin(tags);

create table store.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references store.products(id) on delete cascade,
  url text not null,
  storage_path text,
  alt text,
  width int,
  height int,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index product_images_product_idx on store.product_images(product_id, sort_order);

create table store.product_collections (
  product_id uuid not null references store.products(id) on delete cascade,
  collection_id uuid not null references store.collections(id) on delete cascade,
  sort_order int not null default 0,
  primary key (product_id, collection_id)
);
create index product_collections_collection_idx on store.product_collections(collection_id, sort_order);

create table store.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references store.products(id) on delete cascade,
  sku citext not null unique,
  title text not null default 'Default',
  options jsonb not null default '{}'::jsonb,
  price numeric(12,2) check (price is null or price >= 0),
  compare_at_price numeric(12,2),
  stock int not null default 0 check (stock >= 0),
  low_stock_threshold int not null default 5,
  weight_grams int not null default 0,
  position int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index product_variants_product_idx on store.product_variants(product_id, position);
create index product_variants_low_stock_idx on store.product_variants(stock) where is_active;

create table store.inventory_movements (
  id bigserial primary key,
  variant_id uuid not null references store.product_variants(id) on delete cascade,
  delta int not null,
  stock_after int not null,
  reason text not null,
  reference text,
  actor_id uuid references store.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index inventory_movements_variant_idx on store.inventory_movements(variant_id, created_at desc);

create table store.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references store.profiles(id) on delete cascade,
  label text,
  full_name text not null,
  line1 text not null,
  line2 text,
  city text not null,
  region text,
  postal_code text,
  country char(2) not null,
  phone text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index addresses_user_idx on store.addresses(user_id);
create unique index addresses_one_default_idx on store.addresses(user_id) where is_default;

create table store.discounts (
  id uuid primary key default gen_random_uuid(),
  code citext not null unique,
  description text,
  type store.discount_type not null,
  value numeric(12,2) not null default 0 check (value >= 0),
  min_subtotal numeric(12,2) not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit int,
  usage_count int not null default 0,
  per_customer_limit int,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (type <> 'percentage' or value <= 100)
);

create table store.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references store.profiles(id) on delete cascade,
  token text unique,
  discount_code citext,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (user_id is not null or token is not null)
);
create index carts_updated_idx on store.carts(updated_at);

create table store.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references store.carts(id) on delete cascade,
  variant_id uuid not null references store.product_variants(id) on delete cascade,
  quantity int not null check (quantity > 0 and quantity <= 99),
  created_at timestamptz not null default now(),
  unique (cart_id, variant_id)
);

create table store.wishlist_items (
  user_id uuid not null references store.profiles(id) on delete cascade,
  product_id uuid not null references store.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table store.shipping_methods (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  rate numeric(12,2) not null default 0 check (rate >= 0),
  free_over numeric(12,2),
  min_days int not null default 1,
  max_days int not null default 7,
  countries text[] not null default '{}',
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table store.tax_rates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  country char(2) not null,
  region text,
  rate numeric(6,4) not null check (rate >= 0 and rate < 1),
  applies_to_shipping boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index tax_rates_region_idx on store.tax_rates(country, coalesce(region, ''));

create sequence store.order_number_seq start 100001;

create table store.orders (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('store.order_number_seq'),
  user_id uuid references store.profiles(id) on delete set null,
  email citext not null,
  status store.order_status not null default 'pending',
  payment_status store.payment_status not null default 'unpaid',
  fulfillment_status store.fulfillment_status not null default 'unfulfilled',
  currency char(3) not null,
  subtotal numeric(12,2) not null,
  discount_total numeric(12,2) not null default 0,
  shipping_total numeric(12,2) not null default 0,
  tax_total numeric(12,2) not null default 0,
  total numeric(12,2) not null,
  refunded_total numeric(12,2) not null default 0,
  discount_id uuid references store.discounts(id) on delete set null,
  discount_code citext,
  shipping_method_id uuid references store.shipping_methods(id) on delete set null,
  shipping_method_name text,
  shipping_address jsonb not null,
  billing_address jsonb,
  payment_provider text not null,
  carrier text,
  tracking_number text,
  tracking_url text,
  notes text,
  access_token text not null default encode(gen_random_bytes(24), 'hex'),
  placed_at timestamptz not null default now(),
  paid_at timestamptz,
  shipped_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_user_idx on store.orders(user_id, created_at desc);
create index orders_status_idx on store.orders(status, created_at desc);
create index orders_payment_status_idx on store.orders(payment_status);
create index orders_created_idx on store.orders(created_at desc);
create index orders_email_idx on store.orders(email);

create table store.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references store.orders(id) on delete cascade,
  product_id uuid references store.products(id) on delete set null,
  variant_id uuid references store.product_variants(id) on delete set null,
  title text not null,
  variant_title text,
  sku text,
  image_url text,
  unit_price numeric(12,2) not null,
  quantity int not null check (quantity > 0),
  total numeric(12,2) not null
);
create index order_items_order_idx on store.order_items(order_id);
create index order_items_product_idx on store.order_items(product_id);

create table store.order_events (
  id bigserial primary key,
  order_id uuid not null references store.orders(id) on delete cascade,
  type text not null,
  message text not null,
  is_customer_visible boolean not null default true,
  actor_id uuid references store.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index order_events_order_idx on store.order_events(order_id, created_at);

create table store.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references store.orders(id) on delete cascade,
  provider text not null,
  provider_reference text,
  amount numeric(12,2) not null,
  currency char(3) not null,
  status store.payment_status not null default 'pending',
  failure_reason text,
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_order_idx on store.payments(order_id);
create unique index payments_provider_ref_idx on store.payments(provider, provider_reference) where provider_reference is not null;

create table store.payment_webhook_events (
  provider text not null,
  event_id text not null,
  type text not null,
  received_at timestamptz not null default now(),
  primary key (provider, event_id)
);

create table store.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references store.orders(id) on delete cascade,
  payment_id uuid references store.payments(id) on delete set null,
  amount numeric(12,2) not null check (amount > 0),
  reason text,
  status text not null default 'succeeded',
  provider_reference text,
  restocked boolean not null default false,
  actor_id uuid references store.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index refunds_order_idx on store.refunds(order_id);

create table store.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references store.products(id) on delete cascade,
  user_id uuid not null references store.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  title text,
  body text,
  is_verified_purchase boolean not null default false,
  status store.review_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, user_id)
);
create index reviews_product_idx on store.reviews(product_id, status, created_at desc);

create table store.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references store.profiles(id) on delete cascade,
  audience text not null default 'customer' check (audience in ('customer', 'admin')),
  type text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on store.notifications(user_id, created_at desc);
create index notifications_audience_idx on store.notifications(audience, created_at desc);

create table store.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references store.profiles(id) on delete set null,
  order_id uuid references store.orders(id) on delete set null,
  name text not null,
  email citext not null,
  subject text not null,
  status store.ticket_status not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index support_tickets_status_idx on store.support_tickets(status, created_at desc);

create table store.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references store.support_tickets(id) on delete cascade,
  author_id uuid references store.profiles(id) on delete set null,
  is_staff boolean not null default false,
  body text not null,
  created_at timestamptz not null default now()
);
create index support_messages_ticket_idx on store.support_messages(ticket_id, created_at);

create table store.store_settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default true,
  updated_at timestamptz not null default now()
);

create table store.banners (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text,
  image_url text,
  link_url text,
  cta_label text,
  placement text not null default 'home_hero',
  theme text not null default 'dark',
  sort_order int not null default 0,
  is_active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index banners_placement_idx on store.banners(placement, sort_order) where is_active;

create table store.email_templates (
  key text primary key,
  name text not null,
  subject text not null,
  html text not null,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table store.email_outbox (
  id uuid primary key default gen_random_uuid(),
  to_email citext not null,
  to_name text,
  template_key text not null,
  payload jsonb not null default '{}'::jsonb,
  status store.email_status not null default 'queued',
  attempts int not null default 0,
  last_error text,
  provider_message_id text,
  send_after timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index email_outbox_pending_idx on store.email_outbox(send_after) where status in ('queued', 'failed');

create table store.analytics_events (
  id bigserial primary key,
  session_id text not null,
  user_id uuid references store.profiles(id) on delete set null,
  type text not null check (type in ('page_view', 'product_view', 'add_to_cart', 'checkout_start', 'purchase')),
  product_id uuid references store.products(id) on delete set null,
  created_at timestamptz not null default now()
);
create index analytics_events_type_idx on store.analytics_events(type, created_at desc);

create table store.audit_logs (
  id bigserial primary key,
  actor_id uuid references store.profiles(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  data jsonb,
  ip inet,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on store.audit_logs(created_at desc);
create index audit_logs_entity_idx on store.audit_logs(entity, entity_id);
