# Running StoreKholo in production

This is the runbook for keeping the platform healthy once real merchants pay for it. It covers what runs where, how to watch it, backups and restores, what to do when something breaks, and when to pay for bigger plans.

## 1. What runs where

| Part | Where | What it does |
| --- | --- | --- |
| Website and dashboards | Cloudflare Pages (`frontend/`) | Landing page, every storefront at `/s/<slug>` or a custom domain, owner dashboard, super admin |
| API | Netlify Functions (`backend/`, function `api`) | Every request from the website and the public `/v1` API |
| Scheduled jobs | Netlify scheduled function `cron`, every 30 minutes | Plan expiry and renewal reminders, cancelling unpaid card checkouts, webhook deliveries, abandoned bag reminders, then sending queued emails |
| Database, sign-in, files | Supabase | Postgres (`store` schema), Supabase Auth (including two-step sign-in), Storage for product images and private payment receipts |
| Email | Brevo | Every customer, owner and platform email, sent from the `email_outbox` queue |
| Code and CI | GitHub | Tests on every push, database migrations on `main` |

Every deploy comes from `main`. Netlify only rebuilds the API when files under `backend/` change, so a frontend-only merge shows "Canceled build due to no content change". That is expected.

## 2. Monitoring

### Uptime

`GET https://storekholo-api.netlify.app/health` returns:

```json
{ "status": "ok", "database": "ok", "latencyMs": 12, "queues": { "emails_waiting": 0, "oldest_email_minutes": null, "webhooks_waiting": 0 } }
```

- `status` is `degraded` when an email has waited more than an hour. That usually means the Brevo key is wrong, the daily limit is used up, or the cron stopped.
- Set up a free monitor (for example UptimeRobot or Better Stack) on that address every 5 minutes with a keyword check for `"status":"ok"`, alerting your phone and email.
- Add a second monitor on `https://storekholo.pages.dev/` for the website.

### Logs

- **API errors:** Netlify → the API site → Logs → Functions → `api`. Every 500 is logged with a `requestId`. The user's error response carries the same `requestId` and, for database errors, a `dbCode`.
- **Scheduled jobs:** the same page, function `cron`. A failed job logs `Scheduled <name> failed: <reason>` and the other jobs still run.
- **Email delivery:** super admin → Emails → Delivery status and Sent emails, with retry.
- **Webhooks:** each owner sees delivery attempts and errors on their Developers page.
- **Audit trail:** super admin → Audit log shows important changes across all stores.

### Weekly check (10 minutes)

1. Super admin → Overview: payments waiting, stores ending this week, failed emails.
2. Netlify function logs: repeated 500s.
3. GitHub → Actions: the last CI run is green.
4. Supabase → Reports: database size and connections against your plan limits.

## 3. Backups and restore

Decide this before your first paying merchant.

- **Supabase's own backups.** Paid Supabase plans take daily backups you can restore from the dashboard, and offer point-in-time recovery as an add-on. This is the simplest option and the one to use once you have revenue.
- **Your own copy.** Once a week (or before any risky change), take an encrypted copy on your own computer. Use the **session pooler** connection string from Supabase (Project settings → Database → Connection string):

```bash
pg_dump "$DATABASE_URL" --schema=store --no-owner --no-privileges --format=custom --file=store.dump
gpg --symmetric --cipher-algo AES256 store.dump && rm store.dump
```

Keep the `.gpg` file somewhere private (an encrypted drive or private cloud folder) and the passphrase in your password manager. It holds customer names, addresses and orders, so never put it in Git or a shared folder.

What the `store` schema copy does not include:

- **Sign-in accounts** live in Supabase Auth. Restoring into the same project keeps them. Moving to a new project needs Supabase's Auth migration steps.
- **Uploaded files** (product photos, payment receipts) live in Supabase Storage. Paid plans back these up. On the free plan, download the buckets once a month.

### Restore

Practise once before launch on a spare Supabase project, then once a quarter.

```bash
gpg --decrypt store.dump.gpg > store.dump
pg_restore --clean --if-exists --no-owner --no-privileges --schema=store -d "$DATABASE_URL" store.dump
```

Then run `npm run db:migrate` in `backend/` so newer migrations apply, open `/health`, and check that the latest orders are there.

## 4. When something breaks

| You see | Check first | Usual fix |
| --- | --- | --- |
| Many pages show "We hit a snag" | `/health`, then Netlify function logs | A failed migration or a wrong `DATABASE_URL`. Fix the variable or run `npm run db:migrate`, then redeploy |
| One page fails for everyone | The response's `requestId` and `dbCode` in the browser's Network tab, then the logs | `42703` means a missing column, `42P01` a missing table: the migration did not run on this database |
| "Failed to fetch dynamically imported module" | Nothing. The page reloads itself once after a deploy | If it keeps happening, check that the Cloudflare Pages deploy finished |
| No emails arrive | Super admin → Emails → Delivery status | Brevo key, sender email not verified in Brevo, or the 300-a-day free limit reached |
| Plans not ending or reminders not sent | Netlify logs for `cron` | Make sure the `cron` function shows a schedule under Functions. Super admins can also call `POST /platform/admin/sweep` |
| A merchant's webhook keeps failing | Their Developers page → Deliveries | Their server must answer 2xx within 8 seconds. Deliveries retry 6 times over about 20 hours, then stop; they can retry from that page |
| An owner lost the phone with their authenticator app | Super admin → Users | Confirm it is really them, then Turn off 2-step |

During any incident longer than 15 minutes, put a short message in the announcement bar (super admin → Website and colours).

## 5. Security routine

- The Supabase service role key, Brevo key and database password live only in Netlify environment variables and GitHub secrets, never in the frontend or Git.
- Rotate the Brevo key and database password if anyone with access leaves.
- Every super admin turns on two-step sign-in (Account → Security). The server enforces it once it is on.
- Payment receipts are in a private bucket and are only served to the store's staff and super admins.
- Merchant API keys are stored as hashes and shown once. Webhooks only go to public `https` addresses, never private networks, and are signed with HMAC-SHA256.
- Staff only open the areas their owner allows. The server checks this on every request.
- Review super admin → Audit log after any suspicious report.

## 6. Limits and when to upgrade

The free tiers are enough for launch and the first paying merchants. Check current prices on each provider's site before upgrading.

| Service | Free limit to watch | Upgrade when |
| --- | --- | --- |
| Supabase | 500 MB database, 1 GB file storage. Free projects pause after a week with no activity; the 30-minute cron keeps them active | The database passes about 400 MB, you want daily backups and point-in-time recovery, or merchants upload many photos |
| Brevo | 300 emails a day | More than about 200 a day for a week. Order emails matter most, so turn off abandoned bag reminders first if you get close |
| Netlify | Monthly function invocations and run time | Usage passes about 70% in Netlify → Usage |
| Cloudflare Pages | Generous free bandwidth and builds | Rarely needed |

At thousands of merchants, run the API as an always-on container (`npm run build && npm start` in `backend/`, where in-process timers replace the Netlify cron), move Supabase to a larger compute size, and use its connection pooler.

## 7. Releasing changes

1. Work on a branch. CI runs backend unit and end-to-end tests, plus the frontend type check, tests and build.
2. Merge to `main`. CI applies new migrations when the `DATABASE_URL` secret is set, Netlify deploys the API and Cloudflare deploys the website.
3. After the deploy, open `/health`, the landing page, one storefront and one dashboard page.
4. Migrations only add tables or columns, so the old API keeps working during a deploy. Never drop a column in the same release that stops using it.
