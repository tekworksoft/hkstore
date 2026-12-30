alter table store.product_variants add column if not exists barcode text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'product_variants_barcode_check') then
    alter table store.product_variants add constraint product_variants_barcode_check check (barcode is null or barcode ~ '^[A-Za-z0-9._/+-]{3,64}$');
  end if;
end $$;

create unique index if not exists product_variants_store_barcode_key on store.product_variants (store_id, lower(barcode)) where barcode is not null;
