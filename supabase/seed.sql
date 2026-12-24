create schema if not exists store;
create schema if not exists extensions;
set search_path to store, public, extensions;

do $$
declare
  default_store uuid := (select id from store.stores where slug = 'halkon');
  t text;
begin
  foreach t in array array['store_settings', 'shipping_methods', 'tax_rates', 'discounts', 'categories', 'collections', 'products', 'product_variants', 'banners']
  loop
    execute format('alter table store.%I alter column store_id set default %L::uuid', t, default_store);
  end loop;
end;
$$;

insert into store.store_settings (key, value, is_public) values
('store', jsonb_build_object(
  'name', 'Halkon',
  'tagline', 'Made to be kept.',
  'email', 'hello@storekholo.pk',
  'supportEmail', 'support@storekholo.pk',
  'phone', '',
  'address', '',
  'currency', 'USD',
  'locale', 'en-US',
  'country', 'US',
  'social', jsonb_build_object('instagram', '', 'x', '', 'facebook', '')
), true),
('homepage', jsonb_build_object(
  'heroEyebrow', 'The Winter Edit',
  'heroTitle', 'Objects of quiet confidence.',
  'heroSubtitle', 'Considered essentials in honest materials, built to outlast the season and the trend.',
  'heroCtaLabel', 'Shop the edit',
  'heroCtaLink', '/shop',
  'sections', jsonb_build_array('featured', 'collections', 'new', 'bestsellers', 'values'),
  'values', jsonb_build_array(
    jsonb_build_object('title', 'Honest materials', 'body', 'Full-grain leather, long-staple cotton, merino and steel. Nothing that fails at the first wash.'),
    jsonb_build_object('title', 'Fair pricing', 'body', 'Transparent prices with no inflated markdowns. What you see is what it is worth.'),
    jsonb_build_object('title', '30-day returns', 'body', 'Change your mind for any reason within 30 days of delivery.')
  )
), true),
('navigation', jsonb_build_object(
  'main', jsonb_build_array(
    jsonb_build_object('label', 'Shop all', 'href', '/shop'),
    jsonb_build_object('label', 'Apparel', 'href', '/category/apparel'),
    jsonb_build_object('label', 'Accessories', 'href', '/category/accessories'),
    jsonb_build_object('label', 'Grooming', 'href', '/category/grooming'),
    jsonb_build_object('label', 'Sale', 'href', '/shop?onSale=true')
  ),
  'footer', jsonb_build_array(
    jsonb_build_object('title', 'Shop', 'links', jsonb_build_array(
      jsonb_build_object('label', 'New arrivals', 'href', '/shop?sort=newest'),
      jsonb_build_object('label', 'Best sellers', 'href', '/shop?sort=bestselling'),
      jsonb_build_object('label', 'Sale', 'href', '/shop?onSale=true'))),
    jsonb_build_object('title', 'Help', 'links', jsonb_build_array(
      jsonb_build_object('label', 'Track an order', 'href', '/track'),
      jsonb_build_object('label', 'Shipping', 'href', '/policies/shipping'),
      jsonb_build_object('label', 'Returns & refunds', 'href', '/policies/returns'),
      jsonb_build_object('label', 'FAQ', 'href', '/faq'),
      jsonb_build_object('label', 'Contact', 'href', '/contact'))),
    jsonb_build_object('title', 'Halkon', 'links', jsonb_build_array(
      jsonb_build_object('label', 'About', 'href', '/about'),
      jsonb_build_object('label', 'Privacy', 'href', '/policies/privacy'),
      jsonb_build_object('label', 'Terms', 'href', '/policies/terms')))
  )
), true),
('seo', jsonb_build_object(
  'title', 'Halkon — Made to be kept',
  'titleTemplate', '%s · Halkon',
  'description', 'Halkon is a modern store for considered essentials: apparel, leather goods, accessories and grooming built to last.',
  'ogImage', '/og-default.png'
), true),
('content', jsonb_build_object(
  'about', E'Halkon began with a simple frustration: too many things are made to be replaced.\n\nWe work with small workshops and established mills to source goods that wear in rather than wear out. Every product is chosen for its materials, construction and the honesty of its price.\n\nWe would rather sell you one jacket that lasts a decade than five that last a season.',
  'faq', jsonb_build_array(
    jsonb_build_object('q', 'How long does shipping take?', 'a', 'Standard orders arrive in 3–7 business days. Express orders arrive in 1–3 business days.'),
    jsonb_build_object('q', 'Can I return an item?', 'a', 'Yes. Unworn items in original condition can be returned within 30 days of delivery.'),
    jsonb_build_object('q', 'Do I need an account to order?', 'a', 'No. Guest checkout is available. An account lets you track orders, save addresses and keep a wishlist.'),
    jsonb_build_object('q', 'How do I track my order?', 'a', 'Use the tracking page with your order number and email, or open the order from your account.'),
    jsonb_build_object('q', 'Which payment methods are accepted?', 'a', 'The payment options available in your region are shown at checkout. Card details are handled by our payment provider and never stored by Halkon.')
  )
), true),
('policies', jsonb_build_object(
  'privacy', jsonb_build_object('title', 'Privacy policy', 'body', E'We collect only the information required to process your orders, provide support and improve the store: your name, email, shipping address, order history and, when you opt in, marketing preferences.\n\nPayment details are processed by our payment provider. Halkon never receives or stores full card numbers.\n\nWe do not sell personal data. You may request access to, correction of or deletion of your data at any time by contacting support.'),
  'terms', jsonb_build_object('title', 'Terms and conditions', 'body', E'By placing an order you agree to these terms. Prices are shown in the store currency and include or exclude tax as indicated at checkout.\n\nWe reserve the right to cancel orders affected by pricing errors or suspected fraud, in which case any payment is refunded in full.\n\nThese terms are governed by the laws of the jurisdiction in which the business is registered.'),
  'returns', jsonb_build_object('title', 'Return and refund policy', 'body', E'Unworn, unwashed items in original packaging may be returned within 30 days of delivery.\n\nStart a return by contacting support with your order number. Once the return is received and inspected, refunds are issued to the original payment method within 5–10 business days.\n\nFinal-sale items and personalised goods cannot be returned unless faulty.'),
  'shipping', jsonb_build_object('title', 'Shipping policy', 'body', E'Orders are processed within 1–2 business days. Delivery estimates are shown at checkout for each shipping method.\n\nTracking details are emailed as soon as your order ships and are always available on the order tracking page.\n\nDuties and import taxes for international orders may be charged by the destination country.')
), true),
('checkout', jsonb_build_object('guestCheckout', true, 'lowStockAlertEmail', 'ops@storekholo.pk'), false)
on conflict (store_id, key) do nothing;

insert into store.shipping_methods (name, description, rate, free_over, min_days, max_days, countries, sort_order) values
('Standard', 'Tracked delivery', 6.00, 150.00, 3, 7, '{}', 1),
('Express', 'Priority tracked delivery', 18.00, null, 1, 3, '{}', 2)
on conflict do nothing;

insert into store.tax_rates (name, country, region, rate, applies_to_shipping) values
('Sales tax', 'US', null, 0.0000, false)
on conflict do nothing;

insert into store.discounts (code, description, type, value, min_subtotal, is_active) values
('WELCOME10', '10% off your first order', 'percentage', 10, 0, true),
('FREESHIP', 'Free shipping on any order', 'free_shipping', 0, 50, true)
on conflict (store_id, code) do nothing;

insert into store.email_templates (key, name, subject, html) values
('welcome', 'Welcome', 'Welcome to {{storeName}}', '<h1>Welcome, {{name}}.</h1><p>Your {{storeName}} account is ready. Save addresses, track orders and keep a wishlist of things worth keeping.</p><p><a class="btn" href="{{siteUrl}}/shop">Start browsing</a></p>'),
('order_confirmation', 'Order confirmation', 'Order #{{orderNumber}} received', '<h1>Thank you for your order.</h1><p>We have received order <strong>#{{orderNumber}}</strong>.</p>{{{itemsTable}}}<p>Total: <strong>{{total}}</strong></p><p><a class="btn" href="{{orderUrl}}">View your order</a></p>'),
('payment_confirmation', 'Payment confirmation', 'Payment received for order #{{orderNumber}}', '<h1>Payment confirmed.</h1><p>We received your payment of <strong>{{total}}</strong> for order #{{orderNumber}}. We are preparing it now.</p><p><a class="btn" href="{{orderUrl}}">View your order</a></p>'),
('payment_failed', 'Payment failed', 'Payment issue with order #{{orderNumber}}', '<h1>Your payment did not go through.</h1><p>We could not confirm payment for order #{{orderNumber}}. No charge was made. You are welcome to place the order again.</p><p><a class="btn" href="{{siteUrl}}/cart">Return to cart</a></p>'),
('order_status', 'Order status update', 'Order #{{orderNumber}} is {{statusLabel}}', '<h1>Your order is {{statusLabel}}.</h1><p>{{message}}</p><p><a class="btn" href="{{orderUrl}}">View your order</a></p>'),
('order_shipped', 'Shipping notification', 'Order #{{orderNumber}} has shipped', '<h1>Your order is on its way.</h1><p>Order #{{orderNumber}} shipped with {{carrier}}.</p><p>Tracking number: <strong>{{trackingNumber}}</strong></p><p><a class="btn" href="{{trackingUrl}}">Track package</a></p>'),
('refund_issued', 'Refund issued', 'Refund for order #{{orderNumber}}', '<h1>Your refund is on its way.</h1><p>We issued a refund of <strong>{{amount}}</strong> for order #{{orderNumber}}. It may take 5–10 business days to appear.</p>'),
('support_received', 'Support request received', 'We received your message: {{subject}}', '<h1>Thanks, {{name}}.</h1><p>We received your message and will reply within one business day.</p><blockquote>{{message}}</blockquote>'),
('support_reply', 'Support reply', 'Re: {{subject}}', '<h1>Reply from {{storeName}}</h1><blockquote>{{message}}</blockquote><p>Reply to this email if you need anything else.</p>'),
('admin_new_order', 'Admin: new order', 'New order #{{orderNumber}} — {{total}}', '<h1>New order #{{orderNumber}}</h1><p>{{email}} placed an order totalling <strong>{{total}}</strong>.</p><p><a class="btn" href="{{adminUrl}}">Open in admin</a></p>'),
('admin_support', 'Admin: new support request', 'Support: {{subject}}', '<h1>New support request</h1><p>From {{name}} &lt;{{email}}&gt;</p><blockquote>{{message}}</blockquote><p><a class="btn" href="{{adminUrl}}">Open in admin</a></p>'),
('low_stock', 'Low stock alert', 'Low stock: {{sku}}', '<h1>Low stock alert</h1><p><strong>{{title}}</strong> ({{sku}}) has <strong>{{stock}}</strong> units left.</p><p><a class="btn" href="{{adminUrl}}">Manage inventory</a></p>')
on conflict (key) do nothing;

insert into store.categories (name, slug, description, sort_order) values
('Apparel', 'apparel', 'Garments cut from honest cloth.', 1),
('Accessories', 'accessories', 'The details that carry the day.', 2),
('Grooming', 'grooming', 'Daily rituals, done properly.', 3),
('Home', 'home', 'Objects for the spaces you return to.', 4)
on conflict (store_id, slug) do nothing;

insert into store.categories (name, slug, parent_id, sort_order)
select v.name, v.slug, c.id, v.sort_order
from (values
  ('Shirts', 'shirts', 'apparel', 1),
  ('Knitwear', 'knitwear', 'apparel', 2),
  ('Outerwear', 'outerwear', 'apparel', 3),
  ('Bags', 'bags', 'accessories', 1),
  ('Leather goods', 'leather-goods', 'accessories', 2),
  ('Watches', 'watches', 'accessories', 3)
) as v(name, slug, parent, sort_order)
join store.categories c on c.slug = v.parent
on conflict (store_id, slug) do nothing;

insert into store.collections (title, slug, description, is_featured, sort_order) values
('The Winter Edit', 'winter-edit', 'Warmth without bulk. Layers that work together.', true, 1),
('Everyday Carry', 'everyday-carry', 'What goes in the pocket, every single day.', true, 2),
('Gift Guide', 'gift-guide', 'Considered gifts that will actually be used.', true, 3)
on conflict (store_id, slug) do nothing;

with data(title, slug, cat, brand, price, compare_at, featured, bestseller, tags, options, description, collections, sales) as (values
  ('Oxford Button-Down Shirt', 'oxford-button-down-shirt', 'shirts', 'Halkon', 89.00, null::numeric, true, true, array['cotton','shirt','essentials'], array['Size','Colour'], 'Woven from long-staple cotton oxford that softens with every wash. A relaxed collar roll, mother-of-pearl buttons and a back box pleat for ease.', array['winter-edit'], 140),
  ('Heavyweight Flannel Overshirt', 'heavyweight-flannel-overshirt', 'shirts', 'Halkon', 129.00, 159.00, false, false, array['flannel','layering'], array['Size','Colour'], 'Brushed 320gsm flannel cut as an overshirt, with chest flap pockets and corozo buttons. Wear it open over a tee or buttoned under a coat.', array['winter-edit'], 64),
  ('Merino Crew Sweater', 'merino-crew-sweater', 'knitwear', 'Halkon', 145.00, null, true, true, array['merino','wool','knit'], array['Size','Colour'], 'Fine-gauge extra-fine merino, fully fashioned for a clean shoulder. Breathable, temperature regulating and naturally odour resistant.', array['winter-edit','gift-guide'], 188),
  ('Lambswool Cable Cardigan', 'lambswool-cable-cardigan', 'knitwear', 'Halkon', 175.00, null, false, false, array['lambswool','cardigan'], array['Size'], 'A chunky cable cardigan knitted from Scottish lambswool with horn buttons and ribbed patch pockets.', array['winter-edit'], 37),
  ('Waxed Cotton Field Jacket', 'waxed-cotton-field-jacket', 'outerwear', 'Halkon', 295.00, 345.00, true, false, array['waxed','jacket','weatherproof'], array['Size'], 'Weatherproof waxed cotton with a corduroy collar, tartan lining and four bellows pockets. Rewaxable for decades of wear.', array['winter-edit'], 52),
  ('Wool Overcoat', 'wool-overcoat', 'outerwear', 'Halkon', 420.00, null, false, true, array['wool','coat'], array['Size'], 'A single-breasted overcoat in Italian wool-cashmere blend, half-canvassed for structure that moulds to you over time.', array['winter-edit','gift-guide'], 91),
  ('Full-Grain Leather Weekender', 'full-grain-leather-weekender', 'bags', 'Halkon', 380.00, null, true, false, array['leather','travel','bag'], array['Colour'], 'Vegetable-tanned full-grain leather, solid brass hardware and a cotton canvas lining. Sized for two nights and carry-on compliant.', array['gift-guide'], 28),
  ('Canvas Tote', 'canvas-tote', 'bags', 'Halkon', 65.00, null, false, true, array['canvas','tote','bag'], array['Colour'], '18oz waxed canvas with leather handles and an internal zip pocket. The bag you will reach for every day.', array['everyday-carry'], 210),
  ('Bifold Wallet', 'bifold-wallet', 'leather-goods', 'Halkon', 75.00, null, true, true, array['leather','wallet','edc'], array['Colour'], 'A slim bifold with six card slots and a note compartment, hand-stitched with waxed linen thread.', array['everyday-carry','gift-guide'], 302),
  ('Leather Card Holder', 'leather-card-holder', 'leather-goods', 'Halkon', 45.00, 55.00, false, false, array['leather','cards','edc'], array['Colour'], 'Four slots and a central pocket in a profile thin enough for a front pocket.', array['everyday-carry'], 176),
  ('Field Watch 38', 'field-watch-38', 'watches', 'Halkon', 260.00, null, true, false, array['watch','steel'], array['Strap'], 'A 38mm stainless case, sapphire crystal, automatic movement and 100m water resistance. Legible, robust and quietly handsome.', array['everyday-carry','gift-guide'], 44),
  ('Shave Set', 'shave-set', 'grooming', 'Halkon', 98.00, null, false, false, array['shave','grooming','gift'], array[]::text[], 'A weighted safety razor, badger-free synthetic brush and sandalwood shave soap in a cedar box.', array['gift-guide'], 59),
  ('Daily Face Wash', 'daily-face-wash', 'grooming', 'Halkon', 28.00, null, false, true, array['skincare','grooming'], array['Size'], 'A gentle gel cleanser with oat and green tea that clears without stripping.', array[]::text[], 260),
  ('Cedar & Vetiver Candle', 'cedar-vetiver-candle', 'home', 'Halkon', 42.00, null, false, false, array['candle','home','gift'], array[]::text[], 'Hand-poured soy wax in a reusable stoneware vessel. Roughly 50 hours of burn time.', array['gift-guide'], 83),
  ('Wool Throw Blanket', 'wool-throw-blanket', 'home', 'Halkon', 155.00, 190.00, false, false, array['wool','home','blanket'], array[]::text[], 'Woven in a heritage mill from undyed wool, finished with hand-twisted fringe.', array['winter-edit','gift-guide'], 22),
  ('Ribbed Beanie', 'ribbed-beanie', 'knitwear', 'Halkon', 38.00, null, false, false, array['merino','hat'], array['Colour'], 'A close-fitting rib beanie in recycled merino with a deep turn-up.', array['winter-edit'], 120)
),
inserted as (
  insert into store.products (title, slug, category_id, brand, price, compare_at_price, is_featured, is_bestseller, tags, option_names, description, status, published_at, sales_count)
  select d.title, d.slug, c.id, d.brand, d.price, d.compare_at, d.featured, d.bestseller, d.tags, d.options, d.description, 'active', now() - (random() * interval '60 days'), d.sales
  from data d join store.categories c on c.slug = d.cat
  on conflict (store_id, slug) do nothing
  returning id, slug, option_names
)
insert into store.product_collections (product_id, collection_id)
select i.id, col.id
from inserted i
join data d on d.slug = i.slug
join store.collections col on col.slug = any(d.collections)
on conflict do nothing;

with opts as (
  select p.id, p.slug, p.option_names,
    case
      when 'Size' = any(p.option_names) and p.slug in ('daily-face-wash') then array['100ml','200ml']
      when 'Size' = any(p.option_names) then array['S','M','L','XL']
      else array[null::text]
    end as sizes,
    case
      when 'Colour' = any(p.option_names) and p.slug like '%shirt%' then array['White','Blue']
      when 'Colour' = any(p.option_names) and p.slug like '%sweater%' then array['Navy','Charcoal','Oat']
      when 'Colour' = any(p.option_names) then array['Black','Tan']
      when 'Strap' = any(p.option_names) then array['Leather','Steel']
      else array[null::text]
    end as colours,
    (select n from unnest(p.option_names) n where n <> 'Size' limit 1) as second_name
  from store.products p
  where not exists (select 1 from store.product_variants v where v.product_id = p.id)
)
insert into store.product_variants (product_id, sku, title, options, stock, position)
select o.id,
  upper(left(regexp_replace(o.slug, '[^a-z]', '', 'g'), 8)) || '-' || coalesce(upper(left(s, 4)), 'OS') || '-' || coalesce(upper(left(c, 3)), 'STD'),
  coalesce(nullif(concat_ws(' / ', s, c), ''), 'Default'),
  jsonb_strip_nulls(jsonb_build_object('Size', s) || jsonb_build_object(coalesce(o.second_name, '_'), c)),
  (8 + floor(random() * 40))::int,
  row_number() over (partition by o.id order by si, ci)
from opts o
cross join lateral unnest(o.sizes) with ordinality as sz(s, si)
cross join lateral unnest(o.colours) with ordinality as cl(c, ci)
on conflict (store_id, sku) do nothing;

insert into store.banners (title, subtitle, link_url, cta_label, placement, sort_order) values
('Free shipping over $150', 'On every standard order, everywhere we ship.', '/policies/shipping', 'Learn more', 'announcement', 1)
on conflict do nothing;


do $$
declare
  t text;
begin
  foreach t in array array['store_settings', 'shipping_methods', 'tax_rates', 'discounts', 'categories', 'collections', 'products', 'product_variants', 'banners']
  loop
    execute format('alter table store.%I alter column store_id drop default', t);
  end loop;
end;
$$;
