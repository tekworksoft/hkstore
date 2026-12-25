alter table store.orders
  add column if not exists payment_method text,
  add column if not exists receipt_path text,
  add column if not exists receipt_reference text,
  add column if not exists receipt_status text not null default 'none',
  add column if not exists receipt_note text,
  add column if not exists receipt_uploaded_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'orders_receipt_status_check') then
    alter table store.orders add constraint orders_receipt_status_check check (receipt_status in ('none', 'submitted', 'approved', 'rejected'));
  end if;
end $$;

create index if not exists orders_receipt_submitted_idx on store.orders (store_id) where receipt_status = 'submitted';
