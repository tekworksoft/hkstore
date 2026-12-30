import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { DataTable } from '@/components/ui/DataTable';
import { ProductImage } from '@/components/ui/Display';
import { EmptyState, Skeleton, StatusBadge } from '@/components/ui/Feedback';
import { api } from '@/lib/api';
import { date, money, number } from '@/lib/format';
import { Page } from '@/lib/types';
import { GettingStarted } from './GettingStarted';
import { AdminPageHead, useStaffAccess } from './shared';
import { useAuth } from '@/providers/AuthProvider';
import { Greeting } from '@/components/ui/Greeting';
import { useStore } from '@/providers/StoreProvider';



const RANGES = [7, 30, 90, 365];

interface Summary {
  current: { revenue: number; orders: number; paid_orders: number; average_order_value: number; customers: number; newCustomers: number };
  change: { revenue: number | null; orders: number | null; averageOrderValue: number | null };
  pending: { to_fulfil: number; awaiting_payment: number; receipts_to_check: number };
  inventory: { sku_count: number; units: number; stock_value: number; out_of_stock: number; low_stock: number };
  statusBreakdown: { status: string; count: number }[];
}

function useReport<T>(path: string, days: number) {
  const { can } = useStaffAccess();
  return useQuery({ queryKey: ['admin', 'reports', path, days], queryFn: () => api<T>(`/admin/reports/${path}`, { query: { days } }), enabled: can('reports') });
}

function RangePicker({ days, onChange }: { days: number; onChange: (d: number) => void }) {
  return (
    <div className="cluster" role="group" aria-label="Date range" style={{ '--cluster-gap': '4px' } as React.CSSProperties}>
      {RANGES.map((d) => (
        <button key={d} className="chip" aria-pressed={d === days} onClick={() => onChange(d)}>{d === 365 ? '12 months' : `${d} days`}</button>
      ))}
    </div>
  );
}

function Delta({ value }: { value: number | null }) {
  if (value === null || value === undefined) return <span className="stat-delta muted">No prior data</span>;
  return <span className={`stat-delta ${value >= 0 ? 'up' : 'down'}`}>{value >= 0 ? '▲' : '▼'} {Math.abs(value)}% vs previous</span>;
}

export function TrendChart({ data }: { data: { date: string; revenue: number; orders: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!data.length) return null;
  const w = 720;
  const h = 220;
  const pad = { l: 8, r: 8, t: 12, b: 24 };
  const peak = Math.max(...data.map((d) => d.revenue));
  const max = Math.max(1, peak);
  const step = (w - pad.l - pad.r) / data.length;
  const barW = Math.max(2, step * 0.62);
  const y = (v: number) => pad.t + (h - pad.t - pad.b) * (1 - v / max);
  const labelEvery = Math.ceil(data.length / 8);
  const active = hover !== null ? data[hover] : null;
  return (
    <div style={{ position: 'relative' }}>
      <div className="spread small" style={{ minHeight: 24 }}>
        <span className="muted">{active ? date(active.date) : 'Daily revenue'}</span>
        <span className="tabular" style={{ fontWeight: 700 }}>{active ? `${money(active.revenue)} · ${active.orders} orders` : peak > 0 ? `Peak ${money(peak)}` : 'No sales in this period'}</span>
      </div>
      <svg className="chart" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label="Revenue by day" onMouseLeave={() => setHover(null)}>
        {[0.25, 0.5, 0.75, 1].map((f) => <line key={f} className="chart-grid" x1={0} x2={w} y1={y(max * f)} y2={y(max * f)} />)}
        {data.map((d, i) => (
          <g key={d.date} onMouseEnter={() => setHover(i)}>
            <rect x={pad.l + i * step} y={pad.t} width={step} height={h - pad.t - pad.b} fill="transparent" />
            <rect className="chart-bar" x={pad.l + i * step + (step - barW) / 2} y={y(d.revenue)} width={barW} height={Math.max(0, h - pad.b - y(d.revenue))} rx={Math.min(3, barW / 2)} style={hover === i ? { fill: 'var(--pink)', opacity: 1 } : undefined} />
            {i % labelEvery === 0 && <text className="chart-label" x={pad.l + i * step + step / 2} y={h - 6} textAnchor="middle">{date(d.date, { month: 'short', day: 'numeric' })}</text>}
          </g>
        ))}
      </svg>
    </div>
  );
}

export function Dashboard() {
  const [days, setDays] = useState(30);
  const navigate = useNavigate();
  const summary = useReport<Summary>('summary', days);
  const trend = useReport<{ date: string; revenue: number; orders: number }[]>('trend', days);
  const best = useReport<{ product_id: string; title: string; units: number; revenue: number; image: string | null; slug: string }[]>('best-sellers', days);
  const low = useReport<{ id: string; product_id: string; sku: string; title: string; variant_title: string; stock: number }[]>('low-stock', days);
  const recent = useQuery({ queryKey: ['admin', '/admin/orders', 'recent'], queryFn: () => api<Page<any>>('/admin/orders', { query: { pageSize: 6 } }) });
  const s = summary.data;
  const { profile } = useAuth();
  const { settings, store } = useStore();
  const first = profile?.full_name?.trim().split(/\s+/)[0];
  const storeName = settings.store.name || store?.name;

  const kpis = s
    ? [
        { label: 'Net revenue', value: money(s.current.revenue), delta: s.change.revenue },
        { label: 'Orders', value: number(s.current.orders), delta: s.change.orders },
        { label: 'Average order', value: money(s.current.average_order_value), delta: s.change.averageOrderValue },
        { label: 'New customers', value: number(s.current.newCustomers), delta: undefined },
      ]
    : [];

  return (
    <>
      <AdminPageHead title={<Greeting name={first} />} description={`Here is how ${storeName || 'your store'} is doing.`} actions={<RangePicker days={days} onChange={setDays} />} />
      <GettingStarted />
      <div className="kpis">
        {summary.isPending
          ? Array.from({ length: 4 }, (_, i) => <div key={i} className="card kpi" aria-hidden="true"><Skeleton width="45%" height={11} /><Skeleton width="70%" height={28} style={{ margin: '8px 0 6px' }} /><Skeleton width="55%" height={10} /></div>)
          : kpis.map((k) => (
              <div key={k.label} className="card kpi">
                <span className="eyebrow">{k.label}</span>
                <span className="stat-value">{k.value}</span>
                {k.delta !== undefined && <Delta value={k.delta} />}
              </div>
            ))}
      </div>
      {s && (s.pending.to_fulfil > 0 || s.pending.awaiting_payment > 0 || s.inventory.low_stock > 0 || s.pending.receipts_to_check > 0) && (
        <div className="cluster" style={{ marginBottom: 16 }}>
          {s.pending.receipts_to_check > 0 && <Link className="chip chip-attention" to="/admin/orders?receipt=to_check"><StatusBadge status="submitted" label="Receipts" /> {s.pending.receipts_to_check} payment receipt{s.pending.receipts_to_check === 1 ? '' : 's'} to check</Link>}
          {s.pending.to_fulfil > 0 && <Link className="chip" to="/admin/orders?status=confirmed"><StatusBadge status="confirmed" /> {s.pending.to_fulfil} to fulfil</Link>}
          {s.pending.awaiting_payment > 0 && <Link className="chip" to="/admin/orders?status=pending"><StatusBadge status="pending" /> {s.pending.awaiting_payment} awaiting payment</Link>}
          {s.inventory.low_stock + s.inventory.out_of_stock > 0 && <Link className="chip" to="/admin/inventory?lowStock=true"><StatusBadge status="failed" /> {s.inventory.low_stock + s.inventory.out_of_stock} low or out of stock</Link>}
        </div>
      )}
      <div className="admin-grid-2">
        <div className="stack">
          <div className="card">
            <h2 className="card-title">Sales trend</h2>
            {trend.data ? <TrendChart data={trend.data} /> : <Skeleton height={240} />}
          </div>
          <div className="stack" style={{ '--stack-gap': '12px' } as React.CSSProperties}>
            <div className="spread"><h2 className="h4">Recent orders</h2><Link to="/admin/orders" className="small">View all</Link></div>
            <DataTable
              rows={recent.data?.items}
              loading={recent.isPending}
              rowKey={(r) => r.id}
              onRowClick={(r) => navigate(`/admin/orders/${r.id}`)}
              columns={[
                { key: 'number', header: 'Order', primary: true, render: (r) => <strong>#{r.number}</strong> },
                { key: 'customer', header: 'Customer', render: (r) => <span className="truncate" style={{ maxWidth: 200, display: 'inline-block' }}>{r.customer_name || r.email}</span> },
                { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
                { key: 'total', header: 'Total', align: 'right', render: (r) => money(r.total, r.currency) },
              ]}
              empty={<EmptyState icon="box" title="No orders yet">Orders will appear here as soon as customers check out.</EmptyState>}
            />
          </div>
        </div>
        <div className="stack">
          <div className="card">
            <h2 className="card-title">Best sellers</h2>
            {best.data?.length ? (
              <div className="stack" style={{ '--stack-gap': '12px' } as React.CSSProperties}>
                {best.data.slice(0, 6).map((p, i) => (
                  <Link key={p.product_id} to={`/admin/products/${p.product_id}`} className="cluster" style={{ flexWrap: 'nowrap', textDecoration: 'none' }}>
                    <span className="section-index">{String(i + 1).padStart(2, '0')}</span>
                    <div style={{ width: 36, flex: 'none', borderRadius: 6, overflow: 'hidden' }}><ProductImage image={p.image ? { url: p.image, alt: p.title } : null} seed={p.slug ?? p.title} title={p.title} sizes="36px" /></div>
                    <span className="small truncate" style={{ flex: 1, fontWeight: 600 }}>{p.title}</span>
                    <span className="tiny muted tabular">{p.units} sold</span>
                  </Link>
                ))}
              </div>
            ) : <p className="small muted">No sales in this period.</p>}
          </div>
          <div className="card">
            <h2 className="card-title">Inventory</h2>
            {s && (
              <dl className="stack" style={{ '--stack-gap': '8px', margin: 0 } as React.CSSProperties}>
                {[['Active SKUs', number(s.inventory.sku_count)], ['Units on hand', number(s.inventory.units)], ['Stock value', money(s.inventory.stock_value)], ['Low stock', number(s.inventory.low_stock)], ['Out of stock', number(s.inventory.out_of_stock)]].map(([k, v]) => (
                  <div key={k} className="summary-row"><dt className="muted">{k}</dt><dd style={{ margin: 0 }} className="tabular">{v}</dd></div>
                ))}
              </dl>
            )}
          </div>
          <div className="card">
            <h2 className="card-title">Low stock alerts</h2>
            {low.data?.length ? (
              <div className="stack" style={{ '--stack-gap': '8px' } as React.CSSProperties}>
                {low.data.slice(0, 8).map((v) => (
                  <Link key={v.id} to={`/admin/products/${v.product_id}`} className="summary-row" style={{ textDecoration: 'none' }}>
                    <span className="truncate small">{v.title}{v.variant_title !== 'Default' && <span className="muted"> · {v.variant_title}</span>}</span>
                    <span className={`badge ${v.stock === 0 ? 'badge-danger' : 'badge-warning'}`}>{v.stock}</span>
                  </Link>
                ))}
              </div>
            ) : <p className="small muted">All products are above their stock thresholds.</p>}
          </div>
        </div>
      </div>
    </>
  );
}

const METHOD_LABELS: Record<string, string> = { cod: 'Cash on delivery', bank: 'Bank transfer', easypaisa: 'Easypaisa', jazzcash: 'JazzCash', stripe: 'Card' };

function ShareBars({ rows, empty }: { rows: { key: string; label: string; orders: number; revenue: number }[]; empty: string }) {
  const total = rows.reduce((sum, r) => sum + Number(r.revenue), 0);
  if (!rows.length || !total) return <p className="small muted">{empty}</p>;
  return (
    <div className="share-bars">
      {rows.map((r) => {
        const pct = Math.round((Number(r.revenue) / total) * 100);
        return (
          <div key={r.key} className="share-row">
            <div className="spread"><strong className="small">{r.label}</strong><span className="small tabular">{money(r.revenue)} <span className="muted">· {number(r.orders)} order{r.orders === 1 ? '' : 's'}</span></span></div>
            <span className="share-track" aria-label={`${pct}% of revenue`}><span style={{ width: `${Math.max(pct, 2)}%` }} /></span>
            <span className="tiny muted tabular">{pct}%</span>
          </div>
        );
      })}
    </div>
  );
}

export function Reports() {
  const [days, setDays] = useState(30);
  const conversion = useReport<{ sessions: number; product_views: number; add_to_cart: number; checkout_start: number; purchases: number; conversionRate: number | null; note: string }>('conversion', days);
  const products = useReport<{ id: string; title: string; views: number; add_to_carts: number; units: number; revenue: number; conversion_rate: number | null }[]>('products', days);
  const trend = useReport<{ date: string; revenue: number; orders: number }[]>('trend', days);
  const breakdown = useReport<{ methods: { method: string; orders: number; revenue: number }[]; cities: { city: string; orders: number; revenue: number }[] }>('breakdown', days);
  const c = conversion.data;
  const steps = c ? [['Sessions', c.sessions], ['Viewed a product', c.product_views], ['Added to bag', c.add_to_cart], ['Started checkout', c.checkout_start], ['Purchased', c.purchases]] as const : [];
  const top = Math.max(1, ...steps.map(([, v]) => v));
  return (
    <>
      <AdminPageHead title="Reports" description="Sales, conversion and product performance from first-party data." actions={<RangePicker days={days} onChange={setDays} />} />
      <div className="admin-grid-even" style={{ marginBottom: 16 }}>
        <div className="card">
          <h2 className="card-title">Revenue</h2>
          {trend.data ? <TrendChart data={trend.data} /> : <Skeleton height={240} />}
        </div>
        <div className="card">
          <h2 className="card-title">Conversion funnel {c?.conversionRate !== null && c?.conversionRate !== undefined && <span className="badge badge-success" style={{ marginLeft: 8 }}>{c.conversionRate}% conversion</span>}</h2>
          <div className="funnel">
            {steps.map(([label, value]) => (
              <div key={label} className="funnel-row">
                <span>{label}</span>
                <span className="funnel-bar"><span style={{ width: `${(value / top) * 100}%` }} /></span>
                <span className="tabular" style={{ textAlign: 'right' }}>{number(value)}</span>
              </div>
            ))}
          </div>
          {c && <p className="tiny muted" style={{ marginTop: 12 }}>{c.note}</p>}
        </div>
      </div>
      <div className="admin-grid-even" style={{ marginBottom: 16 }}>
        <div className="card">
          <h2 className="card-title">How customers paid</h2>
          {breakdown.data ? <ShareBars rows={breakdown.data.methods.map((m) => ({ key: m.method, label: METHOD_LABELS[m.method] ?? m.method, orders: m.orders, revenue: m.revenue }))} empty="No paid orders in this period yet." /> : <Skeleton height={160} />}
        </div>
        <div className="card">
          <h2 className="card-title">Top cities</h2>
          {breakdown.data ? <ShareBars rows={breakdown.data.cities.map((m) => ({ key: m.city, label: m.city, orders: m.orders, revenue: m.revenue }))} empty="Cities appear here once paid orders come in." /> : <Skeleton height={160} />}
        </div>
      </div>
      <DataTable
        rows={products.data}
        loading={products.isPending}
        rowKey={(r) => r.id}
        caption="Product performance"
        columns={[
          { key: 'title', header: 'Product', primary: true, render: (r) => <Link to={`/admin/products/${r.id}`}><strong>{r.title}</strong></Link> },
          { key: 'views', header: 'Views', align: 'right', render: (r) => number(r.views) },
          { key: 'add_to_carts', header: 'Add to bag', align: 'right', render: (r) => number(r.add_to_carts) },
          { key: 'units', header: 'Units sold', align: 'right', render: (r) => number(r.units) },
          { key: 'revenue', header: 'Revenue', align: 'right', render: (r) => money(r.revenue) },
          { key: 'conversion_rate', header: 'Conversion', align: 'right', render: (r) => (r.conversion_rate === null ? '—' : `${r.conversion_rate}%`) },
        ]}
      />
    </>
  );
}
