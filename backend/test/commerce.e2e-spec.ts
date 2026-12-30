import { execFileSync } from 'child_process';
import { createHmac, randomUUID } from 'crypto';
import { join } from 'path';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { SignJWT } from 'jose';
import request from 'supertest';

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/hkstore_test';
const SUPABASE_URL = 'http://localhost:54321';
const JWT_SECRET = 'e2e-secret-value-that-is-at-least-32-characters';
const WEBHOOK_SECRET = 'whsec_e2e';

Object.assign(process.env, {
  NODE_ENV: 'test',
  SITE_URL: 'http://localhost:5173',
  API_URL: 'http://localhost:4000',
  DATABASE_URL,
  SUPABASE_URL,
  SUPABASE_JWT_SECRET: JWT_SECRET,
  PAYMENT_PROVIDERS: 'manual,stripe',
  STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
  ADMIN_NOTIFICATION_EMAIL: 'ops@example.com',
  ENABLE_API_DOCS: 'false',
});

import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { DatabaseService } from '../src/common/database/database.service';
import { EmailService } from '../src/modules/email/email.service';

async function tokenFor(sub: string, email: string) {
  return new SignJWT({ email, role: 'authenticated' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(sub)
    .setAudience('authenticated')
    .setIssuer(`${SUPABASE_URL}/auth/v1`)
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(new TextEncoder().encode(JWT_SECRET));
}

const address = { fullName: 'Jamie Rivera', line1: '12 Market Street', city: 'Springfield', region: 'IL', postalCode: '62701', country: 'us', phone: '+1 555 0100' };

describe('Commerce flow (e2e)', () => {
  let app: NestExpressApplication;
  let db: DatabaseService;
  let http: ReturnType<typeof request>;
  let raw: ReturnType<typeof request>;
  let halkonId: string;
  let adminToken: string;
  let customerToken: string;
  let customerId: string;

  const createUser = async (email: string, role = 'customer') => {
    const id = randomUUID();
    await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, JSON.stringify({ full_name: 'Test User' })]);
    if (role === 'super_admin') await db.exec(`update profiles set platform_role = 'super_admin' where id = $1`, [id]);
    if (role === 'admin' || role === 'staff') {
      await db.exec(`insert into store_members (store_id, user_id, role) values ($1, $2, $3)`, [halkonId, id, role === 'admin' ? 'owner' : 'staff']);
    }
    return { id, token: await tokenFor(id, email) };
  };

  beforeAll(async () => {
    execFileSync(join(__dirname, '../../supabase/local/reset.sh'), [DATABASE_URL], { stdio: 'pipe' });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ rawBody: true, logger: ['error'] });
    configureApp(app);
    await app.init();
    db = app.get(DatabaseService);
    raw = request(app.getHttpServer());
    http = new Proxy(raw, {
      get: (target, method: string) => (url: string) => (target as any)[method](url).set('x-store-slug', 'halkon'),
    }) as ReturnType<typeof request>;
    halkonId = (await db.one(`select id from stores where slug = 'halkon'`)).id;
    adminToken = (await createUser('admin@example.com', 'admin')).token;
    const customer = await createUser('customer@example.com');
    customerToken = customer.token;
    customerId = customer.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  it('serves health, bootstrap and sitemap', async () => {
    const health = await http.get('/health').expect(200);
    expect(health.body).toMatchObject({ status: expect.stringMatching(/^(ok|degraded)$/), database: 'ok', queues: { emails_waiting: expect.any(Number), webhooks_waiting: expect.any(Number) } });
    const boot = await http.get('/store/bootstrap').expect(200);
    expect(boot.body.settings.store.name).toBe('Halkon');
    expect(boot.body.categories.length).toBeGreaterThan(5);
    const sitemap = await http.get('/sitemap.xml').expect(200);
    expect(sitemap.text).toContain('/products/merino-crew-sweater');
  });

  it('browses, filters and searches the catalog', async () => {
    const all = await http.get('/catalog/products?pageSize=50').expect(200);
    expect(all.body.total).toBe(16);
    const apparel = await http.get('/catalog/products?category=apparel&pageSize=50').expect(200);
    expect(apparel.body.items.every((p: any) => ['Oxford Button-Down Shirt', 'Heavyweight Flannel Overshirt', 'Merino Crew Sweater', 'Lambswool Cable Cardigan', 'Waxed Cotton Field Jacket', 'Wool Overcoat', 'Ribbed Beanie'].includes(p.title))).toBe(true);
    const sale = await http.get('/catalog/products?onSale=true&sort=price_asc').expect(200);
    expect(sale.body.items.length).toBeGreaterThan(0);
    expect(sale.body.items.every((p: any) => p.compare_at_price > p.price)).toBe(true);
    const search = await http.get('/catalog/products?q=wallet').expect(200);
    expect(search.body.items[0].slug).toBe('bifold-wallet');
    const product = await http.get('/catalog/products/merino-crew-sweater').expect(200);
    expect(product.body.variants.length).toBe(12);
    expect(product.body.related.length).toBeGreaterThan(0);
    await http.get('/catalog/products/does-not-exist').expect(404);
    await http.get('/catalog/products?pageSize=1000').expect(400);
  });

  let orderToken: string;
  let orderId: string;
  let variantId: string;

  it('runs a guest cart and checkout with server-side pricing', async () => {
    const product = await http.get('/catalog/products/merino-crew-sweater').expect(200);
    variantId = product.body.variants[0].id;
    await db.exec(`update product_variants set stock = 10 where id = $1`, [variantId]);

    const added = await http.post('/cart/items').send({ variantId, quantity: 2 }).expect(201);
    const cartToken = added.body.token;
    expect(cartToken).toMatch(/^[a-f0-9]{48}$/);
    expect(added.body.subtotal).toBe(290);

    await http.post('/cart/items').set('x-cart-token', cartToken).send({ variantId, quantity: 50 }).expect(400);
    await http.put('/cart/discount').set('x-cart-token', cartToken).send({ code: 'NOPE123' }).expect(400);
    const discounted = await http.put('/cart/discount').set('x-cart-token', cartToken).send({ code: 'welcome10' }).expect(200);
    expect(discounted.body.discountTotal).toBe(29);

    const options = await http.get('/checkout/options').expect(200);
    const standard = options.body.shippingMethods.find((m: any) => m.name === 'Standard');
    expect(options.body.paymentProviders.map((p: any) => p.id)).toEqual(['manual', 'stripe']);

    const quote = await http.post('/checkout/quote').set('x-cart-token', cartToken).send({ shippingMethodId: standard.id, country: 'US' }).expect(201);
    expect(quote.body.shippingTotal).toBe(0);
    expect(quote.body.total).toBe(261);

    await http.post('/checkout/orders').set('x-cart-token', cartToken)
      .send({ email: 'guest@example.com', shippingAddress: address, shippingMethodId: standard.id, paymentProvider: 'manual', expectedTotal: 1 })
      .expect(409);

    const placed = await http.post('/checkout/orders').set('x-cart-token', cartToken)
      .send({ email: 'Guest@Example.com', shippingAddress: address, shippingMethodId: standard.id, paymentProvider: 'manual', expectedTotal: 261 })
      .expect(201);
    expect(placed.body.payment.status).toBe('pending');
    orderToken = placed.body.order.accessToken;
    orderId = placed.body.order.id;

    const { stock } = await db.one(`select stock from product_variants where id = $1`, [variantId]);
    expect(stock).toBe(8);
    const { usage_count } = await db.one(`select usage_count from discounts where code = 'WELCOME10'`);
    expect(usage_count).toBe(1);

    const cartAfter = await http.get('/cart').set('x-cart-token', cartToken).expect(200);
    expect(cartAfter.body.lines).toHaveLength(0);

    const view = await http.get(`/orders/by-token/${orderToken}`).expect(200);
    expect(view.body.total).toBe(261);
    expect(view.body.shipping_address.country).toBe('US');
    const tracked = await http.post('/orders/track').send({ number: view.body.number, email: 'guest@example.com' }).expect(201);
    expect(tracked.body.items).toHaveLength(1);
    await http.post('/orders/track').send({ number: view.body.number, email: 'other@example.com' }).expect(404);
  });

  it('enforces authentication and role separation', async () => {
    await http.get('/admin/orders').expect(401);
    await http.get('/admin/orders').set(auth(customerToken)).expect(403);
    await http.get('/admin/orders').set({ Authorization: 'Bearer not-a-real-token-but-long-enough' }).expect(401);
    await http.get('/account/me').expect(401);
    await http.put('/admin/settings/store').set(auth(customerToken)).send({ value: {} }).expect(403);
  });

  it('lets staff run the order lifecycle', async () => {
    const list = await http.get('/admin/orders?q=guest@example.com').set(auth(adminToken)).expect(200);
    expect(list.body.items[0].id).toBe(orderId);

    await http.post(`/admin/orders/${orderId}/ship`).set(auth(adminToken)).send({ carrier: 'UPS', trackingNumber: '1Z999' }).expect(409);
    const paid = await http.post(`/admin/orders/${orderId}/mark-paid`).set(auth(adminToken)).send({}).expect(201);
    expect(paid.body.payment_status).toBe('paid');
    expect(paid.body.status).toBe('confirmed');

    await http.patch(`/admin/orders/${orderId}/status`).set(auth(adminToken)).send({ status: 'delivered' }).expect(409);
    await http.patch(`/admin/orders/${orderId}/status`).set(auth(adminToken)).send({ status: 'processing' }).expect(200);
    const shipped = await http.post(`/admin/orders/${orderId}/ship`).set(auth(adminToken)).send({ carrier: 'UPS', trackingNumber: '1Z999AA1', trackingUrl: 'https://www.ups.com/track?tracknum=1Z999AA1' }).expect(201);
    expect(shipped.body.fulfillment_status).toBe('shipped');
    await http.patch(`/admin/orders/${orderId}/status`).set(auth(adminToken)).send({ status: 'delivered' }).expect(200);

    await http.post(`/admin/orders/${orderId}/refunds`).set(auth(adminToken)).send({ amount: 1000 }).expect(400);
    const partial = await http.post(`/admin/orders/${orderId}/refunds`).set(auth(adminToken)).send({ amount: 61, reason: 'Goodwill' }).expect(201);
    expect(partial.body.payment_status).toBe('partially_refunded');
    const full = await http.post(`/admin/orders/${orderId}/refunds`).set(auth(adminToken)).send({ amount: 200, restock: true }).expect(201);
    expect(full.body.status).toBe('refunded');
    expect(full.body.refunded_total).toBe(261);
    const { stock } = await db.one(`select stock from product_variants where id = $1`, [variantId]);
    expect(stock).toBe(10);

    const exported = await http.get('/admin/orders/export').set(auth(adminToken)).expect(200);
    expect(exported.headers['content-type']).toContain('text/csv');
    expect(exported.text.split('\n')[0]).toContain('number,placed_at,email');

    const events = await http.get(`/orders/by-token/${orderToken}`).expect(200);
    expect(events.body.events.map((e: any) => e.type)).toEqual(expect.arrayContaining(['placed', 'payment_received', 'shipped', 'refund']));
  });

  it('cancels unpaid orders and restocks inventory', async () => {
    const product = await http.get('/catalog/products/bifold-wallet').expect(200);
    const vid = product.body.variants[0].id;
    await db.exec(`update product_variants set stock = 8, low_stock_threshold = 5 where id = $1`, [vid]);
    const cart = await http.post('/cart/items').set(auth(customerToken)).send({ variantId: vid, quantity: 3 }).expect(201);
    expect(cart.body.lines[0].quantity).toBe(3);
    const options = await http.get('/checkout/options');
    const placed = await http.post('/checkout/orders').set(auth(customerToken))
      .send({ email: 'ignored@example.com', shippingAddress: address, shippingMethodId: options.body.shippingMethods[0].id, paymentProvider: 'manual', saveAddress: true })
      .expect(201);
    const { stock } = await db.one(`select stock from product_variants where id = $1`, [vid]);
    expect(stock).toBe(5);
    const order = await db.one(`select email, user_id from orders where id = $1`, [placed.body.order.id]);
    expect(order).toEqual({ email: 'customer@example.com', user_id: customerId });

    const lowStockMail = await db.maybeOne(`select 1 from email_outbox where template_key = 'low_stock'`);
    expect(lowStockMail).toBeTruthy();

    await http.patch(`/admin/orders/${placed.body.order.id}/status`).set(auth(adminToken)).send({ status: 'cancelled', note: 'Customer request' }).expect(200);
    const after = await db.one(`select stock from product_variants where id = $1`, [vid]);
    expect(after.stock).toBe(8);

    const mine = await http.get('/account/orders').set(auth(customerToken)).expect(200);
    expect(mine.body.items[0].status).toBe('cancelled');
    const addresses = await http.get('/account/addresses').set(auth(customerToken)).expect(200);
    expect(addresses.body).toHaveLength(1);
    expect(addresses.body[0].is_default).toBe(true);
  });

  it('prevents overselling under concurrent checkouts', async () => {
    const product = await http.get('/catalog/products/field-watch-38').expect(200);
    const vid = product.body.variants[0].id;
    await db.exec(`update product_variants set stock = 1 where id = $1`, [vid]);
    const options = await http.get('/checkout/options');
    const tokens: string[] = [];
    for (let i = 0; i < 3; i++) tokens.push((await http.post('/cart/items').send({ variantId: vid, quantity: 1 }).expect(201)).body.token);
    const results = await Promise.all(tokens.map((t, i) =>
      http.post('/checkout/orders').set('x-cart-token', t)
        .send({ email: `race${i}@example.com`, shippingAddress: address, shippingMethodId: options.body.shippingMethods[0].id, paymentProvider: 'manual' }),
    ));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(2);
    const { stock } = await db.one(`select stock from product_variants where id = $1`, [vid]);
    expect(stock).toBe(0);
  });

  it('verifies and deduplicates payment webhooks', async () => {
    const product = await http.get('/catalog/products/canvas-tote').expect(200);
    const cart = await http.post('/cart/items').send({ variantId: product.body.variants[0].id, quantity: 1 }).expect(201);
    const options = await http.get('/checkout/options');
    const placed = await http.post('/checkout/orders').set('x-cart-token', cart.body.token)
      .send({ email: 'webhook@example.com', shippingAddress: address, shippingMethodId: options.body.shippingMethods[0].id, paymentProvider: 'manual' })
      .expect(201);
    const id = placed.body.order.id;
    const body = JSON.stringify({ id: 'evt_test_1', type: 'checkout.session.completed', data: { object: { id: 'cs_test_1', payment_status: 'paid', payment_intent: 'pi_1', metadata: { order_id: id } } } });
    const t = Math.floor(Date.now() / 1000);
    const signature = `t=${t},v1=${createHmac('sha256', WEBHOOK_SECRET).update(`${t}.${body}`).digest('hex')}`;

    await http.post('/payments/webhooks/stripe').set('content-type', 'application/json').set('stripe-signature', 't=1,v1=bad').send(body).expect(400);
    await http.post('/payments/webhooks/stripe').set('content-type', 'application/json').set('stripe-signature', signature).send(body).expect(200);
    const duplicate = await http.post('/payments/webhooks/stripe').set('content-type', 'application/json').set('stripe-signature', signature).send(body).expect(200);
    expect(duplicate.body.duplicate).toBe(true);
    const order = await db.one(`select payment_status, status from orders where id = $1`, [id]);
    expect(order).toEqual({ payment_status: 'paid', status: 'confirmed' });
  });

  it('manages customer accounts, wishlist and reviews', async () => {
    const me = await http.get('/account/me').set(auth(customerToken)).expect(200);
    expect(me.body.email).toBe('customer@example.com');
    const welcome = await db.maybeOne(`select 1 from email_outbox where template_key = 'welcome' and to_email = 'customer@example.com'`);
    expect(welcome).toBeTruthy();

    const updated = await http.patch('/account/me').set(auth(customerToken)).send({ fullName: 'Casey Customer', role: 'admin' }).expect(200);
    expect(updated.body.full_name).toBe('Casey Customer');
    expect(updated.body.role).toBe('customer');
    await http.get('/admin/orders').set(auth(customerToken)).expect(403);

    const product = await http.get('/catalog/products/wool-overcoat').expect(200);
    const wish = await http.put(`/account/wishlist/${product.body.id}`).set(auth(customerToken)).expect(200);
    expect(wish.body.productIds).toContain(product.body.id);
    const list = await http.get('/account/wishlist').set(auth(customerToken)).expect(200);
    expect(list.body[0].slug).toBe('wool-overcoat');

    const review = await http.post(`/catalog/products/${product.body.id}/reviews`).set(auth(customerToken)).send({ rating: 5, title: 'Superb', body: 'Warm and beautifully made.' }).expect(201);
    expect(review.body.status).toBe('pending');
    await http.patch(`/admin/reviews/${review.body.id}`).set(auth(adminToken)).send({ status: 'approved' }).expect(200);
    const reviews = await http.get(`/catalog/products/${product.body.id}/reviews`).expect(200);
    expect(reviews.body.items[0].author).toBe('Casey');
    const rated = await http.get('/catalog/products/wool-overcoat').expect(200);
    expect(rated.body.rating_count).toBe(1);
  });

  it('merges a guest cart into the customer cart on sign in', async () => {
    const product = await http.get('/catalog/products/ribbed-beanie').expect(200);
    const guest = await http.post('/cart/items').send({ variantId: product.body.variants[0].id, quantity: 1 }).expect(201);
    const merged = await http.post('/cart/merge').set(auth(customerToken)).set('x-cart-token', guest.body.token).expect(201);
    expect(merged.body.lines.some((l: any) => l.slug === 'ribbed-beanie')).toBe(true);
    const gone = await db.maybeOne(`select 1 from carts where token = $1`, [guest.body.token]);
    expect(gone).toBeNull();
  });

  it('supports admin catalogue management with validation and audit', async () => {
    await http.post('/admin/categories').set(auth(adminToken)).send({ name: '' }).expect(400);
    await http.post('/admin/categories').set(auth(adminToken)).send({ name: 'Footwear', bogus: true }).expect(400);
    const category = await http.post('/admin/categories').set(auth(adminToken)).send({ name: 'Footwear' }).expect(201);
    expect(category.body.slug).toBe('footwear');
    await http.post('/admin/categories').set(auth(adminToken)).send({ name: 'Footwear' }).expect(409);
    const child = await http.post('/admin/categories').set(auth(adminToken)).send({ name: 'Sandals' }).expect(201);
    const moved = await http.post('/admin/categories/reorder').set(auth(adminToken)).send({ items: [{ id: category.body.id, sortOrder: 0, parentId: null }, { id: child.body.id, sortOrder: 0, parentId: category.body.id }] }).expect(200);
    expect(moved.body.updated).toBe(2);
    expect((await http.get(`/admin/categories/${child.body.id}`).set(auth(adminToken)).expect(200)).body.parent_id).toBe(category.body.id);
    await http.post('/admin/categories/reorder').set(auth(adminToken)).send({ items: [{ id: category.body.id, sortOrder: 0, parentId: child.body.id }] }).expect(400);
    await http.post('/admin/categories/reorder').set(auth(adminToken)).send({ items: [{ id: category.body.id, sortOrder: 0, parentId: category.body.id }] }).expect(400);
    await http.post('/admin/categories/reorder').set(auth(adminToken)).send({ items: [{ id: '00000000-0000-4000-8000-000000000000', sortOrder: 0 }] }).expect(400);
    await http.post('/admin/discounts/reorder').set(auth(adminToken)).send({ items: [{ id: category.body.id, sortOrder: 0 }] }).expect(400);

    const created = await http.post('/admin/products').set(auth(adminToken)).send({
      title: 'Suede Chukka Boot', price: 210, status: 'active', categoryId: category.body.id, optionNames: ['Size'],
      variants: [{ sku: 'CHUKKA-9', options: { Size: '9' }, stock: 4 }, { sku: 'CHUKKA-10', options: { Size: '10' }, stock: 6 }],
    }).expect(201);
    expect(created.body.slug).toBe('suede-chukka-boot');
    expect(created.body.variants.map((v: any) => v.stock)).toEqual([4, 6]);

    const edited = await http.patch(`/admin/products/${created.body.id}`).set(auth(adminToken)).send({
      variants: [{ id: created.body.variants[0].id, sku: 'CHUKKA-9', options: { Size: '9' }, stock: 2 }],
    }).expect(200);
    expect(edited.body.variants).toHaveLength(1);
    const movement = await db.one(`select delta, reason from inventory_movements where variant_id = $1 order by id desc limit 1`, [created.body.variants[0].id]);
    expect(movement).toEqual({ delta: -2, reason: 'product_edit' });

    const csv = await http.get('/admin/products/export').set(auth(adminToken)).expect(200);
    expect(csv.text).toContain('CHUKKA-9');
    const imported = await http.post('/admin/products/import').set(auth(adminToken))
      .attach('file', Buffer.from('handle,title,price,status,variant_sku,variant_options,variant_stock\nlinen-shirt,Linen Shirt,79,active,LIN-S,Size=S,5\nlinen-shirt,Linen Shirt,79,active,LIN-M,Size=M,7\n'), 'products.csv')
      .expect(201);
    expect(imported.body).toEqual({ created: 1, updated: 0, errors: [] });
    const linen = await http.get('/catalog/products/linen-shirt').expect(200);
    expect(linen.body.variants).toHaveLength(2);

    const bulk = await http.post('/admin/products/bulk').set(auth(adminToken)).send({ ids: [created.body.id, linen.body.id], action: 'feature' }).expect(201);
    expect(bulk.body.affected).toBe(2);

    const audit = await http.get('/admin/audit-logs?q=Product').set(auth(adminToken)).expect(200);
    expect(audit.body.total).toBeGreaterThan(2);
  });

  it('reports sales and inventory metrics', async () => {
    const summary = await http.get('/admin/reports/summary?days=30').set(auth(adminToken)).expect(200);
    expect(summary.body.current.paid_orders).toBeGreaterThanOrEqual(1);
    expect(summary.body.inventory.sku_count).toBeGreaterThan(50);
    const trend = await http.get('/admin/reports/trend?days=7').set(auth(adminToken)).expect(200);
    expect(trend.body).toHaveLength(7);
    const breakdown = await http.get('/admin/reports/breakdown?days=30').set(auth(adminToken)).expect(200);
    expect(breakdown.body.methods.length).toBeGreaterThanOrEqual(1);
    expect(breakdown.body.methods[0]).toEqual(expect.objectContaining({ method: expect.any(String), orders: expect.any(Number) }));
    expect(Array.isArray(breakdown.body.cities)).toBe(true);
    await http.post('/events').send({ sessionId: 'session-abc-123', type: 'page_view' }).expect(204);
    const conversion = await http.get('/admin/reports/conversion').set(auth(adminToken)).expect(200);
    expect(conversion.body.sessions).toBe(1);
  });

  it('processes the email outbox and records delivery', async () => {
    const email = app.get(EmailService);
    let processed = 0;
    for (let i = 0; i < 10; i++) {
      const n = await email.processOutbox();
      processed += n;
      if (!n) break;
    }
    expect(processed).toBeGreaterThan(5);
    const pending = await db.one(`select count(*)::int as count from email_outbox where status <> 'sent'`);
    expect(pending.count).toBe(0);
    const rendered = await email.render('order_confirmation', { orderNumber: 1, total: '$1', orderUrl: 'x', itemsTable: '<table></table>' }, halkonId);
    expect(rendered.subject).toBe('Order #1 received. Thank you for shopping with Halkon!');
    expect(rendered.html).toContain('Track your order');
    expect(rendered.html).toContain('Halkon');
  });

  it('accepts support requests and admin replies', async () => {
    const ticket = await http.post('/support/tickets').send({ name: 'Sam', email: 'sam@example.com', subject: 'Sizing help', message: 'Which size should I order for the overcoat?' }).expect(201);
    const reply = await http.post(`/admin/support/${ticket.body.id}/reply`).set(auth(adminToken)).send({ message: 'We recommend your usual size.' }).expect(201);
    expect(reply.body.messages).toHaveLength(2);
    expect(reply.body.status).toBe('pending');
    expect(reply.body.customer).toEqual(expect.objectContaining({ order_count: expect.any(Number) }));
    expect(Array.isArray(reply.body.orders)).toBe(true);
    const inbox = await http.get('/admin/support?status=pending').set(auth(adminToken)).expect(200);
    const row = inbox.body.items.find((t: any) => t.id === ticket.body.id);
    expect(row).toMatchObject({ last_message: 'We recommend your usual size.', last_from_staff: true });
    await http.put('/admin/settings/quick_replies').set(auth(adminToken)).send({ value: { items: [{ id: 'q1', title: 'Delivery time', body: 'Delivery takes 2 to 4 working days.' }] }, isPublic: false }).expect(200);
    const boot = await http.get('/store/bootstrap').expect(200);
    expect(JSON.stringify(boot.body)).not.toContain('Delivery takes 2 to 4');
  });
});
