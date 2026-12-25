> Want to start for free? Follow `docs/GO_LIVE_FREE.md` instead. This guide describes the paid production layout.

# Deployment guide: storekholo.pk

Recommended production layout:

| Piece | Host | Plan you need |
|---|---|---|
| Storefront + admin (static SPA) and edge functions | **Cloudflare Pages** at `storekholo.pk` | Free (500 builds/month, unlimited static requests, 100k Functions requests/day) |
| API (NestJS, Docker) | **Render** web service at `api.storekholo.pk` (or Fly.io, Railway, a VPS: anything that runs the Dockerfile) | Paid **Starter** (~$7/mo) recommended. The free tier sleeps after inactivity and stops the email worker. |
| Database, auth, storage | **Supabase** | Free tier for launch (500 MB DB, 1 GB storage; projects pause after a week of inactivity). **Pro (~$25/mo)** for production: no pausing, daily backups. |
| Transactional email | **Brevo** Free | 300 emails/day shared with marketing. The API enforces `BREVO_DAILY_LIMIT` and defers the rest to the next window. Starter removes the daily cap. |
| DNS, TLS, CDN, WAF | **Cloudflare** Free | Paid plans add more rate-limiting rules, image resizing and advanced WAF. |

Prices are indicative. Confirm them on each provider's pricing page.

---

## 1. Supabase

1. Create a project (choose the region closest to your customers and to the API region).
2. Apply the schema. Everything is created in its own `store` schema, so it can share a project with another app's `public` tables without conflicts. Either:
   - with the [Supabase CLI](https://supabase.com/docs/guides/cli): `supabase link --project-ref <ref>` and then `supabase db push`, or
   - in **SQL Editor**, run each file in `supabase/migrations/` in filename order.
3. Load the starter data: run `supabase/seed.sql` (settings, policies, email templates, shipping, tax, two discount codes and demo products). Delete the demo products in the admin once your real catalogue is in.
4. **Authentication → URL configuration:** Site URL `https://storekholo.pk`. Redirect URLs `https://storekholo.pk/account`, `https://storekholo.pk/reset-password` (add `http://localhost:5173/**` for development).
5. **Authentication → Emails → SMTP:** enable custom SMTP with Brevo so verification and reset emails come from your domain:
   host `smtp-relay.brevo.com`, port `587`, username is your Brevo SMTP login, password is a Brevo **SMTP key** (Brevo → SMTP & API → SMTP). Sender `no-reply@mail.storekholo.pk`.
6. **Project Settings → API:** copy the project URL and the **anon / publishable key** (frontend), and the **service role / secret key** (API only, never in the frontend).
7. **JWT:** the API verifies tokens with the project's JWKS (`/auth/v1/.well-known/jwks.json`) for asymmetric keys. If your project still uses the legacy shared secret, also set `SUPABASE_JWT_SECRET`.
8. **Database → Connection string:** use the **Session pooler** URI (IPv4-compatible, port 5432) as `DATABASE_URL`, and set `DATABASE_SSL=true`.
9. Storage buckets `product-media` and `store-media` are created by migration 4 (public read, 5 MB limit, image MIME types only, staff-only writes).
10. **Create the first admin:** register on the storefront, verify the email, then in SQL Editor run:
    ```sql
    update store.profiles set role = 'admin' where email = 'you@example.com';
    ```

## 2. API on Render

1. Push this repository to GitHub, then in Render choose **New → Blueprint** and select the repo. `render.yaml` defines the service.
2. Fill in the secret variables marked `sync: false` (see the table below).
3. After the first deploy, open `https://<service>.onrender.com/health` and check for `{"status":"ok"}`.
4. **Custom domain:** in Render add `api.storekholo.pk`, then create the Cloudflare DNS record below.

### API environment variables

| Variable | Example | Secret |
|---|---|---|
| `NODE_ENV` | `production` | |
| `SITE_URL` / `API_URL` / `ADMIN_URL` | `https://storekholo.pk` / `https://api.storekholo.pk` / `https://storekholo.pk/admin` | |
| `CORS_ORIGINS` | `https://storekholo.pk,https://www.storekholo.pk` | |
| `TRUST_PROXY` | `true` (behind Cloudflare and Render) | |
| `DATABASE_URL`, `DATABASE_SSL` | Session pooler URI, `true` | ✔ |
| `SUPABASE_URL` | `https://<ref>.supabase.co` | |
| `SUPABASE_SERVICE_ROLE_KEY` | service role / secret key | ✔ |
| `SUPABASE_JWT_SECRET` | only for legacy HS256 projects | ✔ |
| `STORE_CURRENCY` | `USD` (must match the currency in store settings) | |
| `BREVO_API_KEY` | Brevo API v3 key | ✔ |
| `BREVO_SENDER_EMAIL` / `BREVO_SENDER_NAME` | `orders@mail.storekholo.pk` / `StoreKholo` | |
| `BREVO_DAILY_LIMIT` | `300` on the Free plan | |
| `ADMIN_NOTIFICATION_EMAIL` | where new-order, support and low-stock alerts go | |
| `PAYMENT_PROVIDERS` | `manual` or `manual,stripe` | |
| `PAYMENT_MANUAL_LABEL` | `Cash on delivery` | |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | see `PAYMENTS.md` | ✔ |
| `ENABLE_API_DOCS` | `false` in production (Swagger UI is at `/docs` when enabled) | |
| `EMAIL_WORKER_ENABLED` | `true` | |

Run exactly **one** API instance with `EMAIL_WORKER_ENABLED=true`, or run several: the outbox uses `FOR UPDATE SKIP LOCKED`, so workers never double-send.

## 3. Storefront on Cloudflare Pages

1. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
2. Root directory `frontend`, build command `npm run build`, output directory `dist`.
3. Environment variables (Production):
   `VITE_API_URL=https://api.storekholo.pk`, `VITE_SITE_URL=https://storekholo.pk`, `VITE_SUPABASE_URL=https://<ref>.supabase.co`, `VITE_SUPABASE_ANON_KEY=<anon key>`, `API_ORIGIN=https://api.storekholo.pk` (used by Pages Functions), `NODE_VERSION=22`.
4. **Custom domains:** add `storekholo.pk` and `www.storekholo.pk`. Cloudflare creates the DNS records automatically because the zone is already on Cloudflare.
5. What ships with the build:
   - `public/_headers`: HSTS, CSP, frame protection, Permissions-Policy and immutable caching for hashed assets.
   - `functions/sitemap.xml.ts`: serves `https://storekholo.pk/sitemap.xml` from the API.
   - `functions/products/[slug].ts`: injects product title, description, canonical, Open Graph and Product JSON-LD into the HTML for crawlers and link previews.
   - SPA routing works automatically because there is no `404.html`.
6. If you change `VITE_API_URL` or the Supabase project, update `connect-src` in `public/_headers`.

## 4. Cloudflare DNS for storekholo.pk

Check existing records before adding these. Do **not** create a second SPF or DMARC record if one exists; merge into it instead. Leave existing MX records untouched, since your inbox provider is separate from Brevo.

| Type | Name | Content | Proxy |
|---|---|---|---|
| CNAME | `storekholo.pk` (apex, flattened) | `<project>.pages.dev` (added by Pages) | Proxied |
| CNAME | `www` | `<project>.pages.dev` (added by Pages) | Proxied |
| CNAME | `api` | `<service>.onrender.com` | Proxied |
| TXT | `mail` | `brevo-code:<value from Brevo>` | DNS only |
| CNAME | `brevo1._domainkey.mail` | `<b1 target shown in Brevo>` | DNS only |
| CNAME | `brevo2._domainkey.mail` | `<b2 target shown in Brevo>` | DNS only |
| TXT | `_dmarc.mail` | `v=DMARC1; p=none; rua=mailto:rua@dmarc.brevo.com` | DNS only |
| TXT | `_dmarc` (only if none exists) | `v=DMARC1; p=none; rua=mailto:dmarc@storekholo.pk` | DNS only |

Using the **`mail.storekholo.pk` sender subdomain** keeps transactional reputation separate from any mailbox on the apex domain. Brevo's authentication uses the Brevo code, DKIM and DMARC. An SPF include is not required for Brevo's own authentication flow. If Brevo's dashboard asks for one, add `include:spf.brevo.com` **inside** your existing SPF record instead of creating a second record. Once reports look clean for a few weeks, tighten DMARC to `p=quarantine`.

In Brevo: **Senders, Domains & Dedicated IPs → Domains → Add domain** `mail.storekholo.pk`. Copy the exact records it shows (shapes vary per account; some accounts get one TXT DKIM instead of two CNAMEs), then click **Authenticate**. Add the sender `orders@mail.storekholo.pk`.

Sources: [Brevo – Authenticate your domain](https://help.brevo.com/hc/en-us/articles/12163873383186), [Brevo – Free plan limits](https://help.brevo.com/hc/en-us/articles/208580669), [Brevo email API](https://www.brevo.com/features/email-api/).

## 5. Cloudflare security and performance settings

| Setting | Value | Plan |
|---|---|---|
| SSL/TLS mode | **Full (strict)** | Free |
| Always Use HTTPS, Automatic HTTPS Rewrites | On | Free |
| Minimum TLS | 1.2 | Free |
| HSTS | Sent by the app (`_headers` and the API's Helmet) | Free |
| DDoS protection | Automatic, unmetered | Free |
| Bot Fight Mode | On (exclude `api.storekholo.pk/payments/webhooks/*` with a custom rule if Stripe calls are challenged) | Free |
| WAF custom rule | Block or challenge `/admin` requests from outside your countries (optional) | Free |
| Rate limiting rule | `api.storekholo.pk` path starts with `/checkout/orders` or `/support/tickets`: 20 req / 10 s per IP → block. The Free plan includes a limited number of rules (historically one); check the current table. | Free (limited) |
| Cache rule | `api.storekholo.pk/catalog/*` and `/store/bootstrap`: eligible for cache, respect origin `Cache-Control` (the API sends `s-maxage=300, stale-while-revalidate`). Everything else on `api.` bypasses cache. | Free |
| Brotli, HTTP/3, Early Hints | On | Free |

The API also applies its own limits (120 requests/min per IP globally, plus stricter limits on checkout, order tracking, contact, reviews and events). With `TRUST_PROXY=true` the client IP comes from the proxy chain. Restrict the Render service to Cloudflare traffic, or keep `api.` proxied, so the forwarded IP can't be spoofed.

## 6. Go-live checklist

- [ ] Real store details, policies (reviewed by a professional for your jurisdiction), shipping methods and tax rates entered in **Admin → Settings / Shipping / Taxes**
- [ ] Demo products removed; real products imported (Admin → Products → Import CSV)
- [ ] First admin created and second staff account tested with the `staff` role
- [ ] Brevo domain shows *Authenticated*; test emails sent from **Admin → Email templates**
- [ ] Payment provider verified for your country (`PAYMENTS.md`); webhook endpoint returns 200 in the Stripe dashboard
- [ ] Place a real order end to end; refund it
- [ ] `ENABLE_API_DOCS=false`
- [ ] Supabase Pro or a backup strategy in place
- [ ] Submit `https://storekholo.pk/sitemap.xml` in Google Search Console
