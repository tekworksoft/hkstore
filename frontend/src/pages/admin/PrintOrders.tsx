import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { QrCode } from '@/components/admin/Codes';
import { Button } from '@/components/ui/Button';
import { Alert, PageLoader } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { date, money } from '@/lib/format';
import { invoiceNumber } from '@/lib/invoice';
import { storefrontUrl, useActiveStore } from '@/lib/tenant';
import { useStore } from '@/providers/StoreProvider';
import { AdminPageHead } from './shared';

const PAYMENT_LABELS: Record<string, string> = { cod: 'Cash on delivery', bank: 'Bank transfer', easypaisa: 'Easypaisa', jazzcash: 'JazzCash' };

function Address({ a }: { a: Record<string, string | undefined> | null }) {
  if (!a) return null;
  return (
    <div className="inv-address">
      <strong>{a.fullName}</strong>
      <span>{a.line1}</span>
      {a.line2 && <span>{a.line2}</span>}
      <span>{[a.city, a.region, a.postalCode].filter(Boolean).join(', ')}</span>
      {a.country && <span>{a.country}</span>}
      {a.phone && <span>{a.phone}</span>}
    </div>
  );
}

function Document({ order, type, base }: { order: any; type: 'invoice' | 'slip'; base: string }) {
  const { settings } = useStore();
  const store = settings.store;
  const c = order.currency;
  const paid = ['paid', 'partially_refunded', 'refunded'].includes(order.payment_status);
  const method = PAYMENT_LABELS[order.payment_method] ?? (order.payment_provider === 'manual' ? 'Cash on delivery' : order.payment_provider);
  const due = paid ? 0 : Number(order.total) - Number(order.refunded_total ?? 0);
  return (
    <article className="inv">
      <header className="inv-head">
        <div>
          {store.logoUrl ? <img className="inv-logo" src={store.logoUrl} alt={store.name} /> : <strong className="inv-store">{store.name}</strong>}
          <div className="inv-from">
            {store.address && <span>{store.address}</span>}
            {store.phone && <span>{store.phone}</span>}
            {(store.supportEmail || store.email) && <span>{store.supportEmail || store.email}</span>}
          </div>
        </div>
        <div className="inv-meta">
          <h1>{type === 'invoice' ? 'Invoice' : 'Packing slip'}</h1>
          {type === 'invoice' && <div><span>Invoice</span><strong>{invoiceNumber(order.number)}</strong></div>}
          <div><span>Order</span><strong>#{order.number}</strong></div>
          <div><span>Date</span><strong>{date(order.placed_at)}</strong></div>
          {type === 'invoice' && <div><span>Payment</span><strong>{method} · {paid ? 'Paid' : 'Not paid yet'}</strong></div>}
          {type === 'slip' && order.shipping_method_name && <div><span>Delivery</span><strong>{order.shipping_method_name}</strong></div>}
        </div>
      </header>
      <section className="inv-parties">
        <div><span className="inv-label">{type === 'invoice' ? 'Bill to' : 'Ship to'}</span><Address a={type === 'invoice' ? order.billing_address ?? order.shipping_address : order.shipping_address} /><span className="inv-email">{order.email}</span></div>
        {type === 'invoice' && <div><span className="inv-label">Ship to</span><Address a={order.shipping_address} /></div>}
        {order.access_token && base && (
          <div className="inv-track">
            <QrCode value={`${base}/orders/${order.access_token}`} className="inv-qr" />
            <span>Scan to track this order</span>
          </div>
        )}
      </section>
      <table className="inv-items">
        <thead>
          <tr><th>Item</th><th>SKU</th><th className="r">Qty</th>{type === 'invoice' && <><th className="r">Price</th><th className="r">Total</th></>}{type === 'slip' && <th className="r">Packed</th>}</tr>
        </thead>
        <tbody>
          {order.items.map((i: any) => (
            <tr key={i.id}>
              <td><strong>{i.title}</strong>{i.variant_title && i.variant_title !== 'Default' && <div className="inv-sub">{i.variant_title}</div>}</td>
              <td className="mono">{i.sku}</td>
              <td className="r">{i.quantity}</td>
              {type === 'invoice' && <><td className="r">{money(i.unit_price, c)}</td><td className="r">{money(i.total, c)}</td></>}
              {type === 'slip' && <td className="r"><span className="inv-box" /></td>}
            </tr>
          ))}
        </tbody>
      </table>
      {type === 'invoice' && (
        <table className="inv-totals">
          <tbody>
            <tr><td>Subtotal</td><td className="r">{money(order.subtotal, c)}</td></tr>
            {Number(order.discount_total) > 0 && <tr><td>Discount{order.discount_code ? ` (${order.discount_code})` : ''}</td><td className="r">−{money(order.discount_total, c)}</td></tr>}
            <tr><td>Delivery{order.shipping_method_name ? ` · ${order.shipping_method_name}` : ''}</td><td className="r">{money(order.shipping_total, c)}</td></tr>
            {Number(order.tax_total) > 0 && <tr><td>Tax</td><td className="r">{money(order.tax_total, c)}</td></tr>}
            <tr className="inv-grand"><td>Total</td><td className="r">{money(order.total, c)}</td></tr>
            {Number(order.refunded_total) > 0 && <tr><td>Refunded</td><td className="r">−{money(order.refunded_total, c)}</td></tr>}
            <tr className="inv-due"><td>{paid ? 'Amount paid' : 'Amount to collect'}</td><td className="r">{money(paid ? Number(order.total) - Number(order.refunded_total ?? 0) : due, c)}</td></tr>
          </tbody>
        </table>
      )}
      {type === 'slip' && order.notes && <p className="inv-notes"><strong>Customer note:</strong> {order.notes}</p>}
      <footer className="inv-foot">{type === 'invoice' ? `Thank you for shopping with ${store.name}.` : `${order.items.reduce((n: number, i: any) => n + i.quantity, 0)} items in this parcel.`}</footer>
    </article>
  );
}

export function PrintOrders() {
  const [params] = useSearchParams();
  const ids = useMemo(() => (params.get('ids') ?? '').split(',').filter((id) => /^[0-9a-f-]{36}$/.test(id)).slice(0, 50), [params]);
  const type = params.get('type') === 'slip' ? 'slip' : 'invoice';
  const slug = useActiveStore();
  const base = slug ? storefrontUrl(slug) : '';
  const { data, isPending, error } = useQuery({ queryKey: ['admin', 'print-orders', ids], queryFn: () => Promise.all(ids.map((id) => api<any>(`/admin/orders/${id}`))), enabled: ids.length > 0 });
  if (!ids.length) return <Alert kind="info">Choose orders on the <Link to="/admin/orders">Orders</Link> page first.</Alert>;
  if (isPending) return <PageLoader />;
  if (error) return <Alert kind="danger">{(error as Error).message}</Alert>;
  const other = new URLSearchParams(params);
  other.set('type', type === 'invoice' ? 'slip' : 'invoice');
  return (
    <>
      <div className="no-print">
        <AdminPageHead
          title={type === 'invoice' ? `Invoice${ids.length > 1 ? 's' : ''}` : `Packing slip${ids.length > 1 ? 's' : ''}`}
          back={<Link to={ids.length === 1 ? `/admin/orders/${ids[0]}` : '/admin/orders'} className="small cluster" style={{ textDecoration: 'none' }}><Icon name="chevronLeft" size={16} />{ids.length === 1 ? 'Order' : 'Orders'}</Link>}
          description="Print, or choose Save as PDF in the print window to email it."
          actions={<><Link className="btn btn-outline" to={`?${other.toString()}`}>{type === 'invoice' ? 'Packing slip' : 'Invoice'}</Link><Button icon="download" onClick={() => window.print()}>Print</Button></>}
        />
      </div>
      <div className="inv-stack">{data!.map((o) => <Document key={o.id} order={o} type={type} base={base} />)}</div>
    </>
  );
}
