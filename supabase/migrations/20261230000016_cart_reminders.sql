alter table store.carts add column if not exists reminder_sent_at timestamptz;
create index if not exists carts_reminder_due_idx on store.carts (updated_at) where reminder_sent_at is null and user_id is not null;

insert into store.email_templates (key, name, subject, html) values
('cart_reminder', 'Items left in the bag', 'You left something in your bag at {{storeName}}', $h$<span class="pill">Still thinking?</span>
<h1>{{name}}, your bag is waiting.</h1>
<p class="lead">You left these in your bag at {{storeName}}. We have saved them for you, but stock can run out.</p>
{{{itemsTable}}}
<div class="btn-wrap"><a class="btn" href="{{cartUrl}}">Finish my order</a></div>
<p class="muted">You are getting this because you said yes to news from {{storeName}}. Change this any time in your account.</p>$h$)
on conflict (key) do update set name = excluded.name, subject = excluded.subject, html = excluded.html, updated_at = now();
