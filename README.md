# StoreKholo — multi-store commerce platform for storekholo.pk

> **Multi-store:** StoreKholo is now a platform where anyone can open their own store, pay by bank transfer, Easypaisa or JazzCash, and get approved by the super admin. See [docs/MULTI_STORE.md](docs/MULTI_STORE.md).

A complete, self-hosted e-commerce platform: a premium React storefront, a mini-Shopify admin, and a NestJS API on Supabase (Postgres, Auth, Storage), with Brevo email, pluggable payments and a Cloudflare edge.

| | |
|---|---|
| `frontend/` | React 19 + TypeScript + Vite, React Router 7, TanStack Query. Custom design system, no UI framework. |
| `backend/` | NestJS 11 + TypeScript, `pg`, class-validator, Swagger, Helmet, throttling, Jest. |
| `supabase/` | Migrations (schema, functions, RLS, storage), seed data, local bootstrap for testing. |
| `docs/` | [Brand](docs/BRAND.md) · [Architecture](docs/ARCHITECTURE.md) · [Deployment & DNS](docs/DEPLOYMENT.md) · [Payments](docs/PAYMENTS.md) · [Testing](docs/TESTING.md) · [Adding products](docs/PRODUCTS.md) · [Operations runbook](docs/OPERATIONS.md) · [Launch checklist](docs/LAUNCH.md) |

## Features

**Storefront:** home with editorial hero and curated sections · shop with category tree, collections, full-text and fuzzy search, price, stock, sale, featured and best-seller filters, sorting and pagination · product pages with galleries, variant pickers that show availability, related products, reviews and Product JSON-LD · cart drawer and page with server-validated discount codes and a free-shipping meter · guest and registered checkout with saved addresses, live shipping and tax quote, and price-change protection · order confirmation, tokenised order links and order tracking · account with profile, orders, addresses, wishlist, notifications and support history · contact, about, FAQ (FAQPage JSON-LD) and policy pages · light and dark themes · keyboard search (`/` or `Ctrl/Cmd+K`).

**Admin:** KPI dashboard with trend chart, best sellers, inventory value and low-stock alerts · reports (revenue, conversion funnel, product performance) · orders (filters, CSV export, state machine, mark paid, fulfil with tracking, partial and full refunds with optional restock, cancellation with restock, internal and customer notes, timeline) · products (bulk actions, CSV import/export, variant generator, multi-image upload with WebP optimisation, SEO fields) · inventory (adjust or set with reasons, movement history) · customers (spend stats, groups with automatic discounts, suspension, roles) · categories, collections, discount codes, shipping methods, tax rates, banners and customer groups through one generic resource screen · review moderation · support inbox with email replies · settings for store info, homepage, navigation, SEO, About/FAQ, policies and checkout · email templates with preview, test send and delivery log · audit log · notifications.

**Platform:** Supabase JWT auth (JWKS or HS256) with staff/admin RBAC · RLS on all 32 tables · transactional checkout with row locks (no overselling) · idempotent, signature-verified payment webhooks · email outbox with retries and a Brevo free-plan quota guard · audit trail · rate limiting · security headers · sitemap, robots.txt and edge-rendered product metadata.

## Quick setup

Connect a Supabase project and create every table with one command: `cd backend && npm install && npm run setup`. After pulling new code, run `npm run db:migrate`. See `docs/SETUP.md`.

## Run locally

Requirements: Node 20+ and PostgreSQL 15+ (or a Supabase project).

```bash
./supabase/local/reset.sh postgres://postgres:postgres@localhost:5432/hkstore_test
```

```bash
cd backend && cp .env.example .env && npm install && npm run dev
```

```bash
cd frontend && cp .env.example .env.local && npm install && npm run dev
```

Open http://localhost:5173 and API docs at http://localhost:4000/docs. The local bootstrap creates stub `auth` and `storage` schemas so the real migrations run unchanged. Without Supabase credentials, image uploads are saved to `backend/uploads` and emails are logged instead of sent.

Make an account an administrator:

```bash
psql "$DATABASE_URL" -c "update store.profiles set role = 'admin' where email = 'you@example.com';"
```

## Tests

```bash
cd backend && npm test && npm run test:e2e
```

```bash
cd frontend && npm test && npm run build
```

The e2e suite resets the database at `TEST_DATABASE_URL` (default `postgres://postgres:postgres@localhost:5432/hkstore_test`). See [docs/TESTING.md](docs/TESTING.md) for what was executed and the results.

## Deploy

Free hosting with automatic updates on every merge to `main`: see `docs/GO_LIVE_FREE.md`.

Cloudflare Pages (storefront) + Render or any Docker host (API) + Supabase + Brevo, all behind Cloudflare DNS. Follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), which includes the DNS record table, the environment variables and a go-live checklist.

## Conventions

- No comments in source code; names and structure carry the intent.
- Secrets only come from environment variables. `.env*` files are git-ignored, and templates are `.env.example`.
- The frontend never receives the Supabase service key, the Brevo key or payment secrets.
