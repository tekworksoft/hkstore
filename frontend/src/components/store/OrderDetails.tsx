import { Link } from 'react-router';
import { dateTime, humanize, money } from '@/lib/format';
import { OrderView } from '@/lib/types';
import { ProductImage } from '../ui/Display';
import { StatusBadge } from '../ui/Feedback';
import { AddressBlock } from './AddressFields';
import { PaymentPanel } from './PaymentPanel';

const STEPS = ['placed', 'confirmed', 'shipped', 'delivered'];

function stepIndex(order: OrderView) {
  if (order.status === 'delivered') return 3;
  if (order.status === 'shipped') return 2;
  if (['confirmed', 'processing'].includes(order.status) || order.payment_status === 'paid') return 1;
  return 0;
}

export function OrderProgress({ order }: { order: OrderView }) {
  if (['cancelled', 'refunded'].includes(order.status)) return null;
  const current = stepIndex(order);
  return (
    <div className="progress-steps" aria-label={`Order progress: ${STEPS[current]}`}>
      {STEPS.map((s, i) => (
        <span key={s} className={`progress-step${i <= current ? ' done' : ''}`}>{humanize(s)}</span>
      ))}
    </div>
  );
}

export function OrderDetails({ order }: { order: OrderView }) {
  const c = order.currency;
  return (
    <div className="stack" style={{ '--stack-gap': 'var(--space-6)' } as React.CSSProperties}>
      <div className="card stack">
        <div className="spread">
          <div className="stack" style={{ '--stack-gap': '4px' } as React.CSSProperties}>
            <span className="eyebrow">Order #{order.number}</span>
            <span className="small muted">Placed {dateTime(order.placed_at)}</span>
          </div>
          <div className="cluster">
            <StatusBadge status={order.status} label="Order" />
            <StatusBadge status={order.payment_status} label="Payment" />
          </div>
        </div>
        <OrderProgress order={order} />
        {order.receipt_status === 'submitted' && order.payment_status !== 'paid' && <span className="badge badge-info">Receipt received · being checked</span>}
        {order.tracking_number && (
          <div className="alert">
            <div>
              Shipped with <strong>{order.carrier}</strong> · Tracking <span className="mono">{order.tracking_number}</span>
              {order.tracking_url && <> · <a href={order.tracking_url} target="_blank" rel="noopener noreferrer">Track package</a></>}
            </div>
          </div>
        )}
      </div>

      <PaymentPanel order={order} />

      <div className="grid-auto" style={{ '--min': '280px' } as React.CSSProperties}>
        <div className="card">
          <h2 className="card-title">Items</h2>
          <div className="stack" style={{ '--stack-gap': '14px' } as React.CSSProperties}>
            {order.items.map((item) => (
              <div key={item.id} className="cluster" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                <div style={{ width: 56, flex: 'none', borderRadius: 8, overflow: 'hidden' }}>
                  <ProductImage image={item.image_url ? { url: item.image_url, alt: item.title } : null} seed={item.title} title={item.title} sizes="56px" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{item.title}</div>
                  <div className="small muted">{item.variant_title !== 'Default' && `${item.variant_title} · `}Qty {item.quantity}</div>
                </div>
                <span className="tabular small">{money(item.total, c)}</span>
              </div>
            ))}
          </div>
          <hr className="rule" style={{ margin: '16px 0' }} />
          <div className="summary">
            <div className="summary-row"><span>Subtotal</span><span className="tabular">{money(order.subtotal, c)}</span></div>
            {order.discount_total > 0 && <div className="summary-row"><span>Discount{order.discount_code ? ` (${order.discount_code.toUpperCase()})` : ''}</span><span className="tabular discount">−{money(order.discount_total, c)}</span></div>}
            <div className="summary-row"><span>Shipping · {order.shipping_method_name}</span><span className="tabular">{order.shipping_total ? money(order.shipping_total, c) : 'Free'}</span></div>
            <div className="summary-row"><span>Tax</span><span className="tabular">{money(order.tax_total, c)}</span></div>
            {order.refunded_total > 0 && <div className="summary-row"><span>Refunded</span><span className="tabular">−{money(order.refunded_total, c)}</span></div>}
            <div className="summary-row total"><span>Total</span><span className="tabular">{money(order.total, c)}</span></div>
          </div>
        </div>
        <div className="stack">
          <div className="card">
            <h2 className="card-title">Shipping to</h2>
            <AddressBlock address={order.shipping_address} />
          </div>
          <div className="card">
            <h2 className="card-title">Updates</h2>
            <ol className="timeline">
              {order.events.map((e, i) => (
                <li key={i}>
                  <div>
                    <div className="small">{e.message}</div>
                    <div className="tiny muted">{dateTime(e.created_at)}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <p className="small muted">Questions about this order? <Link to={`/contact?order=${order.number}`}>Contact support</Link></p>
        </div>
      </div>
    </div>
  );
}
