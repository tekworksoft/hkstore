# Multi-store platform

HK Store works like a small Shopify. Anyone can create an account and open a store. The account that opens a store becomes its owner and runs it from a dashboard. You, as super admin, see and control every store.

## Who does what

| Person | Where | What they can do |
| --- | --- | --- |
| Visitor | `hkstore.men` | Reads the landing page and pricing, then creates an account |
| Store owner | `hkstore.men/stores`, `hkstore.men/dashboard/<store>` | Creates stores, pays for a plan, manages products, orders, customers, logo, title, colours, domain and staff |
| Staff | Same dashboard | Everything except billing, domain, roles, taxes and audit log |
| Shopper | `<store>.hkstore.men` or the store's own domain | Browses, buys, tracks orders, has an account per store |
| Super admin | `hkstore.men/platform` | Verifies payments, opens, extends, suspends or deletes stores, manages plans, payment accounts, users and email templates |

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

* `hkstore.men` and `www.hkstore.men` serve the platform website, dashboards and super admin.
* Every store gets `<store>.hkstore.men`. Add a wildcard DNS record `*.hkstore.men` pointing to the same frontend host, and add `*.hkstore.men` as a domain on that host (Vercel, Netlify and Cloudflare Pages all support wildcard domains).
* Custom domains: the owner enters the domain under **Domain** and adds a CNAME to `stores.hkstore.men` (or `PLATFORM_CNAME_TARGET`). Create `stores.hkstore.men` as a CNAME to your frontend host.
  * With `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ZONE_ID` set (Cloudflare for SaaS, custom hostnames enabled on the zone), the **Check DNS** button registers the hostname and the certificate is issued automatically. The domain turns **active** by itself once Cloudflare reports it ready.
  * Without Cloudflare for SaaS, add the domain to your frontend host yourself, then mark it **active** on the store page in super admin.
* In Supabase → Authentication → URL configuration, add `https://hkstore.men/**` and `https://*.hkstore.men/**` to the redirect URLs. Sign-in on a custom domain works; email links for custom domains fall back to the Site URL unless you add that domain too.

## Environment variables

Backend: `PLATFORM_ROOT_DOMAIN=hkstore.men`, `SITE_URL=https://hkstore.men`, optional `STORE_URL_TEMPLATE`, `PLATFORM_CNAME_TARGET`, `STORE_GRACE_DAYS`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`. CORS accepts any origin because stores can live on any domain; every request is still authenticated with the Supabase token.

Frontend: `VITE_PLATFORM_URL=https://hkstore.men`, `VITE_PLATFORM_ROOT_DOMAIN=hkstore.men`, optional `VITE_PLATFORM_NAME`, `VITE_STORE_URL_TEMPLATE`.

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

These only work when the site's address is allowed under **Authentication → URL Configuration → Redirect URLs** (for example `http://localhost:5173/**`, `http://*.localhost:5173/**`, `https://hkstore.men/**`, `https://*.hkstore.men/**`). Also turn off click tracking for transactional email in Brevo if it is on.
