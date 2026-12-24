insert into store.plans (name, description, price, currency, duration_days, max_products, max_staff, custom_domain, is_trial, features, sort_order)
select p.name || ' yearly', p.description, round(p.price * 10), p.currency, 365, p.max_products, p.max_staff, p.custom_domain, false,
  array['2 months free'] || p.features, p.sort_order + 10
from store.plans p
where p.name in ('Starter', 'Business', 'Pro') and p.is_active and not p.is_trial and p.duration_days between 28 and 31
on conflict (name) do nothing;
