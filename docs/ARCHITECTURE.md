# Architecture

```
            ┌──────────────── Cloudflare (DNS, TLS, CDN, WAF) ────────────────┐
 Browser ──▶│ storekholo.pk  → Cloudflare Pages (React SPA + Pages Functions)   │
            │ api.storekholo.pk → proxied to the NestJS API (Render / any Docker host) │
            └──────────────────────────────────────────────────────────────────┘
                     │                                   │
                     ▼                                   ▼
        Supabase Auth (sign-in, email verification)   NestJS API ──▶ Supabase Postgres (pg pool, transactions)
                                                         ├─▶ Supabase Storage (product images, WebP)
                                                         ├─▶ Brevo transactional API (outbox + retries)
                                                         └─▶ Stripe Checkout (hosted) + signed webhooks
```

## Responsibilities

| Layer | Owns |
|---|---|
| **Frontend** (`frontend/`) | UI only. Uses Supabase Auth for sign-up, sign-in and password reset with the public key. Every other read and write goes through the API with the user's JWT. |
| **API** (`backend/`) | All business rules: pricing, discounts, tax, shipping, stock reservation, the order state machine, refunds, emails, RBAC and audit. It never trusts prices, totals, stock or payment state sent by the client. |
| **Postgres** (`supabase/`) | Schema, constraints (`stock >= 0`, value checks), triggers (ratings, `updated_at`, profile creation), Row Level Security on every table, and storage policies. |

## Backend modules

```
src/
  config/          zod-validated environment (refuses unsafe production config)
  common/
    database/      pg pool, typed query helpers, transactions, safe SQL builders
    auth/          Supabase JWT verification (HS256 secret or JWKS), global guard, @Public/@OptionalAuth/@StaffOnly/@AdminOnly
    crud/          generic CRUD service + controller factory (one config object per admin resource)
    http/          pagination, global exception filter (maps Postgres errors), request IDs and logging
    audit/         audit log writer
    utils/         money (integer cents), CSV, slug and HTML-escaping template renderer
  modules/
    catalog        public listing, search (full text + trigram), filters, product detail, categories, collections
    products       admin product CRUD, variants, image upload, bulk actions, CSV import/export
    inventory      atomic stock adjustment, movement ledger, low-stock alerts
    pricing        pure totals calculator + database-backed quote
    cart           guest (token) and customer carts, merge on sign-in, discount codes
    checkout       transactional order placement with row locks, payment session start/retry
    orders         lifecycle state machine, fulfilment, cancellation and restock, refunds, tracking
    payments       gateway interface, manual/COD gateway, Stripe Checkout gateway, idempotent webhooks
    customers      account profile, addresses, wishlist, notifications, admin customer management
    resources      categories, collections, discounts, shipping methods, tax rates, banners, groups (generic CRUD)
    reviews        verified-purchase reviews with moderation
    support        contact form tickets, staff replies
    content        public store bootstrap, settings, email templates, media upload, admin notifications, audit log
    email          Brevo client, branded layout, outbox worker with exponential backoff and daily quota guard
    reports        KPIs, trend, best sellers, product performance, conversion funnel, first-party events
    seo            sitemap.xml, health check
```

## Key design decisions

- **Direct Postgres via `pg`, not PostgREST.** Checkout needs real multi-statement transactions with `SELECT … FOR UPDATE`. The concurrency e2e test proves that three simultaneous checkouts for the last unit produce exactly one order.
- **Stock is reserved at order placement** and released on cancellation, payment failure, session expiry (Stripe webhook) or a 90-minute stale-payment sweep.
- **Money in integer cents** inside the calculator, so there is no floating-point drift. The client sends `expectedTotal`, and the order is rejected with 409 if the server total differs.
- **Outbox pattern for email.** Emails are written in the same transaction as the business change, then delivered by a worker with retries. A failed email never breaks a checkout.
- **RLS everywhere as defence in depth.** The API connects with a privileged role, but if the public anon key were used directly against the database, policies only expose active catalogue data and the user's own rows. Profile triggers stop customers from escalating their own role.
- **SPA plus edge metadata.** The storefront is a Vite SPA (no Node server to run or pay for). A Cloudflare Pages Function rewrites `<head>` on `/products/:slug` with real title, description, OG tags and Product JSON-LD for crawlers and link previews. The sitemap is proxied from the API.
- **Code splitting.** Admin, account, checkout, product and auth routes are lazy chunks, and Supabase JS loads asynchronously. Initial JavaScript is about 131 KB gzipped (React + Router ≈ 101 KB, app ≈ 20 KB, Query ≈ 11 KB).

## Database

32 tables in a dedicated `store` schema (the API sets `search_path` to `store, public, extensions`), all with RLS, so the store can share a Supabase project with other apps. Main relationships:

`profiles` 1─* `addresses`, `orders`, `reviews`, `wishlist_items` · `categories` (self-referencing tree) 1─* `products` *─* `collections` · `products` 1─* `product_variants` 1─* `inventory_movements` · `orders` 1─* `order_items`, `order_events`, `payments`, `refunds` · `discounts` 1─* `orders`.

Indexes cover every listing filter (status, category, price, featured, sales), GIN full-text and trigram search, tags, and every foreign key used in joins. Migrations live in `supabase/migrations/` (Supabase CLI format). `supabase/seed.sql` loads settings, policies, email templates, shipping, tax, discount codes and 16 demo products with 57 variants.
