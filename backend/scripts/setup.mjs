import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { stdin, stdout, argv, exit } from 'node:process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..');
const BACKEND_ENV = process.env.SETUP_BACKEND_ENV ?? join(ROOT, 'backend', '.env');
const FRONTEND_ENV = process.env.SETUP_FRONTEND_ENV ?? join(ROOT, 'frontend', '.env.local');
const MIGRATIONS = join(ROOT, 'supabase', 'migrations');
const SEED = join(ROOT, 'supabase', 'seed.sql');
const args = new Set(argv.slice(2));
const MODE = args.has('--migrate-only') ? 'migrate' : args.has('--make-admin') ? 'admin' : 'setup';

const c = { bold: (s) => `\x1b[1m${s}\x1b[0m`, green: (s) => `\x1b[32m${s}\x1b[0m`, yellow: (s) => `\x1b[33m${s}\x1b[0m`, red: (s) => `\x1b[31m${s}\x1b[0m`, dim: (s) => `\x1b[2m${s}\x1b[0m` };
const rl = createInterface({ input: stdin, terminal: false });
const pending = [];
const buffered = [];
let closed = false;
rl.on('line', (line) => (pending.length ? pending.shift()(line) : buffered.push(line)));
rl.on('close', () => {
  closed = true;
  while (pending.length) pending.shift()('');
});
function nextLine(prompt) {
  stdout.write(prompt);
  if (buffered.length) {
    const line = buffered.shift();
    stdout.write('\n');
    return Promise.resolve(line);
  }
  if (closed) {
    stdout.write('\n');
    return Promise.resolve('');
  }
  return new Promise((resolve) => pending.push(resolve));
}

function readEnv(file) {
  const values = {};
  if (!existsSync(file)) return values;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m) values[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
  }
  return values;
}

function writeEnv(file, updates, template) {
  const existing = existsSync(file) ? readFileSync(file, 'utf8') : existsSync(template) ? readFileSync(template, 'utf8') : '';
  const seen = new Set();
  const lines = existing.split(/\r?\n/).map((line) => {
    const m = /^\s*([A-Z0-9_]+)\s*=/.exec(line);
    if (!m || !(m[1] in updates)) return line;
    seen.add(m[1]);
    return `${m[1]}=${quote(updates[m[1]])}`;
  });
  for (const [k, v] of Object.entries(updates)) if (!seen.has(k)) lines.push(`${k}=${quote(v)}`);
  writeFileSync(file, `${lines.join('\n').replace(/\n+$/, '')}\n`);
}

function quote(v) {
  const s = String(v ?? '');
  return /[\s#"]/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s;
}

async function ask(question, fallback = '', { secret = false } = {}) {
  const shown = fallback ? (secret ? c.dim(' [saved, press Enter to keep]') : c.dim(` [${fallback}]`)) : '';
  const answer = (await nextLine(`${question}${shown}: `)).trim();
  return answer || fallback;
}

async function yes(question, fallback = true) {
  const answer = (await nextLine(`${question} ${c.dim(fallback ? '[Y/n]' : '[y/N]')}: `)).trim().toLowerCase();
  if (!answer) return fallback;
  return answer.startsWith('y');
}

function refFromConnection(url) {
  try {
    const u = new URL(url);
    const fromUser = /^postgres\.([a-z0-9]{15,})$/.exec(decodeURIComponent(u.username))?.[1];
    const fromHost = /^db\.([a-z0-9]{15,})\.supabase\.co$/.exec(u.hostname)?.[1];
    return fromUser ?? fromHost ?? null;
  } catch {
    return null;
  }
}

async function connectionString(saved) {
  console.log(`\n${c.bold('1. Database')}`);
  console.log(c.dim('In Supabase open your project, press "Connect" at the top, choose "Session pooler" and copy the URI.'));
  let url = await ask('Paste the connection string', saved && !saved.includes('localhost') ? saved : '', { secret: Boolean(saved) });
  if (!url) {
    console.log(c.red('A connection string is needed.'));
    exit(1);
  }
  if (url.includes('[YOUR-PASSWORD]')) {
    const password = await ask('Database password (Supabase → Project Settings → Database)');
    url = url.replace('[YOUR-PASSWORD]', encodeURIComponent(password));
  }
  return url;
}

async function supabaseApi(token, path, init = {}) {
  const res = await fetch(`https://api.supabase.com/v1${path}`, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(init.headers ?? {}) } });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase API ${res.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

const SIGNATURES = {
  '20261130000001_core_schema.sql': `select to_regclass('store.products') is not null`,
  '20261130000002_functions.sql': `select to_regprocedure('store.touch_updated_at()') is not null`,
  '20261130000003_row_level_security.sql': `select exists (select 1 from pg_policies where schemaname = 'store')`,
  '20261130000004_storage.sql': `select exists (select 1 from storage.buckets where id = 'product-media')`,
  '20261224000005_multi_store.sql': `select to_regclass('store.stores') is not null`,
  '20261225000006_storekholo_brand.sql': `select exists (select 1 from store.platform_settings where key = 'platform' and value->>'name' <> 'HK Store')`,
  '20261225000007_email_templates_v2.sql': `select exists (select 1 from store.email_templates where key = 'platform_store_created')`,
  '20261226000008_plans_and_limits.sql': `select exists (select 1 from information_schema.columns where table_schema = 'store' and table_name = 'plans' and column_name = 'is_trial')`,
  '20261226000009_yearly_plans.sql': `select exists (select 1 from store.plans where name like '% yearly')`,
  '20261227000010_managed_services.sql': `select to_regclass('store.service_requests') is not null`,
};

async function detect(client, file) {
  const sql = SIGNATURES[file];
  if (!sql) return false;
  try {
    const { rows } = await client.query(sql);
    return Object.values(rows[0])[0] === true;
  } catch {
    return false;
  }
}

async function migrate(client, { seed }) {
  console.log(`\n${c.bold('Database tables')}`);
  await client.query(`create schema if not exists store`);
  const hadTracker = (await client.query(`select to_regclass('store.schema_migrations') is not null as ok`)).rows[0].ok;
  await client.query(`create table if not exists store.schema_migrations (name text primary key, applied_at timestamptz not null default now())`);
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();
  if (!hadTracker) {
    const existing = (await client.query(`select to_regclass('store.stores') is not null as ok`)).rows[0].ok;
    if (existing) {
      console.log(c.dim('Found existing StoreKholo tables. Working out which updates they already have…'));
      for (const f of files) if (await detect(client, f)) await client.query(`insert into store.schema_migrations (name) values ($1) on conflict do nothing`, [f]);
    }
  }
  const applied = new Set((await client.query(`select name from store.schema_migrations`)).rows.map((r) => r.name));
  let ran = 0;
  for (const f of files) {
    if (applied.has(f)) continue;
    process.stdout.write(`  ${f} … `);
    try {
      await client.query('begin');
      await client.query(readFileSync(join(MIGRATIONS, f), 'utf8'));
      await client.query(`insert into store.schema_migrations (name) values ($1)`, [f]);
      await client.query('commit');
      console.log(c.green('done'));
      ran++;
    } catch (error) {
      await client.query('rollback');
      console.log(c.red('failed'));
      console.log(c.red(`  ${error.message}`));
      console.log(c.yellow('Nothing from this file was saved. Fix the problem above and run the command again; finished files are skipped.'));
      return false;
    }
  }
  if (seed && !applied.has('seed.sql')) {
    process.stdout.write('  demo store (seed.sql) … ');
    await client.query('begin');
    try {
      await client.query(readFileSync(SEED, 'utf8'));
      await client.query(`insert into store.schema_migrations (name) values ('seed.sql')`);
      await client.query('commit');
      console.log(c.green('done'));
    } catch (error) {
      await client.query('rollback');
      console.log(c.yellow(`skipped (${error.message})`));
    }
  }
  console.log(ran ? c.green(`  ${ran} update${ran === 1 ? '' : 's'} applied.`) : c.green('  Everything is already up to date.'));
  return true;
}

async function makeAdmin(client, email) {
  const { rowCount } = await client.query(`update store.profiles set platform_role = 'super_admin' where lower(email::text) = lower($1)`, [email]);
  if (rowCount) console.log(c.green(`  ${email} is now a super admin.`));
  else console.log(c.yellow(`  No account with ${email} yet. Sign up on the website with this email, then run: npm run make-admin -- ${email}`));
}

function tsl(url) {
  return /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false };
}

function confirmTemplate(kind) {
  const action = kind === 'recovery' ? 'Reset my password' : 'Confirm my email';
  const intro = kind === 'recovery' ? 'Someone asked to reset the password for your account. If it was not you, ignore this email.' : 'Thanks for signing up. Please confirm your email address to finish creating your account.';
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px"><h2>${action}</h2><p>${intro}</p><p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=${kind === 'recovery' ? 'recovery' : 'email'}" style="display:inline-block;background:#6d3bff;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">${action}</a></p><p style="color:#888;font-size:12px">This link works once.</p></div>`;
}

async function main() {
  const backend = readEnv(BACKEND_ENV);
  const frontend = readEnv(FRONTEND_ENV);

  if (MODE !== 'setup') {
    const url = process.env.DATABASE_URL || backend.DATABASE_URL;
    if (!url) {
      console.log(c.red('No DATABASE_URL found. Run npm run setup first, or set DATABASE_URL.'));
      exit(1);
    }
    const client = new pg.Client({ connectionString: url, ssl: tsl(url) });
    await client.connect();
    if (MODE === 'migrate') await migrate(client, { seed: false });
    else await makeAdmin(client, argv.slice(2).find((a) => a.includes('@')) ?? (await ask('Email of the account to make super admin')));
    await client.end();
    rl.close();
    return;
  }

  console.log(c.bold('\nStoreKholo setup'));
  console.log(c.dim('Answers are saved in backend/.env and frontend/.env.local, so next time just press Enter.\n'));

  const dbUrl = await connectionString(backend.DATABASE_URL);
  const ref = refFromConnection(dbUrl);
  const supabaseUrl = ref ? `https://${ref}.supabase.co` : await ask('Supabase project URL (https://xxxx.supabase.co)', backend.SUPABASE_URL);
  if (ref) console.log(c.green(`  Project found: ${supabaseUrl}`));

  console.log(`\n${c.bold('2. Keys')}`);
  console.log(c.dim('Optional shortcut: a Supabase access token fills in the keys and sign-in settings for you. Create one at supabase.com/dashboard/account/tokens. Leave empty to paste the keys yourself.'));
  const token = await ask('Supabase access token (sbp_…)', '', { secret: false });
  let anon = frontend.VITE_SUPABASE_ANON_KEY && !frontend.VITE_SUPABASE_ANON_KEY.includes('your-') && frontend.VITE_SUPABASE_URL === supabaseUrl ? frontend.VITE_SUPABASE_ANON_KEY : '';
  let service = backend.SUPABASE_URL === supabaseUrl ? backend.SUPABASE_SERVICE_ROLE_KEY ?? '' : '';
  if (token && ref) {
    try {
      const keys = await supabaseApi(token, `/projects/${ref}/api-keys`);
      anon = keys.find((k) => k.name === 'anon')?.api_key ?? anon;
      service = keys.find((k) => k.name === 'service_role')?.api_key ?? service;
      console.log(c.green('  Keys fetched from Supabase.'));
    } catch (e) {
      console.log(c.yellow(`  Could not fetch keys automatically (${e.message}). Paste them instead.`));
    }
  }
  if (!anon) anon = await ask('anon / publishable key (Project Settings → API Keys)');
  if (!service) service = await ask('service_role / secret key (same page, keep it private)');

  console.log(`\n${c.bold('3. Where will it run?')}`);
  const live = (await ask('Type 1 for this computer only, 2 for the live website', backend.PLATFORM_ROOT_DOMAIN && backend.PLATFORM_ROOT_DOMAIN !== 'localhost' ? '2' : '1')) === '2';
  let root = 'localhost';
  let site = 'http://localhost:5173';
  let api = 'http://localhost:4000';
  let pathStores = false;
  if (live) {
    console.log(c.dim('No domain yet? Type your Cloudflare Pages address, for example storekholo.pages.dev. Stores then open at storekholo.pages.dev/s/storename.'));
    root = (await ask('Your main domain', backend.PLATFORM_ROOT_DOMAIN && backend.PLATFORM_ROOT_DOMAIN !== 'localhost' ? backend.PLATFORM_ROOT_DOMAIN : 'storekholo.pages.dev')).replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    site = `https://${root}`;
    pathStores = /\.(pages|workers)\.dev$|\.onrender\.com$/.test(root);
    api = await ask('API address', backend.API_URL && !backend.API_URL.includes('localhost') ? backend.API_URL : pathStores ? 'https://storekholo-api.onrender.com' : `https://api.${root}`);
  }

  console.log(`\n${c.bold('4. Emails (optional)')}`);
  const brevo = await ask('Brevo API key (xkeysib-…), Enter to skip', backend.BREVO_API_KEY ?? '', { secret: Boolean(backend.BREVO_API_KEY) });
  const sender = await ask('Sender email verified in Brevo', backend.BREVO_SENDER_EMAIL ?? `orders@${live ? root : 'storekholo.pk'}`);
  const adminEmail = await ask('Your email (becomes super admin and gets platform alerts)', backend.ADMIN_NOTIFICATION_EMAIL ?? '');
  const seed = await yes('Add the "Halkon" demo store with sample products?', false);

  writeEnv(BACKEND_ENV, {
    NODE_ENV: live ? 'production' : 'development',
    SITE_URL: site,
    API_URL: api,
    ADMIN_URL: `${site}/admin`,
    CORS_ORIGINS: live ? (pathStores ? site : `${site},https://*.${root}`) : 'http://localhost:5173,http://*.localhost:5173',
    DATABASE_URL: dbUrl,
    DATABASE_SSL: /localhost|127\.0\.0\.1/.test(dbUrl) ? 'false' : 'true',
    SUPABASE_URL: supabaseUrl,
    SUPABASE_SERVICE_ROLE_KEY: service,
    PLATFORM_ROOT_DOMAIN: root,
    STORE_URL_TEMPLATE: live ? (pathStores ? `${site}/s/{slug}` : '') : 'http://{slug}.localhost:5173',
    BREVO_API_KEY: brevo,
    BREVO_SENDER_EMAIL: sender,
    ...(adminEmail ? { ADMIN_NOTIFICATION_EMAIL: adminEmail } : {}),
    EMAIL_WORKER_ENABLED: 'true',
  }, join(ROOT, 'backend', '.env.example'));
  writeEnv(FRONTEND_ENV, {
    VITE_API_URL: api,
    VITE_SITE_URL: site,
    VITE_SUPABASE_URL: supabaseUrl,
    VITE_SUPABASE_ANON_KEY: anon,
    VITE_PLATFORM_URL: site,
    VITE_PLATFORM_ROOT_DOMAIN: root,
    VITE_STORE_URL_TEMPLATE: live ? (pathStores ? `${site}/s/{slug}` : `https://{slug}.${root}`) : 'http://{slug}.localhost:5173',
  }, join(ROOT, 'frontend', '.env.example'));
  console.log(c.green('\n  Saved backend/.env and frontend/.env.local'));

  const client = new pg.Client({ connectionString: dbUrl, ssl: tsl(dbUrl) });
  try {
    await client.connect();
  } catch (e) {
    console.log(c.red(`\nCould not connect to the database: ${e.message}`));
    console.log(c.yellow('Check the password, and use the "Session pooler" string from the Connect button.'));
    rl.close();
    exit(1);
  }
  const ok = await migrate(client, { seed });
  if (ok && adminEmail) {
    console.log(`\n${c.bold('Super admin')}`);
    await makeAdmin(client, adminEmail);
  }
  await client.end();

  if (token && ref) {
    console.log(`\n${c.bold('Sign-in settings')}`);
    const allow = live ? (pathStores ? [`${site}/**`] : [`${site}/**`, `https://*.${root}/**`, `https://www.${root}/**`]) : ['http://localhost:5173/**', 'http://*.localhost:5173/**'];
    try {
      await supabaseApi(token, `/projects/${ref}/config/auth`, {
        method: 'PATCH',
        body: JSON.stringify({
          site_url: site,
          uri_allow_list: allow.join(','),
          mailer_subjects_confirmation: 'Confirm your email',
          mailer_templates_confirmation_content: confirmTemplate('confirmation'),
          mailer_subjects_recovery: 'Reset your password',
          mailer_templates_recovery_content: confirmTemplate('recovery'),
        }),
      });
      console.log(c.green(`  Site address, allowed web addresses and email links set for ${site}.`));
    } catch (e) {
      console.log(c.yellow(`  Could not update sign-in settings (${e.message}). Set them by hand: see docs/SETUP.md.`));
    }
  } else {
    console.log(c.yellow('\nSkipped sign-in settings (no access token). See docs/SETUP.md for the 2 settings to copy by hand.'));
  }

  console.log(`\n${c.bold(c.green('All done.'))} Start the app:`);
  console.log('  cd backend && npm run dev');
  console.log('  cd frontend && npm run dev');
  console.log(c.dim('\nAfter pulling new code later, run only: cd backend && npm run db:migrate'));
  rl.close();
}

main().catch((e) => {
  console.error(c.red(e.stack ?? String(e)));
  rl.close();
  exit(1);
});
