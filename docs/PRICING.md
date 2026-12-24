# StoreKholo pricing

This is how the default plans were priced. Prices are in Pakistani rupees and can be changed any time under Super admin → Plans.

## What it costs to run StoreKholo

Checked in December 2026. Converted at about Rs 300 per US dollar, which leaves room for exchange-rate changes and the tax and bank charges on international card payments.

| Service | Plan | Monthly cost | What it covers |
| --- | --- | --- | --- |
| Supabase | Pro | $25 (Rs 7,500) | Database (8 GB), file storage (100 GB), 250 GB transfer, 100,000 monthly users, sign-in. The free plan pauses after a week without visits, so it is only for testing. |
| Render | Starter web service | $7 (Rs 2,100) | The API. The free service sleeps when idle, which makes the first request slow. |
| Brevo | Free, then Starter | $0 to $9 (Rs 0 to 2,700) | Free sends 300 emails a day. Starter removes the daily cap from about 5,000 emails a month. |
| Cloudflare | Free | $0 | DNS, CDN and the website. Custom domains for stores: the first 100 are free, then $0.10 each per month. |
| storekholo.pk domain | Yearly | About Rs 200 a month | |

**Fixed cost: about Rs 10,000 to 12,500 a month**, whether you have 1 store or 200.

Each extra store adds very little: roughly 3 to 4 emails per order (confirmation, confirmed, shipped, owner alert), product images in storage, and one custom domain on the bigger plans. Even a busy store with 300 orders a month adds only about Rs 300 to 500 in email and storage.

## The plans

| Plan | Price | Products | Team | Own domain | Notes |
| --- | --- | --- | --- | --- | --- |
| Free trial | Free for 14 days | 10 | 0 | No | Once per owner, cannot be renewed. Lets people try before paying. |
| Starter | Rs 1,999 / month | 100 | 1 | No | For sellers moving from WhatsApp and Instagram. |
| Business | Rs 4,499 / month | 1,000 | 3 | Yes | Marked "Most popular". Own domain is the main reason to upgrade. |
| Pro | Rs 8,999 / month | 10,000 | 10 | Yes | Large catalogues and teams. |

Every paid plan also has a **yearly** version at 10 times the monthly price (2 months free): Starter yearly Rs 19,990, Business yearly Rs 44,990, Pro yearly Rs 89,990. Yearly payments bring cash in early and mean fewer receipts to check. The pricing page and Plan and billing have a Monthly / Yearly switch. Yearly plans are added by `supabase/migrations/20261226000009_yearly_plans.sql`, which copies the limits from the monthly plans and prices them at 10 months.

Orders are unlimited on every plan, because limiting orders would punish owners for selling well.

## Why these prices

- **Break-even is low.** Five Starter stores, or three Business stores, cover the fixed cost. Everything after that is profit apart from the small per-store cost.
- **Healthy margin.** At 50 stores split across the plans, income is about Rs 160,000 a month against about Rs 25,000 in costs, which is roughly 85% margin before your own time for support and payment checks.
- **Room under the competition.** International platforms cost $29 or more a month (over Rs 8,000) and need an international card. Local bank, Easypaisa and JazzCash payment is a real advantage.
- **Simple steps.** Each plan is about twice the one below and unlocks one clear thing: more products, a team, then your own domain.

## Limits that are enforced

| Limit | Where it is checked | Where it is set |
| --- | --- | --- |
| Products per store | Adding or importing products | Plan → Product limit |
| Team members per store | Team page and changing a customer's role | Plan → Team member limit |
| Own domain | Domain page | Plan → Includes custom domain |
| Free trial once per owner | Creating a store | Plan → Free trial plan |
| Stores per owner | Creating a store | Super admin → Plans → Stores per owner (default 3), or per person on the Users page |

Super admins have no store limit.

## When to raise prices or upgrade services

- More than about 250 emails a day: move Brevo to Starter ($9).
- More than 100 stores with their own domain: Cloudflare charges $0.10 per extra domain each month, which is still tiny per store.
- The API feels slow or uses more than 512 MB of memory: move Render to Standard ($25).
- The database grows past 8 GB: Supabase charges $0.125 per extra GB.

## Sources

- Supabase pricing: https://supabase.com/pricing
- Brevo pricing: https://www.brevo.com/pricing/
- Render pricing: https://render.com/pricing
- Cloudflare for SaaS plans: https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/
