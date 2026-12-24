create schema if not exists store;
create schema if not exists extensions;
set search_path to store, public, extensions;

do $$
declare
  t text;
begin
  foreach t in array array[
    'customer_groups', 'profiles', 'categories', 'collections', 'products', 'product_images',
    'product_collections', 'product_variants', 'inventory_movements', 'addresses', 'discounts',
    'carts', 'cart_items', 'wishlist_items', 'shipping_methods', 'tax_rates', 'orders', 'order_items',
    'order_events', 'payments', 'payment_webhook_events', 'refunds', 'reviews', 'notifications',
    'support_tickets', 'support_messages', 'store_settings', 'banners', 'email_templates',
    'email_outbox', 'analytics_events', 'audit_logs'
  ]
  loop
    execute format('alter table store.%I enable row level security', t);
    execute format('create policy %I on store.%I for all to authenticated using (store.is_staff()) with check (store.is_staff())', t || '_staff_all', t);
  end loop;
end;
$$;

create policy categories_public_read on store.categories for select to anon, authenticated using (is_active);
create policy collections_public_read on store.collections for select to anon, authenticated using (is_active);
create policy products_public_read on store.products for select to anon, authenticated using (status = 'active');
create policy product_images_public_read on store.product_images for select to anon, authenticated
  using (exists (select 1 from store.products p where p.id = product_id and p.status = 'active'));
create policy product_variants_public_read on store.product_variants for select to anon, authenticated
  using (is_active and exists (select 1 from store.products p where p.id = product_id and p.status = 'active'));
create policy product_collections_public_read on store.product_collections for select to anon, authenticated
  using (exists (select 1 from store.products p where p.id = product_id and p.status = 'active'));
create policy shipping_methods_public_read on store.shipping_methods for select to anon, authenticated using (is_active);
create policy banners_public_read on store.banners for select to anon, authenticated
  using (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
create policy store_settings_public_read on store.store_settings for select to anon, authenticated using (is_public);
create policy reviews_public_read on store.reviews for select to anon, authenticated using (status = 'approved' or user_id = auth.uid());

create policy profiles_self_read on store.profiles for select to authenticated using (id = auth.uid());
create policy profiles_self_update on store.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy addresses_owner on store.addresses for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy wishlist_owner on store.wishlist_items for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy carts_owner on store.carts for select to authenticated using (user_id = auth.uid());
create policy cart_items_owner on store.cart_items for select to authenticated
  using (exists (select 1 from store.carts c where c.id = cart_id and c.user_id = auth.uid()));

create policy orders_owner_read on store.orders for select to authenticated using (user_id = auth.uid());
create policy order_items_owner_read on store.order_items for select to authenticated
  using (exists (select 1 from store.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy order_events_owner_read on store.order_events for select to authenticated
  using (is_customer_visible and exists (select 1 from store.orders o where o.id = order_id and o.user_id = auth.uid()));

create policy reviews_owner_insert on store.reviews for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');

create policy notifications_owner on store.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_owner_update on store.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy support_tickets_owner_read on store.support_tickets for select to authenticated using (user_id = auth.uid());
create policy support_messages_owner_read on store.support_messages for select to authenticated
  using (exists (select 1 from store.support_tickets t where t.id = ticket_id and t.user_id = auth.uid()));

revoke all on store.email_outbox, store.audit_logs, store.payment_webhook_events, store.analytics_events from anon;
revoke execute on function store.handle_new_auth_user() from public, anon, authenticated;
