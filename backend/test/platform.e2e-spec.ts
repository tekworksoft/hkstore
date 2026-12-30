import { execFileSync } from 'child_process';
import { createHmac, randomUUID } from 'crypto';
import { createServer } from 'http';
import { AddressInfo } from 'net';
import { join } from 'path';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { SignJWT } from 'jose';
import sharp from 'sharp';
import request from 'supertest';

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/hkstore_test';
const SUPABASE_URL = 'http://localhost:54321';
const JWT_SECRET = 'e2e-secret-value-that-is-at-least-32-characters';

Object.assign(process.env, {
  NODE_ENV: 'test',
  SITE_URL: 'http://localhost:5173',
  API_URL: 'http://localhost:4000',
  DATABASE_URL,
  SUPABASE_URL,
  SUPABASE_JWT_SECRET: JWT_SECRET,
  PAYMENT_PROVIDERS: 'manual',
  ADMIN_NOTIFICATION_EMAIL: 'platform@example.com',
  PLATFORM_ROOT_DOMAIN: 'storekholo.test',
  ENABLE_API_DOCS: 'false',
});

import { PlatformService } from '../src/modules/platform/platform.service';
import { CatalogService } from '../src/modules/catalog/catalog.service';
import { DevelopersService } from '../src/modules/developers/developers.service';
import { CartRemindersService } from '../src/modules/cart/cart-reminders.service';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { DatabaseService } from '../src/common/database/database.service';

const sign = (sub: string, email: string, extra: Record<string, unknown> = {}) =>
  new SignJWT({ email, ...extra }).setProtectedHeader({ alg: 'HS256' }).setSubject(sub).setAudience('authenticated')
    .setIssuer(`${SUPABASE_URL}/auth/v1`).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(JWT_SECRET));

describe('Multi-store platform (e2e)', () => {
  let app: NestExpressApplication;
  let db: DatabaseService;
  let http: ReturnType<typeof request>;
  let superToken: string;
  let ownerToken: string;
  let otherToken: string;
  let shopperToken: string;
  let starterId: string;
  let storeId: string;
  let receipt: Buffer;

  const user = async (email: string, superAdmin = false) => {
    const id = randomUUID();
    await db.exec(`insert into auth.users (id, email) values ($1, $2)`, [id, email]);
    if (superAdmin) await db.exec(`update profiles set platform_role = 'super_admin' where id = $1`, [id]);
    return { id, token: await sign(id, email) };
  };
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    execFileSync(join(__dirname, '../../supabase/local/reset.sh'), [DATABASE_URL], { stdio: 'pipe' });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ rawBody: true, logger: ['error'] });
    configureApp(app);
    await app.init();
    db = app.get(DatabaseService);
    http = request(app.getHttpServer());
    superToken = (await user('boss@storekholo.test', true)).token;
    ownerToken = (await user('ali@example.com')).token;
    otherToken = (await user('sara@example.com')).token;
    shopperToken = (await user('shopper@example.com')).token;
    starterId = (await db.one(`select id from plans where name = 'Starter'`)).id;
    receipt = await sharp({ create: { width: 40, height: 60, channels: 3, background: '#ffffff' } }).png().toBuffer();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('lists plans publicly and checks store addresses', async () => {
    const info = await http.get('/platform/public').expect(200);
    expect(info.body.plans.map((p: any) => p.name)).toEqual(['Free trial', 'Starter', 'Business', 'Pro', 'Starter yearly', 'Business yearly', 'Pro yearly']);
    const yearly = info.body.plans.find((p: any) => p.name === 'Business yearly');
    expect(yearly).toMatchObject({ duration_days: 365, max_staff: 3, custom_domain: true });
    expect(Number(yearly.price)).toBe(44990);
    expect((await http.get('/platform/slug-available?slug=halkon')).body.available).toBe(false);
    expect((await http.get('/platform/slug-available?slug=admin')).body.available).toBe(false);
    expect((await http.get('/platform/slug-available?slug=ali-fashion')).body.available).toBe(true);
  });

  it('lets a new owner open a store that waits for payment', async () => {
    await http.post('/platform/stores').send({ name: 'Ali Fashion', slug: 'ali-fashion', planId: starterId }).expect(401);
    const created = await http.post('/platform/stores').set(auth(ownerToken)).send({ name: 'Ali Fashion', slug: 'Ali-Fashion', planId: starterId }).expect(201);
    storeId = created.body.id;
    expect(created.body.slug).toBe('ali-fashion');
    expect(created.body.status).toBe('pending_payment');
    expect(created.body.storefrontUrl).toBe('https://ali-fashion.storekholo.test');
    await http.post('/platform/stores').set(auth(otherToken)).send({ name: 'Copy', slug: 'ali-fashion', planId: starterId }).expect(409);

    const mine = await http.get('/platform/my-stores').set(auth(ownerToken)).expect(200);
    expect(mine.body).toHaveLength(1);
    expect(mine.body[0].role).toBe('owner');

    const settings = await http.get('/admin/settings').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').expect(200);
    expect(settings.body.store.value.name).toBe('Ali Fashion');
    expect(settings.body.store.value.currency).toBe('PKR');
  });

  it('keeps an unpaid storefront closed to shoppers but open to its owner', async () => {
    const closed = await http.get('/catalog/products').set('x-store-host', 'ali-fashion.storekholo.test').expect(423);
    expect(closed.body.details.name).toBe('Ali Fashion');
    await http.get('/catalog/products').set('x-store-host', 'ali-fashion.storekholo.test').set(auth(ownerToken)).expect(200);
    const boot = await http.get('/store/bootstrap').set('x-store-host', 'ali-fashion.storekholo.test').expect(200);
    expect(boot.body.store.status).toBe('pending_payment');
    await http.get('/catalog/products').set('x-store-host', 'unknown-shop.storekholo.test').expect(404);
  });

  it('isolates catalogue, orders and admin access between stores', async () => {
    const product = await http.post('/admin/products').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion')
      .send({ title: 'Lawn Suit', price: 4500, status: 'active', variants: [{ sku: 'LAWN-1', stock: 5 }] }).expect(201);
    expect(product.body.store_id).toBe(storeId);

    const halkon = await http.get('/catalog/products?pageSize=100').set('x-store-slug', 'halkon').expect(200);
    expect(halkon.body.items.some((p: any) => p.title === 'Lawn Suit')).toBe(false);
    const own = await http.get('/admin/products').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').expect(200);
    expect(own.body.items.map((p: any) => p.title)).toEqual(['Lawn Suit']);

    await http.get('/admin/orders').set(auth(ownerToken)).set('x-store-slug', 'halkon').expect(403);
    await http.get('/admin/orders').set(auth(otherToken)).set('x-store-slug', 'ali-fashion').expect(403);
    await http.get('/admin/orders').set(auth(ownerToken)).expect(400);

    const halkonProduct = (await db.one(`select id from products where store_id = (select id from stores where slug = 'halkon') limit 1`)).id;
    await http.get(`/admin/products/${halkonProduct}`).set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').expect(404);

    await http.post('/admin/discounts').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').send({ code: 'WELCOME10', type: 'percentage', value: 15 }).expect(201);
    const codes = await http.get('/admin/discounts').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').expect(200);
    expect(codes.body.items).toHaveLength(1);
  });

  it('enforces the plan product limit', async () => {
    await db.exec(`update plans set max_products = 1 where id = $1`, [starterId]);
    const blocked = await http.post('/admin/products').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').send({ title: 'Second', price: 10 }).expect(403);
    expect(blocked.body.message).toContain('up to 1 products');
    await db.exec(`update plans set max_products = 100 where id = $1`, [starterId]);
  });

  it('collects a payment receipt and lets the super admin approve it', async () => {
    const billing = await http.get('/admin/billing').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').expect(200);
    expect(billing.body.paymentMethods.methods.map((m: any) => m.id)).toEqual(['bank', 'easypaisa', 'jazzcash']);

    await http.post('/admin/billing/payments').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion')
      .field('planId', starterId).field('method', 'easypaisa').field('amount', '2500').expect(400);
    await http.post('/admin/billing/payments').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion')
      .field('planId', starterId).field('method', 'easypaisa').field('amount', '2500').field('reference', 'EP-998877')
      .attach('file', receipt, { filename: 'receipt.png', contentType: 'image/png' })
      .expect(201);
    await http.post('/admin/billing/payments').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion')
      .field('planId', starterId).field('method', 'easypaisa').field('amount', '2500')
      .attach('file', receipt, { filename: 'receipt.png', contentType: 'image/png' })
      .expect(409);
    expect((await db.one(`select status from stores where id = $1`, [storeId])).status).toBe('pending_review');

    await http.get('/platform/admin/overview').set(auth(ownerToken)).expect(403);
    const queue = await http.get('/platform/admin/payments?status=submitted').set(auth(superToken)).expect(200);
    expect(queue.body.items).toHaveLength(1);
    const payment = queue.body.items[0];
    expect(payment.reference).toBe('EP-998877');
    expect(payment.method).toBe('Easypaisa');

    const image = await http.get(`/platform/payments/${payment.id}/receipt`).set(auth(superToken)).expect(200);
    expect(image.headers['content-type']).toContain('image/webp');
    await http.get(`/platform/payments/${payment.id}/receipt`).set(auth(otherToken)).expect(403);

    const approved = await http.post(`/platform/admin/payments/${payment.id}/approve`).set(auth(superToken)).send({ note: 'Verified' }).expect(201);
    expect(approved.body.status).toBe('approved');
    await http.post(`/platform/admin/payments/${payment.id}/approve`).set(auth(superToken)).send({}).expect(409);
    const store = await db.one(`select status, current_period_end from stores where id = $1`, [storeId]);
    expect(store.status).toBe('active');
    const days = (new Date(store.current_period_end).getTime() - Date.now()) / 86_400_000;
    expect(Math.round(days)).toBe(30);

    await http.get('/catalog/products').set('x-store-host', 'ali-fashion.storekholo.test').expect(200);
    const mail = await db.maybeOne(`select 1 from email_outbox where template_key = 'platform_payment_approved' and to_email = 'ali@example.com'`);
    expect(mail).toBeTruthy();
    const submitted = await db.maybeOne(`select 1 from email_outbox where template_key = 'platform_payment_submitted' and to_email = 'platform@example.com'`);
    expect(submitted).toBeTruthy();
  });

  it('lets shoppers buy from the new store with its own currency', async () => {
    const product = await http.get('/catalog/products/lawn-suit').set('x-store-host', 'ali-fashion.storekholo.test').expect(200);
    const cart = await http.post('/cart/items').set('x-store-host', 'ali-fashion.storekholo.test').set(auth(shopperToken)).send({ variantId: product.body.variants[0].id, quantity: 1 }).expect(201);
    expect(cart.body.currency).toBe('PKR');
    await http.post('/cart/items').set('x-store-slug', 'halkon').send({ variantId: product.body.variants[0].id, quantity: 1 }).expect(404);
    const options = await http.get('/checkout/options').set('x-store-host', 'ali-fashion.storekholo.test').expect(200);
    const placed = await http.post('/checkout/orders').set('x-store-host', 'ali-fashion.storekholo.test').set('x-cart-token', cart.body.token).set(auth(shopperToken))
      .send({ email: 'shopper@example.com', shippingAddress: { fullName: 'Ayesha Khan', line1: 'House 12, Street 4', city: 'Lahore', postalCode: '54000', country: 'pk', phone: '+92 300 1234567' }, shippingMethodId: options.body.shippingMethods[0].id, paymentProvider: 'manual' });
    expect(placed.status).toBe(201);
    const orders = await http.get('/admin/orders').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').expect(200);
    expect(orders.body.items.map((o: any) => o.id)).toEqual([placed.body.order.id]);
    const halkonOrders = await http.get('/admin/orders').set(auth(superToken)).set('x-store-slug', 'halkon').expect(200);
    expect(halkonOrders.body.items.some((o: any) => o.id === placed.body.order.id)).toBe(false);
    const customers = await http.get('/admin/customers').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').expect(200);
    const shopper = customers.body.items.find((c: any) => c.email === 'shopper@example.com');
    expect(shopper).toBeTruthy();
    const detail = await http.get(`/admin/customers/${shopper.id}`).set(auth(ownerToken)).set('x-store-slug', 'ali-fashion');
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject({ email: 'shopper@example.com', stats: expect.objectContaining({ order_count: 1 }) });
    expect(detail.body.orders).toHaveLength(1);
    for (const c of customers.body.items) {
      const one = await http.get(`/admin/customers/${c.id}`).set(auth(ownerToken)).set('x-store-slug', 'ali-fashion');
      expect(one.status).toBe(200);
    }
  });

  it('takes a transfer payment with a receipt that the owner approves or rejects', async () => {
    const host = 'ali-fashion.storekholo.test';
    const admin = (path: string) => http.post(path).set(auth(ownerToken)).set('x-store-slug', 'ali-fashion');
    let options = await http.get('/checkout/options').set('x-store-host', host).expect(200);
    expect(options.body.paymentMethods.map((m: any) => m.id)).toEqual(['cod']);
    await http.put('/admin/settings/payments').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion')
      .send({ value: { cod: true, accounts: [{ id: 'a1', type: 'jazzcash', title: 'JazzCash', accountName: 'Ali Khan', accountNumber: '03001234567' }] }, isPublic: true }).expect(200);
    options = await http.get('/checkout/options').set('x-store-host', host).expect(200);
    expect(options.body.paymentMethods.map((m: any) => m.id)).toEqual(['cod', 'jazzcash']);

    const product = await http.get('/catalog/products/lawn-suit').set('x-store-host', host).expect(200);
    const order = async (paymentMethod: string) => {
      const cart = await http.post('/cart/items').set('x-store-host', host).send({ variantId: product.body.variants[0].id, quantity: 1 }).expect(201);
      return http.post('/checkout/orders').set('x-store-host', host).set('x-cart-token', cart.body.token)
        .send({ email: 'guest@example.com', shippingAddress: { fullName: 'Sana Malik', line1: 'House 7, Street 12', city: 'Islamabad', postalCode: '44000', country: 'pk', phone: '+92 300 7654321' }, shippingMethodId: options.body.shippingMethods[0].id, paymentProvider: 'manual', paymentMethod });
    };
    expect((await order('easypaisa')).status).toBe(400);
    const placed = await order('jazzcash');
    expect(placed.status).toBe(201);
    const token = placed.body.order.accessToken;
    const view = await http.get(`/orders/by-token/${token}`).set('x-store-host', host).expect(200);
    expect(view.body).toMatchObject({ payment_method: 'jazzcash', receipt_status: 'none', paymentMethodLabel: 'JazzCash' });
    expect(view.body.paymentAccounts[0]).toMatchObject({ accountNumber: '03001234567' });

    await http.post(`/orders/by-token/${token}/receipt`).set('x-store-host', host).field('reference', 'TID1').expect(400);
    const uploaded = await http.post(`/orders/by-token/${token}/receipt`).set('x-store-host', host)
      .attach('file', receipt, { filename: 'r.png', contentType: 'image/png' }).field('reference', 'TID 7731');
    expect(uploaded.status).toBe(201);
    expect(uploaded.body).toMatchObject({ receipt_status: 'submitted', receipt_reference: 'TID 7731' });
    const orderId = placed.body.order.id;
    const list = await http.get('/admin/orders').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').expect(200);
    expect(list.body.items.find((o: any) => o.id === orderId).receipt_status).toBe('submitted');
    const toCheck = await http.get('/admin/orders?receipt=to_check').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').expect(200);
    expect(toCheck.body.items.map((o: any) => o.id)).toEqual([orderId]);
    const summary = await http.get('/admin/reports/summary').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').expect(200);
    expect(summary.body.pending.receipts_to_check).toBe(1);
    const image = await http.get(`/admin/orders/${orderId}/receipt`).set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').expect(200);
    expect(image.headers['content-type']).toContain('image/webp');
    await http.get(`/admin/orders/${orderId}/receipt`).set(auth(otherToken)).set('x-store-slug', 'ali-fashion').expect(403);

    const rejected = await admin(`/admin/orders/${orderId}/receipt/reject`).send({ note: 'Amount does not match.' }).expect(201);
    expect(rejected.body).toMatchObject({ receipt_status: 'rejected', receipt_note: 'Amount does not match.', payment_status: 'pending', has_receipt: true });
    expect(rejected.body.receipt_path).toBeUndefined();
    await admin(`/admin/orders/${orderId}/receipt/approve`).expect(409);
    await http.post(`/orders/by-token/${token}/receipt`).set('x-store-host', host).attach('file', receipt, { filename: 'r.png', contentType: 'image/png' }).expect(201);
    const approved = await admin(`/admin/orders/${orderId}/receipt/approve`).expect(201);
    expect(approved.body).toMatchObject({ receipt_status: 'approved', payment_status: 'paid', status: 'confirmed' });
    const after = await http.get(`/orders/by-token/${token}`).set('x-store-host', host).expect(200);
    expect(after.body.paymentAccounts).toEqual([]);
    await http.post(`/orders/by-token/${token}/receipt`).set('x-store-host', host).attach('file', receipt, { filename: 'r.png', contentType: 'image/png' }).expect(409);
  });

  it('gives developers API keys and signed webhooks for orders', async () => {
    const received: { headers: Record<string, string | string[] | undefined>; body: string }[] = [];
    const server = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        received.push({ headers: req.headers, body });
        res.writeHead(received.length === 1 ? 500 : 200).end('ok');
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const port = (server.address() as AddressInfo).port;
    try {
      const as = (req: any) => req.set(auth(ownerToken)).set('x-store-slug', 'ali-fashion');
      await http.get('/admin/developers/keys').set(auth(shopperToken)).set('x-store-slug', 'ali-fashion').expect(403);
      const key = await as(http.post('/admin/developers/keys')).send({ name: 'Warehouse app', scopes: ['read_products', 'read_orders'] }).expect(201);
      expect(key.body.key).toMatch(/^skh_live_/);
      const listed = await as(http.get('/admin/developers/keys')).expect(200);
      expect(JSON.stringify(listed.body)).not.toContain(key.body.key);
      const hook = await as(http.post('/admin/developers/webhooks')).send({ url: `http://127.0.0.1:${port}/hooks`, events: ['order.created', 'order.paid'] }).expect(201);
      expect(hook.body.secret).toMatch(/^whsec_/);

      await http.get('/v1/products').expect(401);
      await http.get('/v1/products').set('x-api-key', 'skh_live_wrongwrongwrongwrongwrong').expect(401);
      const products = await http.get('/v1/products?pageSize=5').set('x-api-key', key.body.key).expect(200);
      expect(products.body.items.length).toBeGreaterThan(0);
      expect(products.body.items[0].variants[0]).toEqual(expect.objectContaining({ sku: expect.any(String), stock: expect.any(Number) }));
      expect(JSON.stringify(products.body)).not.toContain('cost_price');
      await http.patch(`/v1/variants/${products.body.items[0].variants[0].id}/stock`).set('x-api-key', key.body.key).send({ stock: 3 }).expect(403);

      const product = await http.get('/catalog/products/lawn-suit').set('x-store-host', 'ali-fashion.storekholo.test').expect(200);
      const cart = await http.post('/cart/items').set('x-store-host', 'ali-fashion.storekholo.test').send({ variantId: product.body.variants[0].id, quantity: 1 }).expect(201);
      const options = await http.get('/checkout/options').set('x-store-host', 'ali-fashion.storekholo.test').expect(200);
      const placed = await http.post('/checkout/orders').set('x-store-host', 'ali-fashion.storekholo.test').set('x-cart-token', cart.body.token)
        .send({ email: 'api@example.com', shippingAddress: { fullName: 'Api Buyer', line1: 'House 1, Street 2', city: 'Lahore', postalCode: '54000', country: 'pk', phone: '+92 300 1111111' }, shippingMethodId: options.body.shippingMethods[0].id, paymentProvider: 'manual', paymentMethod: 'cod' })
        .expect(201);
      const orderId = placed.body.order.id;

      const developers = app.get(DevelopersService);
      expect(await developers.processDeliveries()).toBe(1);
      expect(received).toHaveLength(1);
      let deliveries = await as(http.get(`/admin/developers/webhooks/${hook.body.id}/deliveries`)).expect(200);
      expect(deliveries.body[0]).toMatchObject({ event: 'order.created', status: 'pending', attempts: 1, last_status: 500 });
      await db.exec(`update webhook_deliveries set next_attempt_at = now() where endpoint_id = $1`, [hook.body.id]);
      expect(await developers.processDeliveries()).toBe(1);
      const ok = received[1]!;
      const timestamp = String(ok.headers['x-storekholo-timestamp']);
      expect(ok.headers['x-storekholo-event']).toBe('order.created');
      expect(ok.headers['x-storekholo-signature']).toBe(`sha256=${createHmac('sha256', hook.body.secret).update(`${timestamp}.${ok.body}`).digest('hex')}`);
      const payload = JSON.parse(ok.body);
      expect(payload).toMatchObject({ event: 'order.created', store: { slug: 'ali-fashion' }, data: { id: orderId, email: 'api@example.com', items: [expect.objectContaining({ quantity: 1 })] } });
      deliveries = await as(http.get(`/admin/developers/webhooks/${hook.body.id}/deliveries`)).expect(200);
      expect(deliveries.body[0]).toMatchObject({ status: 'delivered', attempts: 2 });

      const orders = await http.get('/v1/orders').set('x-api-key', key.body.key).expect(200);
      expect(orders.body.items.some((o: any) => o.id === orderId)).toBe(true);
      const one = await http.get(`/v1/orders/${orderId}`).set('x-api-key', key.body.key).expect(200);
      expect(one.body.shipping_address.city).toBe('Lahore');
      await http.post(`/v1/orders/${orderId}/fulfil`).set('x-api-key', key.body.key).send({ carrier: 'TCS', trackingNumber: 'TCS123' }).expect(403);


      const ping = await as(http.post(`/admin/developers/webhooks/${hook.body.id}/test`)).expect(201);
      expect(ping.body).toMatchObject({ event: 'ping', status: 'delivered' });
      await as(http.delete(`/admin/developers/keys/${key.body.id}`)).expect(204);
      await http.get('/v1/products').set('x-api-key', key.body.key).expect(401);
    } finally {
      server.close();
    }
  });

  it('reminds signed-in shoppers once about a bag they left behind, only when the owner turns it on', async () => {
    const host = 'ali-fashion.storekholo.test';
    const buyer = await user('bagleft@example.com');
    const quiet = await user('noemails@example.com');
    await db.exec(`update profiles set marketing_opt_in = true, full_name = 'Hina Raza' where id = $1`, [buyer.id]);
    const product = await http.get('/catalog/products/lawn-suit').set('x-store-host', host).expect(200);
    await db.exec(`update product_variants set stock = 50 where id = $1`, [product.body.variants[0].id]);
    for (const u of [buyer, quiet]) await http.post('/cart/items').set('x-store-host', host).set(auth(u.token)).send({ variantId: product.body.variants[0].id, quantity: 2 }).expect(201);
    const backdate = () => db.transaction(async (tx) => {
      await tx.exec(`set local session_replication_role = replica`);
      await tx.exec(`update carts set updated_at = now() - interval '4 hours' where user_id = any($1::uuid[])`, [[buyer.id, quiet.id]]);
    });
    await backdate();
    const reminders = app.get(CartRemindersService);
    expect(await reminders.sweep()).toBe(0);
    await http.put('/admin/settings/checkout').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').send({ value: { guestCheckout: true, abandonedCartReminders: true }, isPublic: false }).expect(200);
    expect(await reminders.sweep()).toBe(1);
    const mail = await db.one(`select to_email, payload from email_outbox where template_key = 'cart_reminder' order by id desc limit 1`);
    expect(mail.to_email).toBe('bagleft@example.com');
    expect(mail.payload.cartUrl).toContain('/cart');
    expect(mail.payload.itemsTable).toContain('× 2');
    await backdate();
    expect(await reminders.sweep()).toBe(0);
    await http.post('/cart/items').set('x-store-host', host).set(auth(buyer.token)).send({ variantId: product.body.variants[0].id, quantity: 1 }).expect(201);
    await backdate();
    expect(await reminders.sweep()).toBe(1);
  });

  it('lets the owner choose which parts of the dashboard each staff member can open', async () => {
    const helper = await user('packer@example.com');
    const storeRow = await db.one(`select id from stores where slug = 'ali-fashion'`);
    await db.exec(`insert into store_members (store_id, user_id, role) values ($1, $2, 'staff')`, [storeRow.id, helper.id]);
    const as = (token: string, req: any) => req.set(auth(token)).set('x-store-slug', 'ali-fashion');
    for (const path of ['/admin/orders', '/admin/products', '/admin/discounts', '/admin/reports/summary', '/admin/support']) await as(helper.token, http.get(path)).expect(200);

    await as(helper.token, http.patch(`/admin/team/${helper.id}/permissions`)).send({ permissions: ['orders'] }).expect(403);
    await as(ownerToken, http.patch(`/admin/team/${helper.id}/permissions`)).send({ permissions: ['orders', 'bogus'] }).expect(400);
    const team = await as(ownerToken, http.patch(`/admin/team/${helper.id}/permissions`)).send({ permissions: ['orders', 'messages'] }).expect(200);
    expect(team.body.members.find((m: any) => m.id === helper.id).permissions).toEqual(['orders', 'messages']);

    await as(helper.token, http.get('/admin/orders')).expect(200);
    await as(helper.token, http.get('/admin/support')).expect(200);
    await as(helper.token, http.get('/admin/shipping-methods')).expect(200);
    const blocked = await as(helper.token, http.get('/admin/products')).expect(403);
    expect(blocked.body.message).toContain('products');
    await as(helper.token, http.get('/admin/discounts')).expect(403);
    await as(helper.token, http.get('/admin/categories')).expect(403);
    await as(helper.token, http.get('/admin/customers')).expect(403);
    await as(helper.token, http.get('/admin/reports/summary')).expect(403);
    const me = await as(helper.token, http.get('/account/me')).expect(200);
    expect(me.body.stores.find((st: any) => st.slug === 'ali-fashion').permissions).toEqual(['orders', 'messages']);

    await as(ownerToken, http.patch(`/admin/team/${helper.id}/permissions`)).send({ permissions: null }).expect(200);
    await as(helper.token, http.get('/admin/products')).expect(200);
    await as(ownerToken, http.get('/admin/products')).expect(200);
  });

  it('adds many products from pasted rows and finds items by scanning a barcode', async () => {
    const as = (req: any) => req.set(auth(ownerToken)).set('x-store-slug', 'ali-fashion');
    const rows = [
      { handle: 'cotton-kurta', title: 'Cotton kurta', price: '2500', category: 'Kurtas', status: 'active', variant_sku: 'KRT-S', variant_options: 'Size=S', variant_stock: '4', variant_barcode: '8964000123451', variant_cost: '1400', image_url: 'https://cdn.example.com/kurta.jpg' },
      { handle: 'cotton-kurta', title: 'Cotton kurta', price: '2500', variant_sku: 'KRT-M', variant_options: 'Size=M', variant_stock: '6', variant_barcode: '8964000123468' },
      { handle: 'silk-dupatta', title: 'Silk dupatta', price: '1800', variant_sku: 'DUP-1', variant_stock: '10' },
      { handle: 'bad-copy', title: 'Clash', price: '100', variant_sku: 'CLASH-1', variant_barcode: '8964000123451' },
      { handle: 'bad-price', title: 'Broken', price: 'abc' },
    ];
    await http.post('/admin/products/import-rows').set(auth(shopperToken)).set('x-store-slug', 'ali-fashion').send({ rows }).expect(403);
    const result = await as(http.post('/admin/products/import-rows')).send({ rows }).expect(201);
    expect(result.body).toMatchObject({ created: 2 });
    expect(result.body.errors).toHaveLength(2);
    expect(result.body.errors.join(' ')).toContain('bad-price');

    const byBarcode = await as(http.get('/admin/products/lookup?code=8964000123468')).expect(200);
    expect(byBarcode.body.match).toMatchObject({ sku: 'KRT-M', title: 'Cotton kurta', stock: 6 });
    const bySku = await as(http.get('/admin/products/lookup?code=dup-1')).expect(200);
    expect(bySku.body.match).toMatchObject({ title: 'Silk dupatta', barcode: null });
    const byLink = await as(http.get('/admin/products/lookup?code=cotton-kurta')).expect(200);
    expect(byLink.body.match).toBeNull();
    expect(byLink.body.matches.map((m: any) => m.sku)).toEqual(['KRT-S', 'KRT-M']);
    const none = await as(http.get('/admin/products/lookup?code=0000000')).expect(200);
    expect(none.body).toEqual({ match: null, matches: [] });

    const kurta = await db.one(`select id from products where slug = 'cotton-kurta' and store_id = (select id from stores where slug = 'ali-fashion')`);
    const detail = await as(http.get(`/admin/products/${kurta.id}`)).expect(200);
    expect(detail.body.variants.map((v: any) => [v.sku, v.barcode, v.cost_price === null ? null : Number(v.cost_price)])).toEqual([['KRT-S', '8964000123451', 1400], ['KRT-M', '8964000123468', null]]);
    expect(detail.body.images[0].url).toBe('https://cdn.example.com/kurta.jpg');
    const exported = await as(http.get('/admin/products/export')).expect(200);
    expect(exported.text).toContain('variant_barcode');
    expect(exported.text).toContain('8964000123451');
    await as(http.post('/admin/products/import-rows')).send({ rows: [{ handle: 'silk-dupatta', title: 'Silk dupatta', price: '1900', variant_sku: 'DUP-1', variant_barcode: 'DUP 1' }] }).expect(201).then((r: any) => expect(r.body.errors[0]).toContain('barcode'));
  });

  it('connects a custom domain once it is verified', async () => {
    const gated = await http.put('/admin/domain').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').send({ domain: 'alifashion.pk' }).expect(403);
    expect(gated.body.message).toContain('does not include a custom domain');
    await db.exec(`update stores set plan_id = (select id from plans where name = 'Business') where slug = 'ali-fashion'`);
    const set = await http.put('/admin/domain').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').send({ domain: 'https://www.AliFashion.pk/' }).expect(200);
    expect(set.body.custom_domain).toBe('alifashion.pk');
    const overview = await http.get('/platform/admin/domains').set(auth(superToken)).expect(200);
    expect(overview.body.domains.map((d: any) => d.custom_domain)).toContain('alifashion.pk');
    expect(overview.body.setup).toMatchObject({ target: 'stores.storekholo.test', automaticSsl: false });
    await http.get('/platform/admin/domains').set(auth(ownerToken)).expect(403);
    expect(set.body.domain_status).toBe('pending');
    expect(set.body.instructions[0]).toMatchObject({ type: 'CNAME', name: 'www', value: 'stores.storekholo.test' });
    await http.get('/catalog/products').set('x-store-host', 'alifashion.pk').expect(404);
    await http.put('/admin/domain').set(auth(otherToken)).set('x-store-slug', 'ali-fashion').send({ domain: 'x.pk' }).expect(403);

    await http.patch(`/platform/admin/stores/${storeId}`).set(auth(superToken)).send({ domainStatus: 'active' }).expect(200);
    await http.get('/catalog/products').set('x-store-host', 'www.alifashion.pk').expect(200);
    const order = await db.one(`select access_token from orders where store_id = $1`, [storeId]);
    const payload = await db.one(`select payload from email_outbox where template_key = 'order_confirmation' and store_id = $1`, [storeId]);
    expect(payload.payload.orderUrl).toContain('/orders/');
    expect(order.access_token).toHaveLength(48);
  });

  it('lets the super admin suspend, extend and manage stores and users', async () => {
    const list = await http.get('/platform/admin/stores?q=ali').set(auth(superToken)).expect(200);
    expect(list.body.items[0].owner_email).toBe('ali@example.com');
    await http.patch(`/platform/admin/stores/${storeId}`).set(auth(superToken)).send({ status: 'suspended', suspendedReason: 'Policy review' }).expect(200);
    await http.get('/catalog/products').set('x-store-host', 'ali-fashion.storekholo.test').expect(423);
    await http.get('/admin/billing').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').expect(200);
    await http.patch(`/platform/admin/stores/${storeId}`).set(auth(superToken)).send({ extendDays: 10 }).expect(200);
    await http.get('/catalog/products').set('x-store-host', 'ali-fashion.storekholo.test').expect(200);

    const overview = await http.get('/platform/admin/overview').set(auth(superToken)).expect(200);
    expect(overview.body.stores).toBe(2);
    expect(Number(overview.body.revenue_total)).toBe(2500);

    const users = await http.get('/platform/admin/users?q=sara').set(auth(superToken)).expect(200);
    await http.patch(`/platform/admin/users/${users.body.items[0].id}`).set(auth(superToken)).send({ platformRole: 'super_admin' }).expect(204);
    await http.get('/platform/admin/overview').set(auth(otherToken)).expect(200);

    const plans = await http.get('/platform/plans').set(auth(superToken)).expect(200);
    expect(plans.body.items.length).toBe(7);
    const trial = await http.post('/platform/plans').set(auth(superToken)).send({ name: 'Weekly', price: 0, durationDays: 14 }).expect(201);
    await http.post('/platform/plans').set(auth(ownerToken)).send({ name: 'Hack', price: 0 }).expect(403);
    const order = plans.body.items.map((p: any, i: number) => ({ id: p.id, sortOrder: plans.body.items.length - i }));
    await http.post('/platform/plans/reorder').set(auth(ownerToken)).send({ items: order }).expect(403);
    await http.post('/platform/plans/reorder').set(auth(superToken)).send({ items: order }).expect(200);
    const reordered = await http.get('/platform/plans?pageSize=100').set(auth(superToken)).expect(200);
    const ids = reordered.body.items.map((p: any) => p.id);
    expect(ids.indexOf(order[order.length - 1].id)).toBeLessThan(ids.indexOf(order[0].id));
    const edited = await http.patch(`/platform/plans/${trial.body.id}`).set(auth(superToken))
      .send({ name: 'Weekly', description: null, price: 0, currency: 'PKR', durationDays: 7, maxProducts: null, maxStaff: null, customDomain: false, features: ['7 days'], isActive: true, sortOrder: 0 })
      .expect(200);
    expect(edited.body).toMatchObject({ duration_days: 7, custom_domain: false, features: ['7 days'] });
    await http.get(`/platform/plans/${trial.body.id}`).set(auth(superToken)).expect(200);
    await http.patch(`/platform/plans/${trial.body.id}`).set(auth(ownerToken)).send({ price: 1 }).expect(403);
    await http.delete(`/platform/plans/${trial.body.id}`).set(auth(superToken)).expect(204);
  });

  it('suspends stores automatically when the plan expires', async () => {
    await db.exec(`update stores set current_period_end = now() - interval '10 days' where id = $1`, [storeId]);
    const sweep = await http.post('/platform/admin/sweep').set(auth(superToken)).expect(201);
    expect(sweep.body.suspended).toBe(1);
    await http.get('/catalog/products').set('x-store-host', 'ali-fashion.storekholo.test').expect(423);
    const halkon = await db.one(`select status from stores where slug = 'halkon'`);
    expect(halkon.status).toBe('active');
  });

  it('rejects a payment with a reason and returns the store to awaiting payment', async () => {
    const created = await http.post('/platform/stores').set(auth(shopperToken)).send({ name: 'Tech Zone', slug: 'tech-zone', planId: starterId }).expect(201);
    await http.post('/admin/billing/payments').set(auth(shopperToken)).set('x-store-slug', 'tech-zone')
      .field('planId', starterId).field('method', 'bank').field('amount', '100')
      .attach('file', receipt, { filename: 'r.jpg', contentType: 'image/png' })
      .expect(201);
    const queue = await http.get('/platform/admin/payments?status=submitted').set(auth(superToken)).expect(200);
    await http.post(`/platform/admin/payments/${queue.body.items[0].id}/reject`).set(auth(superToken)).send({ note: 'Amount does not match the plan price.' }).expect(201);
    expect((await db.one(`select status from stores where id = $1`, [created.body.id])).status).toBe('pending_payment');
    const billing = await http.get('/admin/billing').set(auth(shopperToken)).set('x-store-slug', 'tech-zone').expect(200);
    expect(billing.body.payments[0]).toMatchObject({ status: 'rejected', review_note: 'Amount does not match the plan price.' });
  });

  it('emails owners and the platform team and lets the super admin see delivery', async () => {
    const created = await db.one(`select count(*)::int as count from email_outbox where template_key = 'platform_store_created'`);
    expect(created.count).toBeGreaterThan(0);
    const team = await db.one(`select count(*)::int as count from email_outbox where template_key = 'platform_new_store'`);
    expect(team.count).toBeGreaterThan(0);
    await http.get('/platform/admin/email/status').set(auth(ownerToken)).expect(403);
    const status = await http.get('/platform/admin/email/status').set(auth(superToken)).expect(200);
    expect(status.body).toMatchObject({ workerEnabled: true, provider: 'log-only' });
    expect(status.body.problems.join(' ')).toContain('BREVO_API_KEY');
    const log = await http.get('/platform/admin/email/outbox?pageSize=5&q=platform_store').set(auth(superToken)).expect(200);
    expect(log.body.items.length).toBeGreaterThan(0);
    expect(log.body.items.every((i: any) => i.template_key.startsWith('platform_store'))).toBe(true);
    const failed = await db.one(`update email_outbox set status = 'failed', attempts = 5, last_error = 'sender not verified' where id = $1 returning id`, [log.body.items[0].id]);
    await http.post(`/platform/admin/email/outbox/${failed.id}/retry`).set(auth(superToken)).expect(201);
    expect((await db.one(`select status, attempts from email_outbox where id = $1`, [failed.id]))).toMatchObject({ status: 'queued', attempts: 0 });
    const draft = await http.post('/platform/email-templates/order_shipped/preview').set(auth(superToken)).send({ subject: 'Hi {{orderNumber}}', html: '<h1>Draft {{carrier}}</h1>' }).expect(201);
    expect(draft.body.subject).toBe('Hi 1042');
    expect(draft.body.html).toContain('Draft');
  });

  it('limits stores per owner, allows one free trial and enforces team seats', async () => {
    const trialId = (await db.one(`select id from plans where is_trial`)).id;
    const platform = app.get(PlatformService);
    const asUser = (id: string, email: string) => ({ id, email, role: 'customer', platformRole: 'user' }) as any;
    const sara = await user('sara.k@example.com');
    const allowance = await http.get('/platform/allowance').set(auth(sara.token)).expect(200);
    expect(allowance.body).toMatchObject({ count: 0, limit: 3, trialAvailable: true });
    const trial = await http.post('/platform/stores').set(auth(sara.token)).send({ name: 'Sara Trial', slug: 'sara-trial', planId: trialId }).expect(201);
    expect(trial.body.status).toBe('active');
    await expect(platform.createStore(asUser(sara.id, 'sara.k@example.com'), { name: 'Sara Again', slug: 'sara-again', planId: trialId })).rejects.toThrow('free trial');
    const billing = await http.get('/admin/billing').set(auth(sara.token)).set('x-store-slug', 'sara-trial').expect(200);
    expect(billing.body.plans.some((p: any) => p.is_trial)).toBe(false);
    expect(billing.body.store).toMatchObject({ is_trial: true, max_staff: 0, product_count: 0 });

    const helper = await user('helper@example.com');
    const blocked = await http.post('/admin/team').set(auth(sara.token)).set('x-store-slug', 'sara-trial').send({ email: 'helper@example.com', role: 'staff' }).expect(403);
    expect(blocked.body.message).toContain('does not include team members');
    await db.exec(`update stores set plan_id = $2 where slug = 'sara-trial' and id = $1`, [trial.body.id, starterId]);
    const added = await http.post('/admin/team').set(auth(sara.token)).set('x-store-slug', 'sara-trial').send({ email: 'Helper@Example.com', role: 'staff' }).expect(201);
    expect(added.body.members.map((m: any) => m.role)).toEqual(['owner', 'staff']);
    expect(added.body.seats).toMatchObject({ used: 1, limit: 1 });
    expect(await db.maybeOne(`select 1 from email_outbox where template_key = 'team_added' and to_email = 'helper@example.com'`)).toBeTruthy();
    const third = await user('third@example.com');
    await http.post('/admin/team').set(auth(sara.token)).set('x-store-slug', 'sara-trial').send({ email: 'third@example.com', role: 'staff' }).expect(403);
    await http.post('/admin/team').set(auth(sara.token)).set('x-store-slug', 'sara-trial').send({ email: 'nobody@example.com', role: 'staff' }).expect(400);
    await http.post('/admin/team').set(auth(helper.token)).set('x-store-slug', 'sara-trial').send({ email: 'third@example.com', role: 'staff' }).expect(403);
    const staffView = await http.get('/admin/team').set(auth(helper.token)).set('x-store-slug', 'sara-trial').expect(200);
    expect(staffView.body.members).toHaveLength(2);
    await http.delete(`/admin/team/${trial.body.owner_id}`).set(auth(sara.token)).set('x-store-slug', 'sara-trial').expect(403);
    await http.delete(`/admin/team/${helper.id}`).set(auth(sara.token)).set('x-store-slug', 'sara-trial').expect(200);
    await http.post('/admin/team').set(auth(sara.token)).set('x-store-slug', 'sara-trial').send({ email: 'third@example.com', role: 'admin' }).expect(201);
    expect(third.id).toBeTruthy();

    await http.patch(`/platform/admin/users/${sara.id}`).set(auth(superToken)).send({ maxStores: 1 }).expect(204);
    await expect(platform.createStore(asUser(sara.id, 'sara.k@example.com'), { name: 'Sara Two', slug: 'sara-two', planId: starterId })).rejects.toThrow('up to 1 store');
    await http.patch(`/platform/admin/users/${sara.id}`).set(auth(superToken)).send({ maxStores: null }).expect(204);
    await platform.createStore(asUser(sara.id, 'sara.k@example.com'), { name: 'Sara Two', slug: 'sara-two', planId: starterId });
    await http.put('/platform/admin/settings/limits').set(auth(superToken)).send({ value: { maxStoresPerOwner: 2 } }).expect(200);
    await expect(platform.createStore(asUser(sara.id, 'sara.k@example.com'), { name: 'Sara Three', slug: 'sara-three', planId: starterId })).rejects.toThrow('up to 2 stores');
    const renew = await http.post('/admin/billing/payments').set(auth(sara.token)).set('x-store-slug', 'sara-two')
      .attach('file', receipt, { filename: 'r.png', contentType: 'image/png' })
      .field('planId', trialId).field('method', 'easypaisa').field('amount', '0').field('reference', 'X1');
    expect([400, 404]).toContain(renew.status);
  });

  it('fills a store from a starter kit, bulk categories, duplicates and CSV import', async () => {
    const as = (req: any) => req.set(auth(ownerToken)).set('x-store-slug', 'ali-fashion');
    const kits = await as(http.get('/admin/setup/kits')).expect(200);
    expect(kits.body.kits.map((k: any) => k.id)).toContain('groceries');
    const applied = await as(http.post('/admin/setup/kits')).send({ kit: 'groceries' }).expect(201);
    expect(applied.body).toMatchObject({ categories: 47, products: 6, homepage: true });
    expect(applied.body.shipping).toBeGreaterThanOrEqual(3);
    const again = await as(http.post('/admin/setup/kits')).send({ kit: 'groceries' }).expect(201);
    expect(again.body).toMatchObject({ categories: 0, products: 0, shipping: 0 });
    const rice = await db.one(`select p.status, c.name as category, (select count(*)::int from product_variants v where v.product_id = p.id) as variants from products p join categories c on c.id = p.category_id join stores s on s.id = p.store_id where s.slug = 'ali-fashion' and p.slug = 'super-kernel-basmati-rice'`);
    expect(rice).toMatchObject({ status: 'active', category: 'Rice', variants: 2 });
    const home = await db.one(`select value from store_settings ss join stores s on s.id = ss.store_id where s.slug = 'ali-fashion' and key = 'homepage'`);
    expect(home.value.heroTitle).toBe('Your kirana store, now online.');

    const bulk = await as(http.post('/admin/setup/categories')).send({ text: 'Frozen food\nFrozen food > Ice cream\nSnacks\n' }).expect(201);
    expect(bulk.body.created).toBe(2);
    expect(bulk.body.names).toEqual(['Frozen food', 'Ice cream']);

    const source = await db.one(`select p.id from products p join stores s on s.id = p.store_id where s.slug = 'ali-fashion' and p.slug = 'super-kernel-basmati-rice'`);
    const copy = await as(http.post(`/admin/products/${source.id}/duplicate`)).expect(201);
    expect(copy.body).toMatchObject({ slug: 'super-kernel-basmati-rice-copy', status: 'draft', title: 'Super Kernel Basmati Rice (copy)' });
    expect(copy.body.variants.map((v: any) => v.sku)).toEqual(['RICE-BAS-1KG-C1', 'RICE-BAS-5KG-C1']);
    const copy2 = await as(http.post(`/admin/products/${source.id}/duplicate`)).expect(201);
    expect(copy2.body.slug).toBe('super-kernel-basmati-rice-copy-2');

    const csv = 'handle,title,price,category,status\nhoney-jar,Pure Honey,900,Honey and spreads,active\n';
    const imported = await as(http.post('/admin/products/import')).attach('file', Buffer.from(csv), { filename: 'p.csv', contentType: 'text/csv' }).expect(201);
    expect(imported.body.created).toBe(1);
    const honey = await db.one(`select c.name from products p join categories c on c.id = p.category_id join stores s on s.id = p.store_id where s.slug = 'ali-fashion' and p.slug = 'honey-jar'`);
    expect(honey.name).toBe('Honey and spreads');

    const removed = await as(http.delete('/admin/setup/samples')).expect(200);
    expect(removed.body.removed).toBe(6);
    expect((await as(http.get('/admin/setup/kits')).expect(200)).body.samples).toBe(0);
  });

  it('adds products with image links, edits price and stock quickly and applies the bakery kit', async () => {
    const as = (req: any) => req.set(auth(ownerToken)).set('x-store-slug', 'ali-fashion');
    const created = await as(http.post('/admin/products')).send({ title: 'Linked Image Tea', price: 500, status: 'active', imageUrls: ['https://cdn.example.com/tea.jpg', 'https://cdn.example.com/tea-2.webp'], variants: [{ sku: 'TEA-LINK-1', stock: 4, costPrice: 320 }] }).expect(201);
    expect(Number(created.body.variants[0].cost_price)).toBe(320);
    const publicView = await app.get(CatalogService).productBySlug(created.body.store_id, created.body.slug, true);
    expect(publicView.variants[0].sku).toBe('TEA-LINK-1');
    expect(JSON.stringify(publicView)).not.toContain('cost_price');
    await as(http.post('/admin/products')).send({ title: 'Negative cost', price: 1, variants: [{ sku: 'NEG-COST-1', costPrice: -5 }] }).expect(400);
    expect(created.body.images.map((i: any) => i.url)).toEqual(['https://cdn.example.com/tea.jpg', 'https://cdn.example.com/tea-2.webp']);
    await as(http.post('/admin/products')).send({ title: 'Bad Link', price: 1, imageUrls: ['http://insecure.example.com/a.jpg'] }).expect(400);
    const added = await as(http.post(`/admin/products/${created.body.id}/images/url`)).send({ url: 'https://cdn.example.com/tea-3.png' }).expect(201);
    expect(added.body).toMatchObject({ url: 'https://cdn.example.com/tea-3.png', sort_order: 2, storage_path: null });
    await as(http.delete(`/admin/products/${created.body.id}/images/${added.body.id}`)).expect(204);

    const quick = await as(http.patch(`/admin/products/${created.body.id}/quick`)).send({ price: 650, stock: 12, status: 'draft' }).expect(200);
    expect(quick.body).toMatchObject({ status: 'draft', stock: 12 });
    expect(Number(quick.body.price)).toBe(650);
    const movement = await db.one(`select delta, reason from inventory_movements m join product_variants v on v.id = m.variant_id where v.sku = 'TEA-LINK-1' order by m.created_at desc limit 1`);
    expect(movement).toMatchObject({ delta: 8, reason: 'quick_edit' });
    const multi = await db.one(`select p.id from products p join stores s on s.id = p.store_id where s.slug = 'ali-fashion' and (select count(*) from product_variants v where v.product_id = p.id) > 1 limit 1`);
    const blocked = await as(http.patch(`/admin/products/${multi.id}/quick`)).send({ stock: 3 }).expect(400);
    expect(blocked.body.message).toContain('several sizes');

    const csv = 'handle,title,price,image_url\nlinked-csv,Linked CSV,300,https://cdn.example.com/a.jpg|https://cdn.example.com/b.jpg\n';
    await as(http.post('/admin/products/import')).attach('file', Buffer.from(csv), { filename: 'p.csv', contentType: 'text/csv' }).expect(201);
    const csvImages = await db.one(`select count(*)::int as n from product_images i join products p on p.id = i.product_id where p.slug = 'linked-csv'`);
    expect(csvImages.n).toBe(2);

    const bakery = await as(http.post('/admin/setup/kits')).send({ kit: 'bakery', products: true, shipping: false }).expect(201);
    expect(bakery.body.categories).toBe(23);
    expect(bakery.body.products).toBe(6);
    const library = await as(http.get('/admin/setup/library')).expect(200);
    expect(library.body.groups.length).toBeGreaterThanOrEqual(40);
    expect(library.body.groups.find((g: any) => g.id === 'shoes').keywords).toContain('jootay');
    const kits = await as(http.get('/admin/setup/kits')).expect(200);
    expect(kits.body.current).toBe('bakery');
    expect(kits.body.kits.map((k: any) => k.id)).toEqual(expect.arrayContaining(['bakery', 'pharmacy', 'fresh', 'books', 'kids', 'sports', 'pets', 'jewellery']));
  });

  it('offers done-for-you services and tracks requests for the super admin', async () => {
    const catalogue = await http.get('/platform/services').expect(200);
    expect(catalogue.body.packages.map((p: any) => p.id)).toEqual(['setup', 'managed', 'full', 'domain']);
    await http.post('/platform/service-requests').send({ packageId: 'nope', contactName: 'Bilal', phone: '03001234567' }).expect(400);
    const guest = await http.post('/platform/service-requests').send({ packageId: 'setup', contactName: 'Bilal Ahmed', phone: '0300 1234567', email: 'bilal@example.com', message: 'Please set up my shoe store.' }).expect(201);
    expect(guest.body.status).toBe('new');
    const owner = await http.post('/admin/services').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').send({ packageId: 'managed', contactName: 'Ali', phone: '03211234567' }).expect(201);
    const mine = await http.get('/admin/services').set(auth(ownerToken)).set('x-store-slug', 'ali-fashion').expect(200);
    expect(mine.body.requests[0]).toMatchObject({ id: owner.body.id, package_name: 'Managed store', status: 'new' });
    expect(await db.maybeOne(`select 1 from email_outbox where template_key = 'platform_service_request'`)).toBeTruthy();
    expect(await db.maybeOne(`select 1 from email_outbox where template_key = 'service_request_received' and to_email = 'bilal@example.com'`)).toBeTruthy();
    await http.get('/platform/admin/service-requests').set(auth(ownerToken)).expect(403);
    const list = await http.get('/platform/admin/service-requests?status=new').set(auth(superToken)).expect(200);
    expect(list.body.items.length).toBe(2);
    expect(list.body.items.find((r: any) => r.id === owner.body.id).store_name).toBe('Ali Fashion');
    const updated = await http.patch(`/platform/admin/service-requests/${guest.body.id}`).set(auth(superToken)).send({ status: 'contacted', notes: 'Called, sending invoice.' }).expect(200);
    expect(updated.body).toMatchObject({ status: 'contacted', notes: 'Called, sending invoice.' });
    const counts = await http.get('/platform/admin/service-requests/counts').set(auth(superToken)).expect(200);
    expect(counts.body).toMatchObject({ new: 1, open: 1 });
    await http.put('/platform/admin/settings/services').set(auth(superToken)).send({ value: { show: true, title: 'Help', text: '', packages: [{ id: 'setup', name: 'Setup', price: 5000, period: 'one time' }] } }).expect(200);
  });
  it('keeps private super admin notes on a store and shows a platform-wide audit log', async () => {
    const stores = await http.get('/platform/admin/stores?q=ali-fashion').set(auth(superToken)).expect(200);
    const storeId = stores.body.items[0].id;
    await http.get(`/platform/admin/stores/${storeId}/notes`).set(auth(ownerToken)).expect(403);
    await http.post(`/platform/admin/stores/${storeId}/notes`).set(auth(superToken)).send({ body: '   ' }).expect(400);
    const added = await http.post(`/platform/admin/stores/${storeId}/notes`).set(auth(superToken)).send({ body: 'Called the owner, paying by JazzCash on Friday.' }).expect(201);
    expect(added.body).toHaveLength(1);
    expect(added.body[0]).toMatchObject({ body: 'Called the owner, paying by JazzCash on Friday.', author_email: 'boss@storekholo.test' });
    const audit = await http.get(`/platform/admin/audit?storeId=${storeId}`).set(auth(superToken)).expect(200);
    expect(audit.body.items[0]).toMatchObject({ action: 'add_note', entity: 'StoreNote', store_name: expect.any(String), actor_email: 'boss@storekholo.test' });
    const searched = await http.get('/platform/admin/audit?q=StoreNote').set(auth(superToken)).expect(200);
    expect(searched.body.total).toBeGreaterThanOrEqual(1);
    await http.get('/platform/admin/audit').set(auth(ownerToken)).expect(403);
    await http.delete(`/platform/admin/stores/${storeId}/notes/${added.body[0].id}`).set(auth(superToken)).expect(204);
    await http.delete(`/platform/admin/stores/${storeId}/notes/${added.body[0].id}`).set(auth(superToken)).expect(404);
    const after = await http.get(`/platform/admin/stores/${storeId}/notes`).set(auth(superToken)).expect(200);
    expect(after.body).toEqual([]);
    const expiring = await http.get('/platform/admin/stores?attention=receipt').set(auth(superToken)).expect(200);
    expect(expiring.body.items.every((s: any) => s.pending_payments > 0)).toBe(true);
  });

  it('asks for the second step when an account has two-step sign-in turned on', async () => {
    const id = randomUUID();
    await db.exec(`insert into auth.users (id, email) values ($1, $2)`, [id, 'twostep@example.com']);
    const firstStep = await sign(id, 'twostep@example.com', { aal: 'aal1' });
    await http.get('/account/me').set(auth(firstStep)).expect(200);
    await db.exec(`insert into auth.mfa_factors (user_id, factor_type, status) values ($1, 'totp', 'unverified')`, [id]);
    await http.get('/account/me').set(auth(await sign(id, 'twostep@example.com', { aal: 'aal1', jti: 'a' }))).expect(200);
    const otherId = randomUUID();
    await db.exec(`insert into auth.users (id, email) values ($1, $2)`, [otherId, 'twostep2@example.com']);
    await db.exec(`insert into auth.mfa_factors (user_id, factor_type, status) values ($1, 'totp', 'verified')`, [otherId]);
    const blocked = await http.get('/account/me').set(auth(await sign(otherId, 'twostep2@example.com', { aal: 'aal1' }))).expect(401);
    expect(blocked.body.message).toContain('authenticator app');
    await http.get('/account/me').set(auth(await sign(otherId, 'twostep2@example.com'))).expect(401);
    const me = await http.get('/account/me').set(auth(await sign(otherId, 'twostep2@example.com', { aal: 'aal2' }))).expect(200);
    expect(me.body.email).toBe('twostep2@example.com');
    const listed = await http.get('/platform/admin/users?q=twostep2').set(auth(superToken)).expect(200);
    expect(listed.body.items[0].two_step).toBe(true);
    await http.post(`/platform/admin/users/${otherId}/two-step/reset`).set(auth(ownerToken)).expect(403);
    const reset = await http.post(`/platform/admin/users/${otherId}/two-step/reset`).set(auth(superToken)).expect(200);
    expect(reset.body.removed).toBe(1);
  });

  it('lets only the owner delete their own store after typing its address', async () => {
    const owner = await user('closer@example.com');
    const helper = await user('closer.helper@example.com');
    const created = { body: await app.get(PlatformService).createStore({ id: owner.id, email: 'closer@example.com', role: 'customer', platformRole: 'user' } as any, { name: 'Closing Soon', slug: 'closing-soon', planId: starterId }) };
    await db.exec(`insert into store_members (store_id, user_id, role) values ($1, $2, 'owner')`, [created.body.id, helper.id]);
    const scoped = (token: string) => http.post('/admin/store/delete').set(auth(token)).set('x-store-slug', 'closing-soon');
    await scoped(helper.token).send({ confirm: 'closing-soon' }).expect(403);
    await scoped(otherToken).send({ confirm: 'closing-soon' }).expect(403);
    await scoped(owner.token).send({ confirm: 'closing' }).expect(400);
    expect(await db.maybeOne(`select 1 from stores where id = $1`, [created.body.id])).toBeTruthy();
    await scoped(owner.token).send({ confirm: 'Closing-Soon' }).expect(204);
    expect(await db.maybeOne(`select 1 from stores where id = $1`, [created.body.id])).toBeNull();
    const mine = await http.get('/platform/my-stores').set(auth(owner.token)).expect(200);
    expect(mine.body.some((s: any) => s.slug === 'closing-soon')).toBe(false);
  });
});
