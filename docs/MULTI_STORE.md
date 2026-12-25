# Multi-store platform

StoreKholo works like a small Shopify. Anyone can create an account and open a store. The account that opens a store becomes its owner and runs it from a dashboard. You, as super admin, see and control every store.

## Who does what

| Person | Where | What they can do |
| --- | --- | --- |
| Visitor | `storekholo.pk` | Reads the landing page and pricing, then creates an account |
| Store owner | `storekholo.pk/stores`, `storekholo.pk/dashboard/<store>` | Creates stores, pays for a plan, manages products, orders, customers, logo, title, colours, domain and staff |
| Staff | Same dashboard | Everything except billing, domain, roles, taxes and audit log |
| Shopper | `<store>.storekholo.pk` or the store's own domain | Browses, buys, tracks orders, has an account per store |
| Super admin | `storekholo.pk/platform` | Verifies payments, opens, extends, suspends or deletes stores, manages plans, payment accounts, users and email templates |

## How a store is paid for

1. The owner creates a store at `/start`. The store starts as **pending payment** and only the owner can see it.
2. On **Plan and billing**, the owner picks a plan, sends the money to your bank, Easypaisa or JazzCash account (or scans your QR code), and uploads a screenshot of the receipt with the transaction ID.
3. The store moves to **pending review**. You get an email and a notification.
4. In **Super admin → Payments** you open the receipt, check it against your account and click **Approve and open store** or **Reject** (with a note).
5. Approving makes the store **active** for the plan length (30 days by default) and emails the owner. Rejecting returns it to pending payment and emails the reason.
6. Five days before the plan ends the owner gets a reminder. After the end date plus `STORE_GRACE_DAYS`, the store is suspended automatically. Paying again reopens it.

There is no automatic card or wallet API: every payment is checked by a person.

## First-time setup

1. Run `supabase/migrations/20261224000005_multi_store.sql` in the Supabase SQL editor (after migrations 1–4). It is safe on an existing database: your current products, orders and customers become the store `halkon`.
2. Make yourself super admin (use the email you signed up with):
   ```sql
   update store.profiles set platform_role = 'super_admin' where email = 'you@example.com';
   ```
3. Sign in, open `/platform/payment-accounts` and replace the placeholder bank, Easypaisa and JazzCash numbers with your real ones. Upload QR codes if you have them.
4. Check `/platform/plans` and set your prices.

## Domains and DNS (Cloudflare)

* `storekholo.pk` and `www.storekholo.pk` serve the platform website, dashboards and super admin.
* Every store gets `<store>.storekholo.pk`. Add a wildcard DNS record `*.storekholo.pk` pointing to the same frontend host, and add `*.storekholo.pk` as a domain on that host (Vercel, Netlify and Cloudflare Pages all support wildcard domains).
* Custom domains: the owner enters the domain under **Domain** and adds a CNAME to `stores.storekholo.pk` (or `PLATFORM_CNAME_TARGET`). Create `stores.storekholo.pk` as a CNAME to your frontend host.
  * With `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ZONE_ID` set (Cloudflare for SaaS, custom hostnames enabled on the zone), the **Check DNS** button registers the hostname and the certificate is issued automatically. The domain turns **active** by itself once Cloudflare reports it ready.
  * Without Cloudflare for SaaS, add the domain to your frontend host yourself, then mark it **active** on the store page in super admin.
* In Supabase → Authentication → URL configuration, add `https://storekholo.pk/**` and `https://*.storekholo.pk/**` to the redirect URLs. Sign-in on a custom domain works; email links for custom domains fall back to the Site URL unless you add that domain too.

## Environment variables

Backend: `PLATFORM_ROOT_DOMAIN=storekholo.pk`, `SITE_URL=https://storekholo.pk`, optional `STORE_URL_TEMPLATE`, `PLATFORM_CNAME_TARGET`, `STORE_GRACE_DAYS`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`. CORS accepts any origin because stores can live on any domain; every request is still authenticated with the Supabase token.

Frontend: `VITE_PLATFORM_URL=https://storekholo.pk`, `VITE_PLATFORM_ROOT_DOMAIN=storekholo.pk`, optional `VITE_PLATFORM_NAME`, `VITE_STORE_URL_TEMPLATE`.

## Local development

`localhost:5173` is the platform. Stores open at `http://<store>.localhost:5173` (Chrome, Edge and Firefox resolve `*.localhost` automatically). If your browser does not, add `?store=<slug>` to any URL to preview a store; remove it with `?store=`.

## How isolation works

Every store-owned table has a `store_id`. The API finds the store from the `x-store-host` header (storefronts) or `x-store-slug` (dashboards), checks the signed-in user's role in that store, and filters every query by that store. Super admins can open any store. The end-to-end test `backend/test/platform.e2e-spec.ts` checks that one store cannot read or change another store's data.

## Email links that survive link scanners (recommended)

Gmail, Outlook, antivirus tools and Brevo click tracking can open links in an email before the person does. Supabase links work only once, so the person then sees "Email link is invalid or has expired" (`otp_expired`). To avoid this, make the links open our page first and only use the token when the person clicks a button.

In **Supabase → Authentication → Emails → Templates**:

* **Confirm signup**: change the link to `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email`
* **Reset password**: change the link to `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery`

For example: `<a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery">Reset my password</a>`.

These only work when the site's address is allowed under **Authentication → URL Configuration → Redirect URLs** (for example `http://localhost:5173/**`, `http://*.localhost:5173/**`, `https://storekholo.pk/**`, `https://*.storekholo.pk/**`). Also turn off click tracking for transactional email in Brevo if it is on.

## Website and colours (super admin)

**Super admin → Website and colours** controls the platform site:

* Brand: platform name, tagline, logo, browser icon, support email, phone and WhatsApp.
* Colour scheme: six presets or any two colours. They apply to the landing page, owner dashboards and super admin. Each storefront keeps the colour its owner picks under **Settings → Branding**.
* Landing page: announcement bar, hero text and button, features, how it works, pricing text, closing call to action and footer. Each section can be hidden, and list items can be added, removed, reordered or reset.

Everything is stored in `store.platform_settings` under the `platform` key and served by `GET /platform/public`. Platform emails use the same name.

## Upgrading an existing database

Run `supabase/migrations/20261225000006_storekholo_brand.sql` in the Supabase SQL editor. It renames the platform to StoreKholo and moves the support email to `support@storekholo.pk`, but only if you had not already changed them.

Then run `supabase/migrations/20261225000007_email_templates_v2.sql`. It installs the redesigned email templates and adds three new ones: *store created* (sent to the owner), *new store* (sent to the platform team) and *domain connected*. It replaces the subject and body of every built-in template, so copy out any template you edited yourself before running it.

## Emails

Every event sends an email automatically through the outbox:

| Event | Who gets it |
| --- | --- |
| Order placed | Shopper (order confirmation with items, totals, address and progress bar) and store owner (new order) |
| Order confirmed, packed, delivered or cancelled | Shopper |
| Order shipped | Shopper (courier and tracking number) |
| Payment received or failed, refund issued | Shopper |
| Account created | Shopper |
| Low stock | Store owner |
| Support message and reply | Shopper and store owner |
| Store created | Owner, and the platform team |
| Plan payment submitted | Platform team |
| Plan payment approved or rejected, store paused, plan ending soon, domain connected | Owner |

Emails use the store's logo, main colour, name and support email. Platform emails use the platform colours from *Website and colours*.

To make delivery work, set these on the API and restart it:

- `BREVO_API_KEY`: a Brevo **API key** (it starts with `xkeysib-`). The SMTP password does not work.
- `BREVO_SENDER_EMAIL`: an address on a domain you verified in Brevo, for example `orders@mail.storekholo.pk`.
- `BREVO_SENDER_NAME`: for example `StoreKholo`. Store emails use the store's name instead.
- `ADMIN_NOTIFICATION_EMAIL` (optional): where platform alerts go. If empty they go to every super admin.
- `EMAIL_WORKER_ENABLED`: leave it unset or set it to `true`. Before this release an unset value turned sending off, which is why order emails never arrived.

Super admin → **Emails** shows whether delivery is working, lists every email with its status (with a *Retry* button for failures), sends test emails and has a template designer with a live desktop and phone preview. Store owners see their own sent emails and previews under **Emails** in their dashboard.


Then run `supabase/migrations/20261226000008_plans_and_limits.sql`. It adds the Free trial and Pro plans and sets Starter to Rs 1,999 and Business to Rs 4,499, but only if you had not changed their prices. It also adds the team, store and trial limits and the team email. See `docs/PRICING.md` for how the prices were worked out. Then run `supabase/migrations/20261226000009_yearly_plans.sql` to add yearly versions of Starter, Business and Pro at 10 times the monthly price.

## Who can do what

- **Super admin:** the platform team. Manages every store, plan, payment and user, and has no store limit.
- **Owner:** the person who created the store. Pays for the plan and controls the team. One owner per store; one account can own several stores (3 by default).
- **Manager:** added by the owner under Team. Can run the store and its settings, including adding staff.
- **Staff:** handles orders, products, stock, reviews and support messages, but not settings or billing.
- **Customer:** shops on the storefront. Shoppers can also check out as guests.

## Fast store setup

New owners land on **Guided setup** (`/admin/setup`) straight after creating a store. It has six steps, and each one saves as you go:

1. **Business type:** pick from 13 kits: Groceries, Fruits and vegetables, Bakery, Pharmacy (over-the-counter only), Fashion, Electronics, Beauty, Home and kitchen, Books and stationery, Kids and toys, Sports, Pet supplies, or Jewellery and watches. Each kit has a full category tree (for example 47 categories for Groceries). One click adds categories, sample products with sizes and stock, delivery charges and home page text. It is safe to run again: anything that already exists is skipped.
2. **Branding:** store name, tagline, logo and colour.
3. **Categories:** see what you have and add many at once (one per line, `Parent > Child` for sub-categories).
4. **Products:** add one by one with *Save and add another*, which keeps the category, brand and tags; import a spreadsheet from the downloadable template; or *Duplicate* a similar product. Sample products are tagged `sample` and can all be removed with one click.
5. **Delivery:** set the standard charge and the free-delivery amount.
6. **Go live:** pay for the plan, copy the store link and share it on WhatsApp.

CSV import creates any category that does not exist yet, so a spreadsheet can set up the whole catalogue in one go.


### Images by link

Products, logos and banners can use a direct image link instead of an upload. Paste the link and the picture shows straight away. Google Images, Google Drive (shared with anyone) and Dropbox links are converted automatically, and links that do not open a picture are rejected with a clear message. New products can have image links before the first save, and CSV import accepts an `image_url` column (separate several links with `|`). The Content-Security-Policy in `frontend/public/_headers` allows images from any `https://` address so these links display.

### Fewer clicks

- **Quick add** on Products: name, price, stock, category and a picture link. Press Enter and the next one starts.
- Change **price, stock and status** straight from the product list. Stock can be edited here for products without sizes or colours.


Then run `supabase/migrations/20261227000010_managed_services.sql`. It adds done-for-you service requests, the default service prices and two emails.

## Done-for-you services and domains

- **Done-for-you services:** visitors (website section "We run it for you") and owners (dashboard → Done-for-you help) can request store setup or management. Requests appear in Super admin → Done-for-you requests with WhatsApp, call and email buttons, a status and private notes, and they are emailed to the platform team. Prices and wording are edited on the same page. Your team works on a store by opening it from Super admin → Stores → Open dashboard.
- **Domains:** see `docs/DOMAINS.md` for how free addresses and own domains work and the one-time Cloudflare setup. Super admin → Domains lists every connected domain with Check and Mark as live.
