import { useQuery } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AddressBlock } from '@/components/store/AddressFields';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { ProductImage } from '@/components/ui/Display';
import { Checkbox, SelectField, TextArea, TextField } from '@/components/ui/Field';
import { Alert, EmptyState, ErrorState, PageLoader, StatusBadge, useToast } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { ConfirmDialog, Drawer, Modal } from '@/components/ui/Overlay';
import { api, downloadFile } from '@/lib/api';
import { date, dateTime, humanize, money, number } from '@/lib/format';
import { useAuth } from '@/providers/AuthProvider';
import { PrivateImage } from '@/components/ui/PrivateImage';
import { Avatar } from '@/components/ui/Menu';

import { customerTier, whatsappLink } from '@/lib/contact';
import { AdminPageHead, FilterSelect, SearchInput, statusOptions, useAdminList, useAdminMutation, useListParams, useOptions } from './shared';

const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'];
const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded', 'partially_refunded', 'unpaid'];
const FULFILMENT_STATUSES = ['unfulfilled', 'packed', 'shipped', 'delivered', 'returned'];

const back = (to: string, label: string) => <Link to={to} className="small cluster" style={{ textDecoration: 'none' }}><Icon name="chevronLeft" size={16} />{label}</Link>;

export function Orders() {
  const list = useListParams();
  const navigate = useNavigate();
  const { data, isPending } = useAdminList<any>('/admin/orders', list.query);
  const exportQuery = new URLSearchParams(Object.entries(list.query).filter(([k]) => !['page'].includes(k))).toString();
  return (
    <>
      <AdminPageHead
        title="Orders"
        description={data ? `${number(data.total)} orders` : undefined}
        actions={<Button variant="outline" icon="download" onClick={() => downloadFile(`/admin/orders/export${exportQuery ? `?${exportQuery}` : ''}`, 'orders.csv')}>Export CSV</Button>}
      />
      <div className="admin-toolbar">
        <SearchInput value={list.get('q')} onChange={(q) => list.set({ q })} placeholder="Order #, email, name or tracking" />
        <FilterSelect label="Status" value={list.get('status')} options={statusOptions(ORDER_STATUSES)} onChange={(status) => list.set({ status })} />
        <FilterSelect label="Payment" value={list.get('paymentStatus')} options={statusOptions(PAYMENT_STATUSES)} onChange={(paymentStatus) => list.set({ paymentStatus })} />
        <FilterSelect label="Fulfilment" value={list.get('fulfillmentStatus')} options={statusOptions(FULFILMENT_STATUSES)} onChange={(fulfillmentStatus) => list.set({ fulfillmentStatus })} />
        <FilterSelect label="Receipts" value={list.get('receipt')} options={[{ value: 'to_check', label: 'Receipts to check' }]} onChange={(receipt) => list.set({ receipt })} />
        <input className="input input-sm" style={{ width: 'auto' }} type="date" aria-label="From date" value={list.get('from')} onChange={(e) => list.set({ from: e.target.value })} />
        <input className="input input-sm" style={{ width: 'auto' }} type="date" aria-label="To date" value={list.get('to')} onChange={(e) => list.set({ to: e.target.value })} />
      </div>
      <DataTable
        pageInfo={data}
        list={list}
        rows={data?.items}
        loading={isPending}
        rowKey={(r) => r.id}
        sort={list.sort}
        onSort={list.toggleSort}
        onRowClick={(r) => navigate(`/admin/orders/${r.id}`)}
        columns={[
          { key: 'number', header: 'Order', primary: true, sortKey: 'number', render: (r) => <Link to={`/admin/orders/${r.id}`}><strong>#{r.number}</strong></Link> },
          { key: 'placed_at', header: 'Date', sortKey: 'placed', render: (r) => <span className="small">{dateTime(r.placed_at)}</span> },
          { key: 'customer', header: 'Customer', render: (r) => <span className="small"><strong>{r.customer_name}</strong><br /><span className="muted">{r.email}</span></span> },
          { key: 'status', header: 'Status', sortKey: 'status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'payment_status', header: 'Payment', render: (r) => <span className="cluster" style={{ '--cluster-gap': '6px' } as React.CSSProperties}><StatusBadge status={r.payment_status} />{r.receipt_status === 'submitted' && r.payment_status !== 'paid' && <span className="badge badge-warning">receipt to check</span>}</span> },
          { key: 'fulfillment_status', header: 'Fulfilment', render: (r) => <StatusBadge status={r.fulfillment_status} /> },
          { key: 'item_count', header: 'Items', align: 'right' },
          { key: 'total', header: 'Total', align: 'right', sortKey: 'total', render: (r) => <strong className="tabular">{money(r.total, r.currency)}</strong> },
        ]}
        empty={<EmptyState icon="box" title="No orders match">Try clearing filters.</EmptyState>}
      />
    </>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const { data: order, isPending, error, refetch } = useQuery({ queryKey: ['admin', 'order', id], queryFn: () => api<any>(`/admin/orders/${id}`) });
  const [dialog, setDialog] = useState<'ship' | 'refund' | 'cancel' | 'paid' | 'receipt' | 'reject' | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [ship, setShip] = useState({ carrier: '', trackingNumber: '', trackingUrl: '' });
  const [refund, setRefund] = useState({ amount: '', reason: '', restock: false });
  const [note, setNote] = useState({ message: '', customerVisible: false });
  const [statusNote, setStatusNote] = useState('');
  const opts = { invalidate: ['order', '/admin/orders'], onSuccess: () => { setDialog(null); refetch(); } };
  const transition = useAdminMutation<string>((status) => ({ path: `/admin/orders/${id}/status`, method: 'PATCH', body: { status, note: statusNote || undefined } }), { ...opts, success: 'Order updated' });
  const shipMutation = useAdminMutation(() => ({ path: `/admin/orders/${id}/ship`, method: 'POST', body: { carrier: ship.carrier, trackingNumber: ship.trackingNumber, trackingUrl: ship.trackingUrl || undefined } }), { ...opts, success: 'Marked as shipped and customer notified' });
  const refundMutation = useAdminMutation(() => ({ path: `/admin/orders/${id}/refunds`, method: 'POST', body: { amount: Number(refund.amount), reason: refund.reason || undefined, restock: refund.restock } }), { ...opts, success: 'Refund recorded' });
  const paidMutation = useAdminMutation(() => ({ path: `/admin/orders/${id}/mark-paid`, method: 'POST', body: {} }), { ...opts, success: 'Payment recorded' });
  const approveReceipt = useAdminMutation(() => ({ path: `/admin/orders/${id}/receipt/approve`, method: 'POST' }), { ...opts, success: 'Payment approved. The customer has been emailed.' });
  const rejectReceipt = useAdminMutation(() => ({ path: `/admin/orders/${id}/receipt/reject`, method: 'POST', body: { note: rejectNote } }), { ...opts, success: 'Receipt rejected. The customer has been asked for a new one.', onSuccess: () => { setRejectNote(''); setDialog(null); refetch(); } });
  const noteMutation = useAdminMutation(() => ({ path: `/admin/orders/${id}/notes`, method: 'POST', body: note }), { ...opts, success: 'Note added', onSuccess: () => { setNote({ message: '', customerVisible: false }); refetch(); } });

  if (isPending) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  const c = order.currency;
  const receiptDialogs = (
    <>
      <Modal
        open={dialog === 'receipt'}
        onClose={() => setDialog(null)}
        title="Check this receipt"
        width={760}
        footer={<><Button variant="outline" onClick={() => setDialog('reject')}>Reject…</Button><Button variant="accent" icon="check" loading={approveReceipt.isPending} onClick={() => approveReceipt.mutate(undefined)}>Approve payment</Button></>}
      >
        <div className="receipt-check">
          <PrivateImage path={`/admin/orders/${id}/receipt`} alt="Payment receipt" />
          <ul className="receipt-list">
            <li><span className="receipt-dot ok"><Icon name="check" size={12} /></span><div><strong>Order total</strong><p className="small muted">{money(order.total, c)}. The receipt should show this amount.</p></div></li>
            <li><span className="receipt-dot ok"><Icon name="check" size={12} /></span><div><strong>Paid by</strong><p className="small muted">{order.paymentMethodLabel}{order.receipt_reference ? ` · Transaction ID ${order.receipt_reference}` : ''}</p></div></li>
            <li><span className="receipt-dot ask">?</span><div><strong>Did the money arrive?</strong><p className="small muted">Only you can check this. Open your {order.paymentMethodLabel} app or bank statement first.</p></div></li>
          </ul>
        </div>
      </Modal>
      <Modal
        open={dialog === 'reject'}
        onClose={() => setDialog(null)}
        title="Reject this receipt?"
        width={480}
        footer={<><Button variant="outline" onClick={() => setDialog(null)}>Back</Button><Button variant="danger" loading={rejectReceipt.isPending} disabled={rejectNote.trim().length < 3} onClick={() => rejectReceipt.mutate(undefined)}>Reject and tell the customer</Button></>}
      >
        <TextArea label="Tell the customer why" rows={3} maxLength={300} value={rejectNote} placeholder="The amount on the receipt does not match the order." onChange={(e) => setRejectNote(e.target.value)} data-autofocus />
        <p className="tiny muted">We email this to the customer and ask them to upload a new receipt.</p>
      </Modal>
    </>
  );
  const refundable = Math.round((order.total - order.refunded_total) * 100) / 100;
  const transitions: string[] = order.allowedTransitions.filter((s: string) => !['shipped', 'cancelled'].includes(s));
  const canShip = ['confirmed', 'processing', 'partially_refunded'].includes(order.status);
  const canCancel = order.allowedTransitions.includes('cancelled');

  return (
    <>
      <AdminPageHead
        title={`Order #${order.number}`}
        back={back('/admin/orders', 'Orders')}
        description={<>Placed {dateTime(order.placed_at)} · {order.paymentMethodLabel ?? order.payment_provider}</>}
        actions={
          <>
            {order.payment_status === 'pending' && <Button variant="outline" icon="card" onClick={() => setDialog('paid')}>Mark paid</Button>}
            {transitions.map((s) => <Button key={s} variant="outline" onClick={() => transition.mutate(s)} loading={transition.isPending && transition.variables === s}>Mark {s}</Button>)}
            {canShip && <Button icon="truck" onClick={() => setDialog('ship')}>Fulfil & ship</Button>}
            {['paid', 'partially_refunded'].includes(order.payment_status) && <Button variant="outline" icon="refresh" onClick={() => { setRefund({ amount: String(refundable), reason: '', restock: false }); setDialog('refund'); }}>Refund</Button>}
            {canCancel && <Button variant="ghost" icon="close" onClick={() => setDialog('cancel')}>Cancel</Button>}
          </>
        }
      />
      {receiptDialogs}
      <div className="cluster" style={{ marginBottom: 16 }}>
        <StatusBadge status={order.status} label="Order" />
        <StatusBadge status={order.payment_status} label="Payment" />
        <StatusBadge status={order.fulfillment_status} label="Fulfilment" />
      </div>
      {order.receipt_status === 'submitted' && order.payment_status !== 'paid' && (
        <div className="receipt-banner">
          <button type="button" className="receipt-thumb" onClick={() => setDialog('receipt')} aria-label="Open the receipt"><PrivateImage path={`/admin/orders/${id}/receipt`} alt="Payment receipt" className="receipt-thumb-img" /></button>
          <div>
            <strong>The customer uploaded a {order.paymentMethodLabel} receipt</strong>
            <p className="small">{money(order.total, c)}{order.receipt_reference ? ` · Transaction ID ${order.receipt_reference}` : ''}{order.receipt_uploaded_at ? ` · ${dateTime(order.receipt_uploaded_at)}` : ''}</p>
            <p className="tiny muted">Check your {order.paymentMethodLabel} app for this amount before approving.</p>
          </div>
          <div className="cluster">
            <Button variant="outline" onClick={() => setDialog('receipt')}>Check receipt</Button>
            <Button variant="accent" icon="check" loading={approveReceipt.isPending} onClick={() => approveReceipt.mutate(undefined)}>Approve payment</Button>
          </div>
        </div>
      )}
      {order.receipt_status === 'rejected' && order.payment_status !== 'paid' && <div style={{ marginBottom: 16 }}><Alert kind="warning">You rejected the last receipt: {order.receipt_note} The customer can upload a new one.</Alert></div>}
      {order.paymentMethodLabel && order.receipt_status === 'none' && order.payment_status === 'pending' && order.status !== 'cancelled' && <div style={{ marginBottom: 16 }}><Alert>Waiting for the customer to pay by {order.paymentMethodLabel} and upload a receipt.</Alert></div>}
      {order.status === 'cancelled' && order.payment_status === 'paid' && <div style={{ marginBottom: 16 }}><Alert kind="warning">This order was cancelled after payment. Issue a refund to return the customer’s money.</Alert></div>}
      <div className="admin-grid-2">
        <div className="stack">
          <div className="card">
            <h2 className="card-title">Items</h2>
            <div className="stack" style={{ '--stack-gap': '12px' } as React.CSSProperties}>
              {order.items.map((i: any) => (
                <div key={i.id} className="cluster" style={{ flexWrap: 'nowrap' }}>
                  <div style={{ width: 48, flex: 'none', borderRadius: 8, overflow: 'hidden' }}><ProductImage image={i.image_url ? { url: i.image_url, alt: i.title } : null} seed={i.title} title={i.title} sizes="48px" /></div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {i.product_id ? <Link to={`/admin/products/${i.product_id}`} style={{ fontWeight: 700 }}>{i.title}</Link> : <strong>{i.title}</strong>}
                    <div className="tiny muted">{i.variant_title !== 'Default' && `${i.variant_title} · `}<span className="mono">{i.sku}</span></div>
                  </div>
                  <span className="small tabular nowrap">{money(i.unit_price, c)} × {i.quantity}</span>
                  <strong className="small tabular nowrap">{money(i.total, c)}</strong>
                </div>
              ))}
            </div>
            <hr className="rule" style={{ margin: '16px 0' }} />
            <div className="summary">
              <div className="summary-row"><span>Subtotal</span><span>{money(order.subtotal, c)}</span></div>
              {order.discount_total > 0 && <div className="summary-row"><span>Discount {order.discount_code && <span className="badge">{order.discount_code.toUpperCase()}</span>}</span><span className="discount">−{money(order.discount_total, c)}</span></div>}
              <div className="summary-row"><span>Shipping · {order.shipping_method_name}</span><span>{money(order.shipping_total, c)}</span></div>
              <div className="summary-row"><span>Tax</span><span>{money(order.tax_total, c)}</span></div>
              <div className="summary-row total"><span>Total</span><span>{money(order.total, c)}</span></div>
              {order.refunded_total > 0 && <div className="summary-row"><span>Refunded</span><span>−{money(order.refunded_total, c)}</span></div>}
            </div>
          </div>
          <div className="card">
            <h2 className="card-title">Timeline</h2>
            <form className="stack" style={{ marginBottom: 20 }} onSubmit={(e: FormEvent) => { e.preventDefault(); if (note.message.trim()) noteMutation.mutate(undefined); }}>
              <TextArea label="Add a note" rows={2} value={note.message} onChange={(e) => setNote({ ...note, message: e.target.value })} />
              <div className="spread">
                <Checkbox label="Visible to customer" checked={note.customerVisible} onChange={(e) => setNote({ ...note, customerVisible: e.target.checked })} />
                <Button type="submit" size="sm" loading={noteMutation.isPending} disabled={!note.message.trim()}>Add note</Button>
              </div>
            </form>
            <ol className="timeline">
              {[...order.events].reverse().map((e: any) => (
                <li key={e.id}>
                  <div>
                    <div className="small">{e.message} {!e.is_customer_visible && <span className="badge">Internal</span>}</div>
                    <div className="tiny muted">{dateTime(e.created_at)}{e.actor_email ? ` · ${e.actor_email}` : ''}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
        <div className="stack">
          <div className="card stack" style={{ '--stack-gap': '6px' } as React.CSSProperties}>
            <h2 className="card-title">Customer</h2>
            {order.user_id ? <Link to={`/admin/customers/${order.user_id}`} style={{ fontWeight: 700 }}>{order.customer_name || order.email}</Link> : <strong>Guest checkout</strong>}
            <a href={`mailto:${order.email}`} className="small">{order.email}</a>
          </div>
          <div className="card">
            <h2 className="card-title">Shipping address</h2>
            <AddressBlock address={order.shipping_address} />
            <AddressActions order={order} />
          </div>
          {order.tracking_number && (
            <div className="card small stack" style={{ '--stack-gap': '4px' } as React.CSSProperties}>
              <h2 className="card-title">Shipment</h2>
              <span>{order.carrier} · <span className="mono">{order.tracking_number}</span></span>
              {order.tracking_url && <a href={order.tracking_url} target="_blank" rel="noopener noreferrer">Track package</a>}
              <span className="muted">Shipped {dateTime(order.shipped_at)}</span>
            </div>
          )}
          <div className="card">
            <h2 className="card-title">Payments</h2>
            {order.payments.map((p: any) => (
              <div key={p.id} className="summary-row small" style={{ marginBottom: 6 }}>
                <span>{humanize(p.provider)} {p.provider_reference && <span className="mono tiny muted">{String(p.provider_reference).slice(0, 18)}</span>}</span>
                <span className="cluster"><StatusBadge status={p.status} />{money(p.amount, c)}</span>
              </div>
            ))}
            {order.refunds.map((r: any) => (
              <div key={r.id} className="summary-row small">
                <span>Refund · {date(r.created_at)}{r.reason ? ` · ${r.reason}` : ''}</span>
                <span>−{money(r.amount, c)}</span>
              </div>
            ))}
          </div>
          {order.notes && <div className="card"><h2 className="card-title">Customer note</h2><p className="small">{order.notes}</p></div>}
        </div>
      </div>

      <Modal open={dialog === 'ship'} onClose={() => setDialog(null)} title="Ship order" footer={<Button onClick={() => shipMutation.mutate(undefined)} loading={shipMutation.isPending} disabled={ship.carrier.length < 2 || ship.trackingNumber.length < 3}>Mark shipped & notify</Button>}>
        <div className="stack">
          <TextField label="Carrier" placeholder="UPS, DHL, Royal Mail…" value={ship.carrier} onChange={(e) => setShip({ ...ship, carrier: e.target.value })} />
          <TextField label="Tracking number" value={ship.trackingNumber} onChange={(e) => setShip({ ...ship, trackingNumber: e.target.value })} />
          <TextField label="Tracking URL (optional)" type="url" placeholder="https://" value={ship.trackingUrl} onChange={(e) => setShip({ ...ship, trackingUrl: e.target.value })} />
        </div>
      </Modal>
      <Modal open={dialog === 'refund'} onClose={() => setDialog(null)} title="Issue refund" footer={<Button variant="danger" onClick={() => refundMutation.mutate(undefined)} loading={refundMutation.isPending} disabled={!(Number(refund.amount) > 0 && Number(refund.amount) <= refundable)}>Refund {money(Number(refund.amount) || 0, c)}</Button>}>
        <div className="stack">
          <p className="small muted">Up to {money(refundable, c)} can be refunded. {order.payment_provider === 'stripe' ? 'The refund is sent to the customer’s original payment method through Stripe.' : 'For offline payments, record the refund here after returning the money to the customer.'}</p>
          <TextField label="Amount" type="number" min={0.01} max={refundable} step={0.01} value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value })} />
          <TextField label="Reason" value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} />
          <Checkbox label="Return all items to stock" checked={refund.restock} onChange={(e) => setRefund({ ...refund, restock: e.target.checked })} />
        </div>
      </Modal>
      <ConfirmDialog open={dialog === 'cancel'} onClose={() => setDialog(null)} onConfirm={() => transition.mutate('cancelled')} title="Cancel this order?" message={<>Items will be returned to stock and the customer notified.{order.payment_status === 'paid' && ' The order is paid, so remember to issue a refund.'}<TextField label="Reason (shared with customer)" value={statusNote} onChange={(e) => setStatusNote(e.target.value)} className="span-all" /></>} confirmLabel="Cancel order" danger loading={transition.isPending} />
      <ConfirmDialog open={dialog === 'paid'} onClose={() => setDialog(null)} onConfirm={() => paidMutation.mutate(undefined)} title="Record payment?" message={`Confirm you have received ${money(order.total, c)} for this order. The customer will receive a payment confirmation.`} confirmLabel="Mark paid" loading={paidMutation.isPending} />
    </>
  );
}

export function Customers() {
  const list = useListParams();
  const groups = useOptions('/admin/customer-groups');
  const { data, isPending } = useAdminList<any>('/admin/customers', list.query);
  const [peek, setPeek] = useState<string | null>(null);
  return (
    <>
      <CustomerPanel id={peek} onClose={() => setPeek(null)} />
      <AdminPageHead title="Customers" description={data ? `${number(data.total)} accounts` : undefined} />
      <div className="admin-toolbar">
        <SearchInput value={list.get('q')} onChange={(q) => list.set({ q })} placeholder="Search name, email or phone" />
        <FilterSelect label="Status" value={list.get('status')} options={statusOptions(['active', 'suspended'])} onChange={(status) => list.set({ status })} />
        <FilterSelect label="Group" value={list.get('groupId')} options={groups} onChange={(groupId) => list.set({ groupId })} />
        <FilterSelect label="Role" value={list.get('role')} options={statusOptions(['customer', 'staff', 'admin'])} onChange={(role) => list.set({ role })} />
      </div>
      <DataTable
        pageInfo={data}
        list={list}
        rows={data?.items}
        loading={isPending}
        rowKey={(r) => r.id}
        sort={list.sort}
        onSort={list.toggleSort}
        onRowClick={(r) => setPeek(r.id)}
        columns={[
          { key: 'name', header: 'Customer', primary: true, sortKey: 'email', render: (r) => <span className="cust-cell"><Avatar name={r.full_name || r.email} size={34} /><span><strong>{r.full_name || '—'}</strong><br /><span className="small muted">{r.email}</span></span></span> },
          { key: 'tier', header: 'Type', render: (r) => { const t = customerTier(r.order_count, Number(r.total_spent)); return <span className={`tier tier-${t.key}`}>{t.label}</span>; } },
          { key: 'group_name', header: 'Group', render: (r) => r.group_name ?? '—' },
          { key: 'role', header: 'Role', render: (r) => (r.role === 'customer' ? 'Customer' : <span className="badge badge-ink">{r.role}</span>) },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'order_count', header: 'Orders', align: 'right', sortKey: 'orders' },
          { key: 'total_spent', header: 'Spent', align: 'right', sortKey: 'spent', render: (r) => money(r.total_spent) },
          { key: 'created_at', header: 'Joined', sortKey: 'created', render: (r) => <span className="small">{date(r.created_at)}</span> },
        ]}
      />
    </>
  );
}

function AddressActions({ order }: { order: any }) {
  const toast = useToast();
  const a = order.shipping_address ?? {};
  const phone: string | undefined = a.phone;
  const wa = whatsappLink(phone, `Salam ${String(a.fullName ?? '').split(' ')[0]}, this is about your order #${order.number}.`);
  const copy = async () => {
    const text = [a.fullName, a.line1, a.line2, [a.city, a.region, a.postalCode].filter(Boolean).join(' '), a.country, a.phone].filter(Boolean).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      toast('Address copied');
    } catch {
      toast('Could not copy the address', 'error');
    }
  };
  return (
    <div className="cluster addr-actions" style={{ '--cluster-gap': '6px' } as React.CSSProperties}>
      <button type="button" className="btn btn-outline btn-sm" onClick={copy}><Icon name="clipboard" size={14} />Copy</button>
      {wa && <a className="btn btn-outline btn-sm" href={wa} target="_blank" rel="noreferrer"><Icon name="message" size={14} />WhatsApp</a>}
      {phone && <a className="btn btn-outline btn-sm" href={`tel:${phone.replace(/[^\d+]/g, '')}`}><Icon name="phone" size={14} />Call</a>}
    </div>
  );
}

function CustomerPanel({ id, onClose }: { id: string | null; onClose: () => void }) {
  const navigate = useNavigate();
  const { data: c, isPending } = useQuery({ queryKey: ['admin', 'customer', id], queryFn: () => api<any>(`/admin/customers/${id}`), enabled: Boolean(id) });
  const tier = c ? customerTier(c.stats.order_count, Number(c.stats.total_spent)) : null;
  const phone = c?.phone || c?.addresses?.find((a: any) => a.phone)?.phone;
  const wa = whatsappLink(phone, c ? `Salam ${c.full_name?.split(' ')[0] ?? ''}`.trim() : undefined);
  return (
    <Drawer
      open={Boolean(id)}
      onClose={onClose}
      title="Customer"
      width={440}
      footer={<div className="cluster" style={{ justifyContent: 'flex-end' }}><Button variant="outline" onClick={onClose}>Close</Button><Button icon="user" onClick={() => navigate(`/admin/customers/${id}`)}>Full profile</Button></div>}
    >
      {isPending || !c ? <PageLoader /> : (
        <div className="stack cust-panel">
          <div className="cust-head">
            <Avatar name={c.full_name || c.email} size={56} />
            <div>
              <strong className="h4">{c.full_name || c.email}</strong>
              <div className="small muted">{c.email}{phone ? ` · ${phone}` : ''}</div>
              <div className="cluster" style={{ '--cluster-gap': '6px', marginTop: 6 } as React.CSSProperties}>
                {tier && <span className={`tier tier-${tier.key}`}>{tier.label}</span>}
                {c.group_name && <span className="badge">{c.group_name}</span>}
                {c.status !== 'active' && <StatusBadge status={c.status} />}
              </div>
            </div>
          </div>
          <div className="cust-stats">
            <div><span className="tiny muted">Orders</span><strong>{number(c.stats.order_count)}</strong></div>
            <div><span className="tiny muted">Spent</span><strong>{money(c.stats.total_spent)}</strong></div>
            <div><span className="tiny muted">Average</span><strong>{money(c.stats.average_order)}</strong></div>
          </div>
          <div className="cust-actions">
            {wa ? <a className="btn btn-outline btn-sm" href={wa} target="_blank" rel="noreferrer"><Icon name="message" size={15} />WhatsApp</a> : <span className="btn btn-outline btn-sm" aria-disabled="true" title="No phone number saved"><Icon name="message" size={15} />WhatsApp</span>}
            {phone && <a className="btn btn-outline btn-sm" href={`tel:${phone.replace(/[^\d+]/g, '')}`}><Icon name="phone" size={15} />Call</a>}
            <a className="btn btn-outline btn-sm" href={`mailto:${c.email}`}><Icon name="mail" size={15} />Email</a>
          </div>
          <div>
            <h3 className="eyebrow" style={{ marginBottom: 8 }}>Recent orders</h3>
            {c.orders.length ? (
              <div className="cust-orders">
                {c.orders.slice(0, 5).map((o: any) => (
                  <Link key={o.id} to={`/admin/orders/${o.id}`} className="cust-order">
                    <strong>#{o.number}</strong>
                    <span className="small muted">{date(o.placed_at)}</span>
                    <StatusBadge status={o.status} />
                    <strong className="small tabular">{money(o.total, o.currency)}</strong>
                  </Link>
                ))}
              </div>
            ) : <p className="small muted">No orders yet.</p>}
          </div>
          {c.addresses?.[0] && (
            <div>
              <h3 className="eyebrow" style={{ marginBottom: 8 }}>Address</h3>
              <AddressBlock address={c.addresses[0]} />
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}

export function CustomerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const groups = useOptions('/admin/customer-groups');
  const { data: c, isPending, error, refetch } = useQuery({ queryKey: ['admin', 'customer', id], queryFn: () => api<any>(`/admin/customers/${id}`) });
  const update = useAdminMutation<Record<string, unknown>>((body) => ({ path: `/admin/customers/${id}`, method: 'PATCH', body }), { success: 'Customer updated', invalidate: ['customer', '/admin/customers'], onSuccess: () => refetch() });
  if (isPending) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  return (
    <>
      <AdminPageHead title={c.full_name || c.email} back={back('/admin/customers', 'Customers')} description={<>{c.email} · joined {date(c.created_at)}</>} />
      <div className="kpis">
        {[['Orders', number(c.stats.order_count)], ['Lifetime spend', money(c.stats.total_spent)], ['Average order', money(c.stats.average_order)]].map(([k, v]) => (
          <div key={k} className="card kpi"><span className="eyebrow">{k}</span><span className="stat-value">{v}</span></div>
        ))}
      </div>
      <div className="admin-grid-2">
        <div className="stack">
          <DataTable
            rows={c.orders}
            rowKey={(r: any) => r.id}
            onRowClick={(r: any) => navigate(`/admin/orders/${r.id}`)}
            columns={[
              { key: 'number', header: 'Order', primary: true, render: (r: any) => <strong>#{r.number}</strong> },
              { key: 'placed_at', header: 'Date', render: (r: any) => date(r.placed_at) },
              { key: 'status', header: 'Status', render: (r: any) => <StatusBadge status={r.status} /> },
              { key: 'total', header: 'Total', align: 'right', render: (r: any) => money(r.total, r.currency) },
            ]}
            empty={<EmptyState icon="box" title="No orders yet" />}
          />
          {c.tickets.length > 0 && (
            <div className="card">
              <h2 className="card-title">Support requests</h2>
              {c.tickets.map((t: any) => (
                <Link key={t.id} to={`/admin/support/${t.id}`} className="summary-row small" style={{ textDecoration: 'none', marginBottom: 6 }}>
                  <span>{t.subject}</span><StatusBadge status={t.status} />
                </Link>
              ))}
            </div>
          )}
        </div>
        <div className="stack">
          <div className="card stack">
            <h2 className="card-title" style={{ margin: 0 }}>Account</h2>
            <SelectField label="Status" value={c.status} onChange={(e) => update.mutate({ status: e.target.value })} options={statusOptions(['active', 'suspended'])} hint="Suspended customers cannot sign in to place orders." />
            <SelectField label="Customer group" value={c.group_id ?? ''} placeholder="No group" onChange={(e) => update.mutate({ groupId: e.target.value || null })} options={groups} />
            {isAdmin && <SelectField label="Role" value={c.role} onChange={(e) => update.mutate({ role: e.target.value })} options={statusOptions(['customer', 'staff', 'admin'])} hint={<>Staff can manage orders and catalogue. Admins can also change settings. Manage everyone with access on the <Link to="/admin/team">Team</Link> page.</>} />}
            {c.phone && <p className="small">Phone: {c.phone}</p>}
            <p className="small muted">Marketing emails: {c.marketing_opt_in ? 'Subscribed' : 'Not subscribed'}</p>
          </div>
          <div className="card stack">
            <h2 className="card-title" style={{ margin: 0 }}>Addresses</h2>
            {c.addresses.length ? c.addresses.map((a: any) => <AddressBlock key={a.id} address={{ fullName: a.full_name, line1: a.line1, line2: a.line2, city: a.city, region: a.region, postalCode: a.postal_code, country: a.country, phone: a.phone }} />) : <p className="small muted">No saved addresses.</p>}
          </div>
        </div>
      </div>
    </>
  );
}

export function Support() {
  const { id } = useParams();
  const navigate = useNavigate();
  const list = useListParams({ status: 'open' });
  const { data, isPending } = useAdminList<any>('/admin/support', list.query);
  const ticket = useQuery({ queryKey: ['admin', 'ticket', id], queryFn: () => api<any>(`/admin/support/${id}`), enabled: Boolean(id) });
  const [reply, setReply] = useState('');
  const [close, setClose] = useState(false);
  const send = useAdminMutation(() => ({ path: `/admin/support/${id}/reply`, method: 'POST', body: { message: reply, close } }), { success: 'Reply sent', invalidate: ['/admin/support', 'ticket'], onSuccess: () => { setReply(''); setClose(false); } });
  const setStatus = useAdminMutation<string>((status) => ({ path: `/admin/support/${id}`, method: 'PATCH', body: { status } }), { success: 'Status updated', invalidate: ['/admin/support', 'ticket'] });
  return (
    <>
      <AdminPageHead title="Support" description="Customer messages from the contact form and account area." />
      <div className="tabs" role="tablist">
        {['open', 'pending', 'closed'].map((s) => <button key={s} role="tab" className="tab" aria-selected={list.get('status') === s} onClick={() => list.set({ status: s })}>{humanize(s)}</button>)}
      </div>
      <DataTable
        pageInfo={data}
        list={list}
        rows={data?.items}
        loading={isPending}
        rowKey={(r) => r.id}
        onRowClick={(r) => navigate(`/admin/support/${r.id}?status=${list.get('status')}`)}
        columns={[
          { key: 'subject', header: 'Subject', primary: true, render: (r) => <span><strong>{r.subject}</strong><br /><span className="small muted">{r.name} · {r.email}</span></span> },
          { key: 'order_number', header: 'Order', render: (r) => (r.order_number ? `#${r.order_number}` : '—') },
          { key: 'message_count', header: 'Messages', align: 'right' },
          { key: 'last_message_at', header: 'Last activity', render: (r) => <span className="small">{dateTime(r.last_message_at)}</span> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
        ]}
        empty={<EmptyState icon="message" title="Inbox zero">No tickets in this state.</EmptyState>}
      />
      <Modal open={Boolean(id)} onClose={() => navigate(`/admin/support?status=${list.get('status')}`)} title={ticket.data?.subject ?? 'Ticket'} width={720}>
        {ticket.isPending ? <PageLoader /> : ticket.data && (
          <div className="stack">
            <div className="spread small">
              <span>{ticket.data.name} · <a href={`mailto:${ticket.data.email}`}>{ticket.data.email}</a>{ticket.data.order_number && <> · Order #{ticket.data.order_number}</>}</span>
              <select className="select input-sm" style={{ width: 'auto' }} value={ticket.data.status} onChange={(e) => setStatus.mutate(e.target.value)} aria-label="Ticket status">
                {['open', 'pending', 'closed'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
              </select>
            </div>
            <div className="thread">
              {ticket.data.messages.map((m: any) => (
                <div key={m.id} className={`message${m.is_staff ? ' staff' : ''}`}>
                  <div className="tiny muted" style={{ marginBottom: 4 }}>{m.is_staff ? m.author_name || 'Staff' : ticket.data.name} · {dateTime(m.created_at)}</div>
                  <p className="small" style={{ whiteSpace: 'pre-line' }}>{m.body}</p>
                </div>
              ))}
            </div>
            <TextArea label="Reply" rows={4} value={reply} onChange={(e) => setReply(e.target.value)} hint="The customer receives your reply by email." />
            <div className="spread">
              <Checkbox label="Close ticket after replying" checked={close} onChange={(e) => setClose(e.target.checked)} />
              <Button onClick={() => send.mutate(undefined)} loading={send.isPending} disabled={!reply.trim()} iconRight="arrowRight">Send reply</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
