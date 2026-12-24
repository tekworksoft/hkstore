alter table store.plans add column if not exists is_trial boolean not null default false;
alter table store.profiles add column if not exists max_stores int check (max_stores is null or max_stores >= 0);
alter table store.profiles add column if not exists trial_used_at timestamptz;

update store.plans set
  price = 1999, max_products = 100, max_staff = 1, custom_domain = false, sort_order = 2,
  description = 'For new sellers starting on WhatsApp, Instagram and Facebook.',
  features = array['Up to 100 products', 'Unlimited orders', 'Free storekholo.pk address', '1 team member', 'Order emails to you and your customers', 'Cash on delivery and bank transfer']
where name = 'Starter' and price = 2500;

update store.plans set
  price = 4499, max_products = 1000, max_staff = 3, custom_domain = true, sort_order = 3,
  description = 'For growing brands that want their own domain.',
  features = array['Up to 1,000 products', 'Unlimited orders', 'Connect your own domain with free SSL', '3 team members', 'Discount codes and sales reports', 'Customer groups and reviews']
where name = 'Business' and price = 6000;

insert into store.plans (name, description, price, currency, duration_days, max_products, max_staff, custom_domain, is_trial, features, sort_order) values
  ('Free trial', 'Try everything free for 14 days. No payment needed.', 0, 'PKR', 14, 10, 0, false, true,
    array['14 days free', 'Up to 10 products', 'Free storekholo.pk address', 'Order emails', 'Upgrade any time'], 1),
  ('Pro', 'For large catalogues and teams.', 8999, 'PKR', 30, 10000, 10, true, false,
    array['Up to 10,000 products', 'Unlimited orders', 'Own domain with free SSL', '10 team members', 'Everything in Business', 'Priority WhatsApp support'], 4)
on conflict (name) do nothing;

update store.profiles p set trial_used_at = coalesce(p.trial_used_at, s.created_at)
from store.stores s join store.plans pl on pl.id = s.plan_id
where s.owner_id = p.id and pl.is_trial;

insert into store.platform_settings (key, value) values
  ('limits', jsonb_build_object('maxStoresPerOwner', 3))
on conflict (key) do nothing;

insert into store.email_templates (key, name, subject, html) values
('team_added', 'Store owner: team member added', 'You were added to the {{storeName}} team', $h$<span class="pill">Team</span>
<h1>Welcome to the team, {{name}}!</h1>
<p class="lead">{{addedBy}} added you to <strong>{{storeName}}</strong> as a <strong>{{roleLabel}}</strong>.</p>
<p>Sign in with this email address to manage orders, products and customers.</p>
<div class="btn-wrap"><a class="btn" href="{{dashboardUrl}}">Open the dashboard</a></div>$h$)
on conflict (key) do update set name = excluded.name, subject = excluded.subject, html = excluded.html, updated_at = now();
