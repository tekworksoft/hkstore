create schema if not exists store;
create schema if not exists extensions;
set search_path to store, public, extensions;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-media', 'product-media', true, 5242880, array['image/webp', 'image/jpeg', 'image/png', 'image/avif']),
  ('store-media', 'store-media', true, 5242880, array['image/webp', 'image/jpeg', 'image/png', 'image/avif', 'image/svg+xml'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy store_media_public_read on storage.objects for select to anon, authenticated
  using (bucket_id in ('product-media', 'store-media'));

create policy store_media_staff_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('product-media', 'store-media') and store.is_staff());

create policy store_media_staff_update on storage.objects for update to authenticated
  using (bucket_id in ('product-media', 'store-media') and store.is_staff())
  with check (bucket_id in ('product-media', 'store-media') and store.is_staff());

create policy store_media_staff_delete on storage.objects for delete to authenticated
  using (bucket_id in ('product-media', 'store-media') and store.is_staff());
