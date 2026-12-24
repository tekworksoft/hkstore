create schema if not exists store;
create schema if not exists extensions;
set search_path to store, public, extensions;

create or replace function store.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'customer_groups', 'profiles', 'categories', 'collections', 'products', 'product_variants',
    'addresses', 'discounts', 'carts', 'shipping_methods', 'tax_rates', 'orders', 'payments',
    'reviews', 'support_tickets', 'banners'
  ]
  loop
    execute format('create trigger %I before update on store.%I for each row execute function store.touch_updated_at()', t || '_touch', t);
  end loop;
end;
$$;

create or replace function store.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = store, public, extensions
as $$
begin
  insert into store.profiles (id, email, full_name)
  values (new.id, new.email, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

create trigger store_on_auth_user_created
after insert or update of email on auth.users
for each row execute function store.handle_new_auth_user();

create or replace function store.current_role_name()
returns store.user_role
language sql
stable
security definer
set search_path = store, public, extensions
as $$
  select role from store.profiles where id = auth.uid() and status = 'active';
$$;

create or replace function store.is_staff()
returns boolean
language sql
stable
security definer
set search_path = store, public, extensions
as $$
  select coalesce(store.current_role_name() in ('staff', 'admin'), false);
$$;

create or replace function store.is_admin()
returns boolean
language sql
stable
security definer
set search_path = store, public, extensions
as $$
  select coalesce(store.current_role_name() = 'admin', false);
$$;

create or replace function store.refresh_product_rating()
returns trigger
language plpgsql
security definer
set search_path = store, public, extensions
as $$
declare
  target uuid := coalesce(new.product_id, old.product_id);
begin
  update store.products p
  set rating_avg = coalesce(s.avg, 0), rating_count = coalesce(s.cnt, 0)
  from (
    select round(avg(rating)::numeric, 2) as avg, count(*)::int as cnt
    from store.reviews where product_id = target and status = 'approved'
  ) s
  where p.id = target;
  return null;
end;
$$;

create trigger reviews_refresh_rating
after insert or update or delete on store.reviews
for each row execute function store.refresh_product_rating();

create or replace function store.guard_profile_privileges()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and auth.uid() = new.id and not store.is_admin() then
    new.role = old.role;
    new.status = old.status;
    new.group_id = old.group_id;
  end if;
  return new;
end;
$$;

create trigger profiles_guard_privileges
before update on store.profiles
for each row execute function store.guard_profile_privileges();
