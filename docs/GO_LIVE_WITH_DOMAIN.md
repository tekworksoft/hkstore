# Go live with your own domain (later)

> Start with `docs/GO_LIVE_FREE.md` if you do not have a domain yet. Use this guide once you buy one.


This puts StoreKholo live at **storekholo.pk** (with every store at **name.storekholo.pk**) at no cost. After setup, every change you merge into the `main` branch on GitHub goes live by itself within about 5 minutes, including database updates.

| Part | Free service | What runs there |
| --- | --- | --- |
| Website, dashboards, stores | Cloudflare Pages | `frontend` |
| Store addresses (`*.storekholo.pk`) | Cloudflare Workers | `deploy/cloudflare-store-worker.js` |
| API | Render (free web service) | `backend` |
| Database, sign-in, images | Supabase (free project) | your existing project |
| Emails | Brevo (free, 300 a day) | order and sign-up emails |
| Keeping the API awake | UptimeRobot (free) | a check every 5 minutes |
| Tests and database updates | GitHub Actions | `.github/workflows/ci.yml` |

You need free accounts on GitHub (you have it), Cloudflare, Render, Supabase, Brevo and UptimeRobot. Sign in to Render and Cloudflare **with GitHub** so they can see your repository.

---

## Step 1. Put the code on the `main` branch

Everything so far is on the branch `claude/sharp-cerf-k67nfi`. The live site will follow `main`.

1. On GitHub open the repository → **Pull requests → New pull request**.
2. Base: `main`, compare: `claude/sharp-cerf-k67nfi` → **Create pull request** → **Merge**.

From now on: work on any branch, open a pull request, merge it into `main`, and it goes live.

## Step 2. Move storekholo.pk to Cloudflare (DNS only, free)

1. Cloudflare → **Add a domain** → `storekholo.pk` → choose the **Free** plan.
2. Cloudflare shows two nameservers (like `ana.ns.cloudflare.com`). Sign in where you bought storekholo.pk and replace its nameservers with these two.
3. Wait until Cloudflare says the domain is **Active** (minutes to a few hours for `.pk`).

## Step 3. Supabase (database and sign-in)

1. On your computer, in the project folder, run:
   ```
   cd backend
   npm install
   npm run setup
   ```
   Paste the **Session pooler** connection string, give the access token if you have one, and at "Where will it run?" type **2** with `storekholo.pk` and `https://api.storekholo.pk`. This creates or updates every table, makes you super admin and sets the sign-in web addresses.
2. Make sign-up and password emails reliable. Supabase's built-in sender only allows a few emails an hour, so use Brevo for free:
   Supabase → **Authentication → Emails → SMTP Settings** → enable custom SMTP:
   - Host `smtp-relay.brevo.com`, port `587`
   - Username: your Brevo SMTP login (Brevo → SMTP & API → SMTP)
   - Password: a Brevo **SMTP key** (starts with `xsmtpsib-`)
   - Sender email: an address you verified in Brevo, sender name `StoreKholo`

## Step 4. API on Render (free)

1. Render → **New → Blueprint** → choose your repository → it reads `render.yaml` (free plan, Singapore).
2. Fill in the values it asks for:
   - `DATABASE_URL`: the same Session pooler string (with your password)
   - `SUPABASE_URL`: `https://<your-project-id>.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY`: Supabase → Project Settings → API Keys → secret / service_role
   - `BREVO_API_KEY`: Brevo → SMTP & API → API Keys (starts with `xkeysib-`)
   - `ADMIN_NOTIFICATION_EMAIL`: your email
   - Leave `SUPABASE_JWT_SECRET`, `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` empty.
3. Press **Apply**. When the deploy finishes, open `https://<name>.onrender.com/health`. You should see `"status":"ok"`.
4. Render → the service → **Settings → Custom Domains** → add `api.storekholo.pk`. Render shows a target like `storekholo-api.onrender.com`.
5. Cloudflare → `storekholo.pk` → **DNS → Add record**: CNAME, name `api`, target the Render address, **Proxied**.

Render redeploys by itself every time `main` changes.

## Step 5. Website on Cloudflare Pages (free)

1. Cloudflare → **Workers & Pages → Create → Pages → Connect to Git** → choose the repository.
2. Project name: **storekholo** (this gives `storekholo.pages.dev`; if you pick another name, change `PAGES_HOST` in `deploy/cloudflare-store-worker.js`).
3. Production branch `main`, root directory `frontend`, build command `npm run build`, output directory `dist`.
4. Environment variables:

   | Name | Value |
   | --- | --- |
   | `NODE_VERSION` | `22` |
   | `VITE_API_URL` | `https://api.storekholo.pk` |
   | `VITE_SITE_URL` | `https://storekholo.pk` |
   | `VITE_PLATFORM_URL` | `https://storekholo.pk` |
   | `VITE_PLATFORM_ROOT_DOMAIN` | `storekholo.pk` |
   | `VITE_STORE_URL_TEMPLATE` | `https://{slug}.storekholo.pk` |
   | `VITE_PLATFORM_NAME` | `StoreKholo` |
   | `VITE_SUPABASE_URL` | `https://<your-project-id>.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | Supabase → API Keys → anon / publishable (never the secret key) |
   | `API_ORIGIN` | `https://api.storekholo.pk` |

5. **Save and Deploy**. Then **Custom domains → Set up a custom domain** → add `storekholo.pk`, then again for `www.storekholo.pk`.

Pages rebuilds by itself every time `main` changes.

## Step 6. Store addresses like akmart.storekholo.pk

Cloudflare Pages cannot serve every subdomain on its own, so a tiny free Worker passes them to the website.

1. Cloudflare → `storekholo.pk` → **DNS → Add record**: type `AAAA`, name `*`, IPv6 `100::`, **Proxied**.
2. Cloudflare → **Workers & Pages → Create → Create Worker** → name it `storekholo-stores` → **Deploy** → **Edit code**. Delete the sample, paste everything from `deploy/cloudflare-store-worker.js`, and press **Deploy**.
3. In the Worker → **Settings → Domains & Routes → Add → Route**: route `*.storekholo.pk/*`, zone `storekholo.pk`.

Open `https://anything.storekholo.pk`. You should see "Store not found", which means it works. Real stores appear at their own name.

## Step 7. Keep the free API awake

A free Render service sleeps after 15 minutes without visits, and the first visit then takes about a minute. A free monitor prevents that (and keeps the database active too):

1. UptimeRobot → **Add New Monitor** → HTTP(s), URL `https://api.storekholo.pk/health`, interval **5 minutes**.

## Step 8. Database updates on every release

1. GitHub → repository → **Settings → Secrets and variables → Actions → New repository secret**.
2. Name `DATABASE_URL`, value the Session pooler string.

Now every merge into `main` runs the tests and, if they pass, applies only the new database updates.

## Step 9. Brevo sending domain (emails land in the inbox)

Brevo → **Senders, Domains & Dedicated IPs → Domains → Add a domain** → `mail.storekholo.pk` → add the records it shows in Cloudflare DNS (set them to **DNS only**) → **Authenticate**. Then add the sender `orders@mail.storekholo.pk`. See `docs/DEPLOYMENT.md` section 4 for the record list.

---

## How updates work from now on

1. Change the code (or ask me to) on a branch.
2. Open a pull request into `main` and merge it.
3. GitHub runs the tests. Cloudflare rebuilds the website and Render rebuilds the API. If the tests pass, new database updates are applied.
4. About 3 to 5 minutes later the change is live. No copying files, keys or SQL.

To undo a bad release: Cloudflare Pages → Deployments → pick the previous one → **Rollback**; Render → Events → **Rollback** on the previous deploy.

## Free limits to know

| Service | Free limit | When to upgrade |
| --- | --- | --- |
| Render | One always-on service (750 hours a month), 512 MB memory | When the API feels slow: Starter $7 a month |
| Supabase | 500 MB database, 1 GB images, pauses after a week with no activity (the monitor prevents this), no daily backups | Before real customers depend on it: Pro $25 a month |
| Cloudflare Pages | 500 builds a month | Rarely needed |
| Cloudflare Workers | 100,000 store page visits a day | When stores get busy: $5 a month |
| Brevo | 300 emails a day | Starter about $9 a month |
| GitHub Actions | 2,000 minutes a month for private repositories | Rarely needed |

## Check that everything works

- [ ] `https://api.storekholo.pk/health` shows `"status":"ok"`
- [ ] `https://storekholo.pk` opens the website
- [ ] Sign up with a new email and receive the confirmation email
- [ ] Create a store and open `https://<store>.storekholo.pk`
- [ ] Place a test order and receive the order email
- [ ] Super admin → Emails shows "Emails are being delivered"
