create table if not exists store.service_requests (
  id uuid primary key default gen_random_uuid(),
  store_id uuid references store.stores(id) on delete set null,
  user_id uuid references store.profiles(id) on delete set null,
  package_id text not null,
  package_name text not null,
  price text,
  contact_name text not null,
  phone text not null,
  email text,
  store_link text,
  message text,
  status text not null default 'new' check (status in ('new', 'contacted', 'in_progress', 'active', 'done', 'cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists service_requests_status_idx on store.service_requests(status, created_at desc);
create index if not exists service_requests_store_idx on store.service_requests(store_id, created_at desc);

alter table store.service_requests enable row level security;

drop trigger if exists service_requests_touch on store.service_requests;
create trigger service_requests_touch before update on store.service_requests for each row execute function store.touch_updated_at();

insert into store.platform_settings (key, value) values
  ('services', jsonb_build_object(
    'show', true,
    'title', 'Too busy? We will run your store for you',
    'text', 'Send us your products and photos on WhatsApp. Our team sets up and looks after your store so you can focus on your business.',
    'packages', jsonb_build_array(
      jsonb_build_object('id', 'setup', 'name', 'Store setup', 'price', 9999, 'period', 'one time', 'popular', false,
        'description', 'We build your store for you, ready to sell in 3 days.',
        'features', jsonb_build_array('Categories, branding and colours set up', 'Up to 50 products added with your photos', 'Delivery charges and payment details', 'Your own domain connected (domain fee extra)', 'A 30-minute call to show you how to run it')),
      jsonb_build_object('id', 'managed', 'name', 'Managed store', 'price', 14999, 'period', 'per month', 'popular', true,
        'description', 'We look after your store every month.',
        'features', jsonb_build_array('Everything in Store setup', 'Up to 100 product changes a month', 'New offers and banners every week', 'Order confirmations and stock updates', 'Monthly sales report', 'WhatsApp support, 6 days a week')),
      jsonb_build_object('id', 'full', 'name', 'Full service', 'price', 29999, 'period', 'per month', 'popular', false,
        'description', 'A dedicated manager runs your online store end to end.',
        'features', jsonb_build_array('Everything in Managed store', 'A dedicated store manager', 'Unlimited product changes', 'Customer calls to confirm cash-on-delivery orders', '8 social media posts a month', 'Product photo editing')),
      jsonb_build_object('id', 'domain', 'name', 'Domain connection', 'price', 2500, 'period', 'one time', 'popular', false,
        'description', 'We buy and connect your own .pk or .com domain.',
        'features', jsonb_build_array('We register the domain in your name', 'DNS and secure https set up for you', 'Domain fee charged at cost'))
    )
  ))
on conflict (key) do nothing;

insert into store.email_templates (key, name, subject, html) values
('platform_service_request', 'Platform: new service request', 'New request: {{packageName}} from {{contactName}}', $h$<span class="pill">Service request</span>
<h1>{{contactName}} wants {{packageName}}</h1>
<div class="panel"><p class="label">Phone / WhatsApp</p><p><strong>{{phone}}</strong></p><p class="label" style="margin-top:12px !important">Email</p><p>{{email}}</p><p class="label" style="margin-top:12px !important">Store</p><p>{{storeLink}}</p><p class="label" style="margin-top:12px !important">Price</p><p>{{price}}</p></div>
<blockquote>{{message}}</blockquote>
<div class="btn-wrap"><a class="btn" href="{{reviewUrl}}">Open service requests</a></div>$h$),
('service_request_received', 'Platform: service request received', 'We received your request for {{packageName}}', $h$<span class="pill">Request received</span>
<h1>Thank you, {{contactName}}!</h1>
<p class="lead">We received your request for <strong>{{packageName}}</strong> ({{price}}). Our team will call or WhatsApp you on <strong>{{phone}}</strong> within one working day.</p>
<p>Keep your product photos, prices and logo ready so we can start straight away.</p>$h$)
on conflict (key) do update set name = excluded.name, subject = excluded.subject, html = excluded.html, updated_at = now();
