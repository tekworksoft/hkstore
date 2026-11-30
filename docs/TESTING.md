# Testing and validation report

Everything below was run on 30 Nov 2026 in a Linux container with Node 22.23, PostgreSQL 16.15 and Chromium (Playwright 1.63). Items that were **not** verified are listed at the end.

## Automated suites (in the repository)

| Suite | Command | Result |
|---|---|---|
| Backend unit tests (pricing calculator, CSV, SQL builders, template escaping, Stripe signature verification) | `cd backend && npm test` | **16 / 16 passed** |
| Backend end-to-end against real Postgres with the real migrations | `cd backend && npm run test:e2e` | **14 / 14 passed** |
| Frontend unit tests (formatting, query builder, srcset, field parsing, DataTable) | `cd frontend && npm test` | **10 / 10 passed** |
| Backend type check + production build | `npm run lint && npm run build` | Passed |
| Frontend type check + production build | `npm run build` | Passed |

### What the e2e suite covers

Health, store bootstrap and sitemap · catalogue listing, category tree filtering, sale filter, full-text search, product detail with 12 variants, 404 and pagination validation · guest cart, stock-limit rejection, invalid and valid discount codes, server quote, `expectedTotal` mismatch rejection (409), order placement, stock decrement, discount usage count, cart cleared, order by token and tracking (and a wrong email → 404) · 401 without a token, 403 for customers on admin routes, 401 for invalid tokens · staff lifecycle: shipping blocked before confirmation, mark paid, illegal transition rejected, processing → shipped → delivered, over-refund rejected, partial then full refund with restock, CSV export, timeline events · cancellation restocks inventory and queues a low-stock alert; logged-in checkout saves the default address · **three concurrent checkouts for the last unit produce exactly one order and two 409s** · Stripe webhook: bad signature 400, valid 200, replay deduplicated, order marked paid · profile update ignores attempts to self-assign the `admin` role · wishlist, verified review moderation and rating aggregation · guest-cart merge on sign-in · generic CRUD validation (empty, unknown field, duplicate slug → 409), product create/edit with an inventory ledger entry, CSV import, bulk feature, audit log · reports summary, trend, conversion · email outbox processing and template rendering · support ticket and staff reply.

## Browser validation (Playwright, run from a scratch script, not committed)

**Full purchase flow at 390 × 844 (mobile) and 1440 × 900 (admin):** choose size and colour → add 2 to bag → apply `WELCOME10` → fill the guest address → choose Express → place order ($290 − $29 + $18 = **$279.00**, matching the API) → confirmation page → order tracking. The admin then opens the order, marks it paid, moves it to processing, ships it with tracking, and creates a product with three generated variants, which then appears in storefront search. **No page errors.**

That flow found and fixed one real bug: the discount-code control was a `<form>` nested inside the checkout form, so "Apply" submitted checkout. It is now a non-form control.

**Responsive sweep:** 14 storefront routes at 320, 375, 430, 768, 1024, 1280, 1440, 1920 and 2560 px, plus 13 admin and account routes at 375, 768, 1440 and 2560 px, checking horizontal overflow and console errors. One overflow was found and fixed: visually hidden labels inside scrollable tables escaped their clip container, fixed by making `.table-wrap` a positioning context.

Final sweep result: **0 horizontal-overflow issues and 0 console errors** across all 178 page and width combinations. The only entries were 12 network-idle timeouts. These came from Chromium's HTTP-cache lock when the script opened and closed pages in quick succession, and they did not reproduce when the same pages were loaded individually.

Light and dark themes were checked visually at 1280 px, and the home page at 320 px.

## Performance measurements

- Initial JavaScript: about **131 KB gzipped** (React + Router 101 KB, app shell 20 KB, TanStack Query 11 KB). Supabase JS (61 KB) loads asynchronously. Admin, account, checkout, product and auth pages are separate chunks.
- CSS: 9.6 KB gzipped for the storefront; admin CSS loads only with admin.
- API: catalogue listing with 20 concurrent requests completed in 5–28 ms each against local Postgres.
- Product images are converted to WebP at 1600 px and 640 px on upload and served with `srcset`, lazy loading and explicit dimensions. Static assets are served as `immutable`.

## Not verified here

- **Live Supabase, Brevo, Stripe and Cloudflare integrations.** No credentials were available. These were covered instead by: JWT verification with HS256 test tokens (the JWKS path uses `jose`'s remote key set but was not exercised against a real project), a Brevo client that ran in log-only mode, Stripe webhook verification tested with locally signed payloads (Checkout Session creation and refunds were not called against Stripe), and Pages Functions and `_headers` that were not executed on Cloudflare.
- **Docker image.** There was no Docker daemon, so the Dockerfile was not built.
- **Automated accessibility audit (axe or Lighthouse) and Core Web Vitals on real devices** were not run. Keyboard focus management, labels, ARIA and reduced motion were implemented and spot-checked through the role-based Playwright selectors used in the flow test.
- **Load testing** beyond the concurrency test above.

Run these after deployment as part of the go-live checklist in `DEPLOYMENT.md`.
