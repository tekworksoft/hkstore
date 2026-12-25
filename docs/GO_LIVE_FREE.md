# Go live for free, without a domain

You do not need to buy a domain to start. Everything runs on free addresses:

| What | Free address |
| --- | --- |
| Main website, sign-up, dashboards, super admin | `https://storekholo.pages.dev` |
| Each store | `https://storekholo.pages.dev/s/storename` |
| API (backend) | `https://storekholo-api.netlify.app` |

Every change you merge into the `main` branch on GitHub goes live by itself in about 3 to 5 minutes, including database updates. When you buy a domain later, see "When you buy a domain" at the end: you change a few settings and every store moves to `storename.yourdomain.pk`.

| Part | Free service |
| --- | --- |
| Website, dashboards, stores | Cloudflare Pages |
| API | Netlify Functions (free, no card) |
| Database, sign-in, images | Supabase (free project) |
| Emails | Brevo (free, 300 a day) |
| Tests and database updates | GitHub Actions |

Create free accounts on Cloudflare, Netlify and Brevo. None of them asks for a card. Sign in to Cloudflare and Netlify **with GitHub** so they can see your repository.

---

## Step 1. Put the code on the `main` branch

On GitHub open the repository → **Pull requests → New pull request** → base `main`, compare `claude/sharp-cerf-k67nfi` → **Create pull request** → **Merge**.

## Step 2. Brevo sender (emails)

Without a domain, Brevo sends from an address you own, such as your Gmail.

1. Brevo → **Senders, Domains & Dedicated IPs → Senders → Add a sender**. Enter your name and your Gmail address, then click the link Brevo emails you.
2. Brevo → **SMTP & API → API Keys** → create a key (starts with `xkeysib-`). Make sure it has the **Transactional / Email** permission.
3. Brevo → **SMTP & API → SMTP** → note the SMTP login and create an **SMTP key** (starts with `xsmtpsib-`).

Emails from a Gmail address through Brevo can land in spam more often. This improves once you have a domain and authenticate it in Brevo.

## Step 3. Supabase (database and sign-in)

On your computer, in the project folder:

```
cd backend
npm install
npm run setup
```

- Paste the **Session pooler** connection string (Supabase → **Connect** → Session pooler).
- At "Where will it run?" type **2**.
- At "Your main domain" press Enter to keep `storekholo.pages.dev`, and press Enter again for the API address `https://storekholo-api.netlify.app`.
- Give your Gmail as the sender email.

This creates every table, makes you super admin and, with an access token, sets the sign-in web addresses.

Then make sign-up and password emails reliable: Supabase → **Authentication → Emails → SMTP Settings** → enable custom SMTP:

- Host `smtp-relay.brevo.com`, port `587`
- Username: the Brevo SMTP login
- Password: the Brevo SMTP key
- Sender email: the Gmail you verified in Brevo, sender name `StoreKholo`

## Step 4. API on Netlify

1. Netlify → **Add new project → Import an existing project → GitHub** → choose the repository.
2. Netlify reads `netlify.toml` by itself. Leave every build box as it is, and set **Project name** to `storekholo-api` (gives `storekholo-api.netlify.app`; if it is taken, pick another name and use that address everywhere this guide says `storekholo-api.netlify.app`).
3. Under **Environment variables**, choose **Import from a .env file** and paste this, with your own values in place of the `xxx`:

   ```
   DATABASE_URL=xxx
   SUPABASE_URL=https://xxx.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=xxx
   BREVO_API_KEY=xxx
   BREVO_SENDER_EMAIL=xxx
   BREVO_SENDER_NAME=StoreKholo
   ADMIN_NOTIFICATION_EMAIL=xxx
   EMAIL_WORKER_ENABLED=true
   SITE_URL=https://storekholo.pages.dev
   API_URL=https://storekholo-api.netlify.app
   ADMIN_URL=https://storekholo.pages.dev/admin
   CORS_ORIGINS=https://storekholo.pages.dev
   PLATFORM_ROOT_DOMAIN=storekholo.pages.dev
   STORE_URL_TEMPLATE=https://storekholo.pages.dev/s/{slug}
   STORE_CURRENCY=PKR
   PAYMENT_PROVIDERS=manual
   ```

   - `DATABASE_URL`: the **Session pooler** string with your password (the same one `npm run setup` saved in `backend/.env`).
   - `SUPABASE_SERVICE_ROLE_KEY`: Supabase → Project Settings → API Keys → secret / service_role. It stays on Netlify only, never in the website.
   - Do **not** add `NODE_ENV`, `PORT` or `SUPABASE_JWT_SECRET`.
4. Press **Deploy**. When it says Published, open `https://storekholo-api.netlify.app/health`. You should see `"status":"ok"`.

How it runs on Netlify:

- Emails are sent straight away, at the end of the request that created them (order placed, sign-up, payment approved and so on).
- Every 30 minutes a scheduled job checks plan expiry, cancels unpaid orders that are too old, and retries any email that failed. You can see it under Netlify → **Logs → Functions → cron**.
- Netlify only rebuilds the API when something in `backend/` changes, which saves free credits.

## Step 5. Website on Cloudflare Pages

1. Cloudflare → **Workers & Pages → Create → Pages → Connect to Git** → choose the repository.
2. Project name: **storekholo** (gives `storekholo.pages.dev`; if it is taken, Cloudflare suggests another name: use that address everywhere instead).
3. Production branch `main`, root directory `frontend`, build command `npm run build`, output directory `dist`.
4. Environment variables:

   | Name | Value |
   | --- | --- |
   | `NODE_VERSION` | `22` |
   | `VITE_API_URL` | `https://storekholo-api.netlify.app` |
   | `VITE_SITE_URL` | `https://storekholo.pages.dev` |
   | `VITE_PLATFORM_URL` | `https://storekholo.pages.dev` |
   | `VITE_PLATFORM_ROOT_DOMAIN` | `storekholo.pages.dev` |
   | `VITE_STORE_URL_TEMPLATE` | `https://storekholo.pages.dev/s/{slug}` |
   | `VITE_PLATFORM_NAME` | `StoreKholo` |
   | `VITE_SUPABASE_URL` | `https://<your-project-id>.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | Supabase → API Keys → anon / publishable (never the secret key) |
   | `API_ORIGIN` | `https://storekholo-api.netlify.app` |

5. **Save and Deploy**. Open `https://storekholo.pages.dev`.

## Step 6. Supabase sign-in addresses

If you gave `npm run setup` an access token, this is already done. Otherwise, Supabase → **Authentication → URL Configuration**:

- **Site URL**: `https://storekholo.pages.dev`
- **Redirect URLs**: `https://storekholo.pages.dev/**`

Also set the two email links described in `docs/MULTI_STORE.md` under "Email links that survive link scanners" (the setup does this for you with a token).

## Step 7. Database updates on every release

GitHub → repository → **Settings → Secrets and variables → Actions → New repository secret** → name `DATABASE_URL`, value the Session pooler string.

---

## How updates work from now on

1. Change the code (or ask me to) on a branch.
2. Open a pull request into `main` and merge it.
3. GitHub runs the tests, Cloudflare rebuilds the website, Netlify rebuilds the API, and new database updates are applied.
4. About 3 to 5 minutes later the change is live.

To undo a bad release: Cloudflare Pages → Deployments → previous one → **Rollback**; Netlify → Deploys → previous one → **Publish deploy**.

## Check that everything works

- [ ] `https://storekholo-api.netlify.app/health` shows `"status":"ok"`
- [ ] `https://storekholo.pages.dev` opens the website
- [ ] Sign up with a new email and receive the confirmation email
- [ ] Create a store and open `https://storekholo.pages.dev/s/<store>`
- [ ] Place a test order and receive the order email
- [ ] Super admin → Emails shows that emails are being delivered

## Free limits to know

| Service | Free limit | When to upgrade |
| --- | --- | --- |
| Netlify | 300 credits a month (about 15 per API deploy, plus requests and running time). If they run out, the API pauses until next month | Netlify → Usage shows what is left. When it gets close: add a card on Render (free) or Netlify Personal |
| Supabase | 500 MB database, 1 GB images, no daily backups. A free project pauses after 7 days with no visits | Before real customers depend on it: Pro $25 a month |
| Cloudflare Pages | Unlimited visits, 500 builds a month | Rarely needed |
| Brevo | 300 emails a day | Starter about $9 a month |

Without a domain, owners cannot connect their own domain yet: the Domain page in their dashboard says "Own domains are coming soon".

## When you buy a domain

1. Follow `docs/GO_LIVE_WITH_DOMAIN.md` steps 2 (move the domain to Cloudflare), 4.4–4.5 (point `api.` at the Netlify address, using Netlify → Domain management → Add a domain) and 6 (store addresses Worker). In the Worker file, `PAGES_HOST` stays `storekholo.pages.dev`.
2. In Netlify → Project configuration → Environment variables, change: `SITE_URL` `https://yourdomain.pk`, `API_URL` `https://api.yourdomain.pk`, `ADMIN_URL` `https://yourdomain.pk/admin`, `CORS_ORIGINS` `https://yourdomain.pk,https://www.yourdomain.pk,https://*.yourdomain.pk`, `PLATFORM_ROOT_DOMAIN` `yourdomain.pk`, and delete `STORE_URL_TEMPLATE`.
3. In Cloudflare Pages → Settings → Environment variables, change the `VITE_…` and `API_ORIGIN` values to the new addresses (`VITE_STORE_URL_TEMPLATE` becomes `https://{slug}.yourdomain.pk`) and redeploy.
4. Run `npm run setup` again and type your domain, so Supabase allows the new addresses.

Old `storekholo.pages.dev/s/storename` links keep working.
