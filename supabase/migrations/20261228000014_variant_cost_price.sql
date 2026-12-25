alter table store.product_variants
  add column if not exists cost_price numeric(12,2);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'product_variants_cost_price_check') then
    alter table store.product_variants add constraint product_variants_cost_price_check check (cost_price is null or cost_price >= 0);
  end if;
end $$;
