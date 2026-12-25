import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useNavigate, useParams } from 'react-router';
import { Seo } from '@/components/Seo';
import { Button, ButtonLink } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { Logo } from '@/components/ui/Display';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { Alert, EmptyState, PageLoader, StatusBadge, useToast } from '@/components/ui/Feedback';
import { FormFields } from '@/components/ui/FormFields';
import { Icon, IconName } from '@/components/ui/Icon';
import { ConfirmDialog, Modal } from '@/components/ui/Overlay';
import { PrivateImage } from '@/components/ui/PrivateImage';
import { Dropdown } from '@/components/ui/Menu';
import { ArrangeButton } from '@/pages/admin/Arrange';
import { api } from '@/lib/api';
import { date, dateTime, money, number } from '@/lib/format';
import { activeStore } from '@/lib/tenant';
import { Page, PaymentMethod } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { ResourceConfig, ResourcePage } from '@/pages/admin/ResourcePage';
import { AdminPageHead, FilterSelect, SearchInput, statusOptions, useAdminList, useListParams } from '@/pages/admin/shared';
import { usePlatformBrand } from '@/providers/PlatformBrand';
import { WebsiteSettingsPage } from '@/pages/platform/WebsiteSettings';
import { LandingEditorPage } from '@/pages/platform/LandingEditor';
import { ServicesAdminPage } from '@/pages/platform/ServicesAdmin';
import { DomainsAdminPage } from '@/pages/platform/DomainsAdmin';
import { DeliveryStatusPanel, EmailLog, EmailStatus, TemplateStudio } from '@/pages/shared/EmailCenter';
import '@/styles/admin.css';
import '@/styles/platform.css';
import { AnimatedOutlet } from '@/components/Motion';

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/platform', label: 'Overview', icon: 'home', end: true },
  { to: '/platform/payments', label: 'Payments', icon: 'card' },
  { to: '/platform/stores', label: 'Stores', icon: 'bag' },
  { to: '/platform/users', label: 'Users', icon: 'users' },
  { to: '/platform/plans', label: 'Plans', icon: 'layers' },
  { to: '/platform/landing', label: 'Landing page', icon: 'layers' },
  { to: '/platform/website', label: 'Website and colours', icon: 'sparkle' },
  { to: '/platform/payment-methods', label: 'Payment accounts', icon: 'settings' },
  { to: '/platform/services', label: 'Service requests', icon: 'users' },
  { to: '/platform/domains', label: 'Domains', icon: 'globe' },
  { to: '/platform/emails', label: 'Emails', icon: 'mail' },
  { to: '/platform/audit', label: 'Audit log', icon: 'list' },
];

const STORE_STATUSES = ['pending_payment', 'pending_review', 'active', 'suspended', 'cancelled'];

function useView() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return (mutation: () => Promise<unknown>, message: string, keys: string[][] = [['platform'], ['admin'], ['owned-stores'], ['email-log']]) =>
    mutation().then(
      () => {
        keys.forEach((k) => queryClient.invalidateQueries({ queryKey: k }));
        toast(message);
        return true;
      },
      (e: Error) => {
        toast(e.message, 'error');
        return false;
      },
    );
}

function SuperLayout() {
  const { session, loading, isSuperAdmin, profile, signOut } = useAuth();
  const { resolved, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const brand = usePlatformBrand();
  const counts = useQuery({ queryKey: ['platform', 'overview'], queryFn: () => api<Overview>('/platform/admin/overview'), enabled: isSuperAdmin, refetchInterval: 60_000 });
  const serviceCounts = useQuery({ queryKey: ['platform', 'service-counts'], queryFn: () => api<{ new: number; open: number }>('/platform/admin/service-requests/counts'), enabled: isSuperAdmin, refetchInterval: 60_000 });
  if (loading) return <PageLoader />;
  if (!session) return <Navigate to="/login?next=/platform" replace />;
  if (!isSuperAdmin) {
    return (
      <div className="container section">
        <EmptyState icon="shield" title="Super admin only" action={<ButtonLink to="/stores">Go to my stores</ButtonLink>}>This area is for the platform team.</EmptyState>
      </div>
    );
  }
  return (
    <div className="admin admin-super">
      <Seo title="Super admin" noindex />
      {open && <div className="overlay" onClick={() => setOpen(false)} />}
      <aside className="admin-sidebar" data-open={open} aria-label="Super admin navigation">
        <Link to="/platform" className="admin-brand"><Logo platform name={brand.name} src={brand.logoUrl} /></Link>
        <nav className="admin-nav">
          <div className="admin-nav-label">Super admin</div>
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} onClick={() => setOpen(false)} className={({ isActive }) => (isActive ? 'active' : '')}>
              <Icon name={item.icon} size={18} />
              {item.label}
              {item.to === '/platform/payments' && Boolean(counts.data?.payments_to_review) && <span className="nav-count">{counts.data!.payments_to_review}</span>}
              {item.to === '/platform/services' && Boolean(serviceCounts.data?.new) && <span className="nav-count">{serviceCounts.data!.new}</span>}
            </NavLink>
          ))}
        </nav>
        <div style={{ marginTop: 'auto' }} className="admin-nav">
          <Link to="/stores"><Icon name="grid" size={18} />My stores</Link>
          <Link to="/"><Icon name="external" size={18} />{brand.name} website</Link>
          <button className="link-btn cluster" style={{ padding: '9px 12px', textDecoration: 'none', fontWeight: 600, fontSize: 'var(--step--1)' }} onClick={signOut}><Icon name="logout" size={18} />Sign out</button>
        </div>
      </aside>
      <div className="admin-main">
        <div className="admin-topbar">
          <div className="cluster">
            <button className="icon-btn admin-mobile-toggle" onClick={() => setOpen(true)} aria-label="Open navigation"><Icon name="menu" /></button>
            <span className="small muted hide-mobile">Signed in as <strong>{profile?.email}</strong> · super admin</span>
            <span className="admin-topbar-title">Super admin</span>
          </div>
          <button className="icon-btn" onClick={toggle} aria-label="Toggle theme"><Icon name={resolved === 'dark' ? 'sun' : 'moon'} /></button>
        </div>
        <main className="admin-content" id="main"><AnimatedOutlet /></main>
      </div>
    </div>
  );
}

interface Overview {
  stores: number;
  active_stores: number;
  pending_stores: number;
  suspended_stores: number;
  payments_to_review: number;
  revenue_this_month: number;
  revenue_total: number;
  users: number;
  orders: number;
  gmv: number;
  expiring_soon: number;
}

function AttentionPanel({ data }: { data: Overview }) {
  const email = useQuery({ queryKey: ['email-status'], queryFn: () => api<EmailStatus>('/platform/admin/email/status') });
  const methods = useQuery({ queryKey: ['platform', 'payment-methods'], queryFn: () => api<{ methods: PaymentMethod[] }>('/platform/admin/settings/payment_methods') });
  const items = [
    { show: Boolean(methods.data) && !(methods.data?.methods ?? []).some((m) => m.accountNumber || m.qrUrl || m.iban), tone: 'danger', icon: 'card' as IconName, title: 'Add the accounts owners pay into', body: 'Add your bank, Easypaisa or JazzCash number (or a QR code). Owners cannot pay for a plan until you do.', to: '/platform/payment-methods', action: 'Add accounts' },
    { show: Boolean(email.data?.problems.length), tone: 'warning', icon: 'mail' as IconName, title: 'Emails are not being delivered', body: email.data?.problems[0] ?? '', to: '/platform/emails', action: 'Fix email' },
    { show: data.payments_to_review > 0, tone: 'warning', icon: 'clipboard' as IconName, title: `${data.payments_to_review} payment receipt${data.payments_to_review === 1 ? '' : 's'} to check`, body: 'Match each receipt with your account statement, then approve to open the store.', to: '/platform/payments?status=submitted', action: 'Review now' },
    { show: data.expiring_soon > 0, tone: 'info', icon: 'bell' as IconName, title: `${data.expiring_soon} store${data.expiring_soon === 1 ? '' : 's'} expiring this week`, body: 'Owners get a reminder email automatically. You can extend a store from its page.', to: '/platform/stores?sort=period&direction=asc&status=active', action: 'View stores' },
  ].filter((i) => i.show);
  if (!items.length) {
    return <div className="attention attention-ok"><Icon name="check" size={18} /> All clear. Nothing needs your attention right now.</div>;
  }
  return (
    <div className="attention-list">
      {items.map((i, index) => (
        <div key={i.title} className="attention" data-tone={i.tone} style={{ '--i': index } as React.CSSProperties}>
          <span className="attention-icon"><Icon name={i.icon} size={18} /></span>
          <div className="attention-text"><strong>{i.title}</strong><span className="small muted">{i.body}</span></div>
          <Link to={i.to} className="btn btn-sm">{i.action}<Icon name="arrowRight" size={14} /></Link>
        </div>
      ))}
    </div>
  );
}

function OverviewPage() {
  const { data } = useQuery({ queryKey: ['platform', 'overview'], queryFn: () => api<Overview>('/platform/admin/overview') });
  const recent = useAdminList<any>('/platform/admin/stores', { sort: 'created' }, 6);
  if (!data) return <PageLoader />;
  const tiles: { label: string; value: string; to?: string; tone?: string }[] = [
    { label: 'Payments to verify', value: number(data.payments_to_review), to: '/platform/payments?status=submitted', tone: data.payments_to_review ? 'warning' : undefined },
    { label: 'Active stores', value: `${number(data.active_stores)} / ${number(data.stores)}`, to: '/platform/stores?status=active' },
    { label: 'Waiting for payment', value: number(data.pending_stores), to: '/platform/stores?status=pending_payment' },
    { label: 'Expiring in 7 days', value: number(data.expiring_soon), to: '/platform/stores?sort=period&direction=asc&status=active' },
    { label: 'Subscription revenue this month', value: money(data.revenue_this_month, 'PKR') },
    { label: 'Subscription revenue all time', value: money(data.revenue_total, 'PKR') },
    { label: 'Users', value: number(data.users), to: '/platform/users' },
    { label: 'Orders across all stores', value: number(data.orders) },
  ];
  return (
    <>
      <AdminPageHead title="Platform overview" description="Every store, owner and subscription payment on the platform." />
      <AttentionPanel data={data} />
      <div className="stat-grid">
        {tiles.map((t) => {
          const body = <><span className="stat-label">{t.label}</span><span className="stat-value">{t.value}</span></>;
          return t.to ? <Link key={t.label} to={t.to} className="stat" data-tone={t.tone} style={{ textDecoration: 'none' }}>{body}</Link> : <div key={t.label} className="stat">{body}</div>;
        })}
      </div>
      <div className="spread" style={{ margin: 'var(--space-6) 0 var(--space-3)' }}><h2 className="h4">Newest stores</h2><Link to="/platform/stores" className="small">View all</Link></div>
      <StoreTable rows={recent.data?.items} loading={recent.isPending} />
    </>
  );
}

function StoreTable({ rows, loading, pageInfo, list }: { rows?: any[]; loading?: boolean; pageInfo?: Page<any>; list?: ReturnType<typeof useListParams> }) {
  const navigate = useNavigate();
  return (
    <DataTable
      id="platform-stores"
      pageInfo={pageInfo}
      list={list}
      rows={rows}
      loading={loading}
      rowKey={(r) => r.id}
      onRowClick={(r) => navigate(`/platform/stores/${r.id}`)}
      columns={[
        { key: 'name', header: 'Store', primary: true, sortKey: 'name', render: (r) => <span><strong>{r.name}</strong><br /><span className="tiny muted">{r.custom_domain ?? r.slug}</span></span> },
        { key: 'owner_email', header: 'Owner', render: (r) => <span className="small">{r.owner_email ?? '—'}</span> },
        { key: 'plan_name', header: 'Plan', render: (r) => r.plan_name ?? '—' },
        { key: 'status', header: 'Status', render: (r) => <span className="cluster" style={{ '--cluster-gap': '6px' } as React.CSSProperties}><StatusBadge status={r.status} />{r.pending_payments > 0 && <span className="badge badge-warning">receipt</span>}</span> },
        { key: 'current_period_end', header: 'Paid until', sortKey: 'period', render: (r) => <span className="small nowrap">{r.current_period_end ? date(r.current_period_end) : '—'}</span> },
        { key: 'counts', header: 'Products / orders', align: 'right', render: (r) => <span className="small">{r.product_count} / {r.order_count}</span> },
        { key: 'menu', header: '', align: 'right', render: (r) => <StoreRowMenu store={r} /> },
      ]}
      empty={<EmptyState icon="bag" title="No stores found" />}
    />
  );
}

function StoreRowMenu({ store }: { store: any }) {
  const navigate = useNavigate();
  const toast = useToast();
  return (
    <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <Dropdown floating label={`Actions for ${store.name}`} trigger={<Icon name="menu" size={16} />} width={220}>
        {(close) => (
          <>
            <button type="button" className="dropdown-item" onClick={() => { close(); navigate(`/platform/stores/${store.id}`); }}><Icon name="settings" size={16} />Details and plan</button>
            <button type="button" className="dropdown-item" onClick={() => { close(); activeStore.set(store.slug); navigate('/admin'); }}><Icon name="grid" size={16} />Open dashboard</button>
            {store.storefrontUrl && <a className="dropdown-item" href={store.storefrontUrl} target="_blank" rel="noreferrer" onClick={close}><Icon name="external" size={16} />Visit store</a>}
            {store.pending_payments > 0 && <button type="button" className="dropdown-item" onClick={() => { close(); navigate('/platform/payments?status=submitted'); }}><Icon name="card" size={16} />Check payment</button>}
            {store.owner_email && <a className="dropdown-item" href={`mailto:${store.owner_email}`} onClick={close}><Icon name="mail" size={16} />Email owner</a>}
            {store.owner_email && <button type="button" className="dropdown-item" onClick={() => { close(); navigator.clipboard.writeText(store.owner_email).then(() => toast('Email copied'), () => toast('Could not copy', 'error')); }}><Icon name="clipboard" size={16} />Copy owner email</button>}
          </>
        )}
      </Dropdown>
    </span>
  );
}

function PaymentsPage() {
  const list = useListParams({ status: 'submitted' });
  const { data, isPending } = useAdminList<any>('/platform/admin/payments', list.query);
  const [open, setOpen] = useState<any>(null);
  return (
    <>
      <AdminPageHead title="Subscription payments" description="Check each receipt against your bank, Easypaisa or JazzCash account before approving. Approving opens the store and extends its plan." />
      <div className="admin-toolbar">
        <SearchInput value={list.get('q')} onChange={(q) => list.set({ q })} placeholder="Store, address or transaction ID" />
        <FilterSelect label="Status" value={list.get('status')} options={statusOptions(['submitted', 'approved', 'rejected'])} onChange={(status) => list.set({ status })} />
      </div>
      <DataTable
        pageInfo={data}
        list={list}
        rows={data?.items}
        loading={isPending}
        rowKey={(r) => r.id}
        onRowClick={(r) => setOpen(r)}
        columns={[
          { key: 'created_at', header: 'Submitted', sortKey: 'created', render: (r) => <span className="small nowrap">{dateTime(r.created_at)}</span> },
          { key: 'store_name', header: 'Store', primary: true, sortKey: 'store', render: (r) => <span><strong>{r.store_name}</strong><br /><span className="tiny muted">{r.submitted_by_email}</span></span> },
          { key: 'amount', header: 'Amount', align: 'right', sortKey: 'amount', render: (r) => <span><strong>{money(r.amount, r.currency)}</strong>{Number(r.amount) !== Number(r.plan_price) && <><br /><span className="tiny" style={{ color: 'var(--danger)' }}>plan {money(r.plan_price, r.currency)}</span></>}</span> },
          { key: 'method', header: 'Method', render: (r) => <span className="small">{r.method}<br /><span className="mono tiny muted">{r.reference ?? 'no reference'}</span></span> },
          { key: 'status', header: 'Status', sortKey: 'status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'open', header: '', align: 'right', render: () => <Icon name="chevronRight" size={18} /> },
        ]}
        empty={<EmptyState icon="card" title="Nothing to review" >New receipts appear here as soon as store owners upload them.</EmptyState>}
      />
      <PaymentReview payment={open} onClose={() => setOpen(null)} />
    </>
  );
}

function ReceiptImage({ id }: { id: string }) {
  return <PrivateImage path={`/platform/payments/${id}/receipt`} alt="Payment receipt" />;
}

function PaymentReview({ payment, onClose }: { payment: any; onClose: () => void }) {
  const [note, setNote] = useState('');
  const run = useView();
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  useEffect(() => setNote(''), [payment?.id]);
  if (!payment) return null;
  const act = (decision: 'approve' | 'reject') => {
    setBusy(decision);
    run(() => api(`/platform/admin/payments/${payment.id}/${decision}`, { method: 'POST', body: { note: note || undefined } }), decision === 'approve' ? 'Payment approved and store opened' : 'Payment rejected and owner notified').finally(() => {
      setBusy(null);
      onClose();
    });
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`${payment.store_name} · ${money(payment.amount, payment.currency)}`}
      width={820}
      footer={payment.status === 'submitted' && (
        <>
          <Button variant="outline" onClick={() => act('reject')} loading={busy === 'reject'} disabled={!note && busy === null ? false : undefined}>Reject</Button>
          <Button variant="accent" icon="check" onClick={() => act('approve')} loading={busy === 'approve'}>Approve and open store</Button>
        </>
      )}
    >
      <div className="review-grid">
        <div>{payment.has_receipt ? <ReceiptImage id={payment.id} /> : <Alert kind="warning">No receipt uploaded.</Alert>}</div>
        <div className="stack">
          <div className="summary-row"><span>Store</span><Link to={`/platform/stores/${payment.store_id}`} onClick={onClose}><strong>{payment.store_name}</strong></Link></div>
          <div className="summary-row"><span>Address</span><span className="mono small">{payment.store_slug}</span></div>
          <div className="summary-row"><span>Submitted by</span><span className="small">{payment.submitted_by_email}</span></div>
          <div className="summary-row"><span>Plan</span><span>{payment.plan_name} · {money(payment.plan_price, payment.currency)}</span></div>
          <div className="summary-row"><span>Amount paid</span><strong>{money(payment.amount, payment.currency)}</strong></div>
          {payment.plan_price != null && (Number(payment.amount) === Number(payment.plan_price)
            ? <div className="match-row ok"><Icon name="check" size={14} />Amount matches the plan price</div>
            : <div className="match-row warn"><Icon name="alert" size={14} />{Number(payment.amount) < Number(payment.plan_price) ? `${money(Number(payment.plan_price) - Number(payment.amount), payment.currency)} less than` : `${money(Number(payment.amount) - Number(payment.plan_price), payment.currency)} more than`} the plan price</div>)}
          <div className="summary-row"><span>Method</span><span>{payment.method}</span></div>
          <div className="summary-row"><span>Transaction ID</span><span className="mono small">{payment.reference ?? '—'}</span></div>
          <div className="summary-row"><span>Status</span><StatusBadge status={payment.status} /></div>
          {payment.period_end && <div className="summary-row"><span>Active until</span><span>{date(payment.period_end)}</span></div>}
          {payment.review_note && <Alert kind="info">{payment.review_note}</Alert>}
          {payment.status === 'submitted' && <Alert kind="info">The receipt can be edited or fake. Before approving, check that the money arrived in your own {payment.method} account.</Alert>}
          {payment.status === 'submitted' && (
            <TextArea label="Note to the owner" hint="Required when rejecting. Sent by email." rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. The amount does not match the plan price." />
          )}
        </div>
      </div>
    </Modal>
  );
}

const STORE_TABS: { key: string; label: string; query: Record<string, string> }[] = [
  { key: 'all', label: 'All', query: {} },
  { key: 'active', label: 'Active', query: { status: 'active' } },
  { key: 'receipt', label: 'Receipt to check', query: { attention: 'receipt' } },
  { key: 'pending_payment', label: 'Waiting for payment', query: { status: 'pending_payment' } },
  { key: 'expiring', label: 'Ends this week', query: { attention: 'expiring' } },
  { key: 'suspended', label: 'Suspended', query: { status: 'suspended' } },
];

function StoresPage() {
  const list = useListParams();
  const { data, isPending } = useAdminList<any>('/platform/admin/stores', list.query);
  const current = STORE_TABS.find((t) => Object.entries(t.query).every(([k, v]) => list.get(k) === v) && (t.key !== 'all' || (!list.get('status') && !list.get('attention')))) ?? STORE_TABS[0]!;
  return (
    <>
      <AdminPageHead title="Stores" description="Open any store's dashboard, change its plan, extend it or close it." />
      <div className="tabs" role="tablist" style={{ marginBottom: 12 }}>
        {STORE_TABS.map((t) => (
          <button key={t.key} role="tab" className="tab" aria-selected={current.key === t.key} onClick={() => list.set({ status: null, attention: null, ...t.query })}>{t.label}</button>
        ))}
      </div>
      <div className="admin-toolbar">
        <SearchInput value={list.get('q')} onChange={(q) => list.set({ q })} placeholder="Name, address, domain or owner email" />
        <FilterSelect label="Status" value={list.get('status')} options={statusOptions(STORE_STATUSES)} onChange={(status) => list.set({ status })} />
      </div>
      <StoreTable rows={data?.items} loading={isPending} pageInfo={data} list={list} />
    </>
  );
}

function StoreDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const run = useView();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data, isPending } = useQuery({ queryKey: ['platform', 'store', id], queryFn: () => api<any>(`/platform/admin/stores/${id}`) });
  const plans = useQuery({ queryKey: ['platform', 'plans-options'], queryFn: () => api<{ items: any[] }>('/platform/plans', { query: { pageSize: 100 } }) });
  const [reason, setReason] = useState('');
  const [extend, setExtend] = useState('30');
  const [deleting, setDeleting] = useState(false);
  if (isPending || !data) return <PageLoader />;
  const update = (body: Record<string, unknown>, message: string) => run(() => api(`/platform/admin/stores/${id}`, { method: 'PATCH', body }), message);
  const openDashboard = () => {
    activeStore.set(data.slug);
    navigate('/admin');
  };
  return (
    <>
      <AdminPageHead
        title={data.name}
        back={<Link to="/platform/stores" className="small cluster" style={{ textDecoration: 'none' }}><Icon name="chevronLeft" size={16} />Stores</Link>}
        description={<span className="cluster" style={{ '--cluster-gap': '8px' } as React.CSSProperties}><StatusBadge status={data.status} /><a href={data.storefrontUrl} target="_blank" rel="noreferrer">{data.storefrontUrl.replace(/^https?:\/\//, '')}</a></span>}
        actions={<><Button variant="outline" icon="grid" onClick={openDashboard}>Open dashboard</Button></>}
      />
      <div className="stat-grid">
        <div className="stat"><span className="stat-label">Products</span><span className="stat-value">{data.stats.products}</span></div>
        <div className="stat"><span className="stat-label">Orders</span><span className="stat-value">{data.stats.orders}</span></div>
        <div className="stat"><span className="stat-label">Paid sales</span><span className="stat-value">{money(data.stats.revenue, data.currency)}</span></div>
        <div className="stat"><span className="stat-label">Customers</span><span className="stat-value">{data.stats.customers}</span></div>
      </div>
      <div className="detail-grid" style={{ marginTop: 'var(--space-5)' }}>
        <div className="stack">
          <div className="card stack">
            <h2 className="card-title" style={{ margin: 0 }}>Subscription</h2>
            <div className="summary-row"><span>Owner</span><span>{data.owner_name ?? ''} <span className="small muted">{data.owner_email}</span></span></div>
            <div className="summary-row"><span>Plan</span><strong>{data.plan_name ?? '—'}</strong></div>
            <div className="summary-row"><span>Paid until</span><strong>{data.current_period_end ? date(data.current_period_end) : '—'}</strong></div>
            <div className="summary-row"><span>Created</span><span>{date(data.created_at)}</span></div>
            <SelectField label="Change plan" value={data.plan_id ?? ''} onChange={(e) => update({ planId: e.target.value || null }, 'Plan changed')} options={(plans.data?.items ?? []).map((p) => ({ value: p.id, label: `${p.name} · ${money(p.price, p.currency)}` }))} placeholder="No plan" />
            <div className="cluster" style={{ alignItems: 'end' }}>
              <TextField label="Extend by days" type="number" min={1} max={3660} value={extend} onChange={(e) => setExtend(e.target.value)} style={{ width: 120 }} />
              <Button variant="outline" onClick={() => update({ extendDays: Number(extend) }, `Extended by ${extend} days`)}>Extend and activate</Button>
            </div>
          </div>
          <div className="card stack">
            <h2 className="card-title" style={{ margin: 0 }}>Payments</h2>
            <DataTable
              rows={data.payments}
              rowKey={(p: any) => p.id}
              columns={[
                { key: 'created_at', header: 'Date', render: (p: any) => <span className="small">{date(p.created_at)}</span> },
                { key: 'amount', header: 'Amount', primary: true, render: (p: any) => money(p.amount, p.currency) },
                { key: 'method', header: 'Method' },
                { key: 'status', header: 'Status', render: (p: any) => <StatusBadge status={p.status} /> },
              ]}
              empty={<p className="small muted">No payments yet.</p>}
            />
          </div>
        </div>
        <div className="stack">
          <div className="card stack">
            <h2 className="card-title" style={{ margin: 0 }}>Status</h2>
            {data.status === 'suspended' ? (
              <>
                {data.suspended_reason && <Alert kind="danger">{data.suspended_reason}</Alert>}
                <Button onClick={() => update({ status: 'active', suspendedReason: null }, 'Store reopened')}>Reopen store</Button>
              </>
            ) : (
              <>
                <TextField label="Reason (sent to the owner)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Plan unpaid" />
                <Button variant="outline" onClick={() => update({ status: 'suspended', suspendedReason: reason || null }, 'Store suspended')}>Suspend store</Button>
              </>
            )}
            {data.status !== 'active' && data.status !== 'suspended' && <Button onClick={() => update({ status: 'active' }, 'Store activated')}>Activate without payment</Button>}
          </div>
          <div className="card stack">
            <h2 className="card-title" style={{ margin: 0 }}>Custom domain</h2>
            {data.custom_domain ? (
              <>
                <div className="summary-row"><span>{data.custom_domain}</span><StatusBadge status={data.domain_status} /></div>
                <p className="tiny muted">Once the owner's DNS points to your platform and the certificate is ready in Cloudflare, mark the domain active.</p>
                <div className="cluster">
                  {data.domain_status !== 'active' && <Button size="sm" onClick={() => update({ domainStatus: 'active' }, 'Domain marked active')}>Mark active</Button>}
                  {data.domain_status === 'active' && <Button size="sm" variant="outline" onClick={() => update({ domainStatus: 'pending' }, 'Domain set to pending')}>Mark pending</Button>}
                </div>
              </>
            ) : <p className="small muted">No custom domain.</p>}
          </div>
          <StoreNotes storeId={id!} />
          <div className="card stack">
            <h2 className="card-title" style={{ margin: 0 }}>Team</h2>
            {data.members.map((m: any) => <div key={m.user_id} className="summary-row"><span className="small">{m.email}</span><span className="badge">{m.role}</span></div>)}
          </div>
          <Button variant="danger" icon="trash" onClick={() => setDeleting(true)}>Delete store</Button>
        </div>
      </div>
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        danger
        title={`Delete ${data.name}?`}
        message="This permanently deletes the store with all its products, orders and customers. This cannot be undone."
        confirmLabel="Delete store"
        onConfirm={() =>
          api(`/platform/admin/stores/${id}`, { method: 'DELETE' }).then(
            () => {
              setDeleting(false);
              navigate('/platform/stores');
              queryClient.removeQueries({ queryKey: ['platform', 'store', id] });
              queryClient.invalidateQueries({ queryKey: ['admin'] });
              queryClient.invalidateQueries({ queryKey: ['platform'], predicate: (q) => q.queryKey[1] !== 'store' });
              toast('Store deleted');
            },
            (e: Error) => toast(e.message, 'error'),
          )
        }
      />
    </>
  );
}

function StoreNotes({ storeId }: { storeId: string }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const key = ['platform', 'store-notes', storeId];
  const { data } = useQuery({ queryKey: key, queryFn: () => api<{ id: string; body: string; created_at: string; author_email: string | null; author_name: string | null }[]>(`/platform/admin/stores/${storeId}/notes`) });
  const [body, setBody] = useState('');
  const add = useMutation({
    mutationFn: () => api<any[]>(`/platform/admin/stores/${storeId}/notes`, { method: 'POST', body: { body } }),
    onSuccess: (rows) => { queryClient.setQueryData(key, rows); setBody(''); },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const remove = useMutation({
    mutationFn: (noteId: string) => api(`/platform/admin/stores/${storeId}/notes/${noteId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
    onError: (e: Error) => toast(e.message, 'error'),
  });
  return (
    <div className="card stack notes-card">
      <div className="spread"><h2 className="card-title" style={{ margin: 0 }}>Private notes</h2><span className="badge"><Icon name="lock" size={12} />Super admins only</span></div>
      <form className="stack" style={{ '--stack-gap': '8px' } as React.CSSProperties} onSubmit={(e) => { e.preventDefault(); if (body.trim()) add.mutate(); }}>
        <TextArea label="Add a note" rows={2} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="e.g. Called the owner, paying on Friday." />
        <div><Button size="sm" type="submit" loading={add.isPending} disabled={!body.trim()}>Save note</Button></div>
      </form>
      {data?.length ? (
        <ul className="notes-list">
          {data.map((n) => (
            <li key={n.id}>
              <p>{n.body}</p>
              <div className="spread">
                <span className="tiny muted">{n.author_name || n.author_email || 'Deleted user'} · {dateTime(n.created_at)}</span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove.mutate(n.id)} aria-label="Delete note"><Icon name="trash" size={14} /></button>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="small muted">No notes yet. Notes are never shown to the store owner.</p>}
    </div>
  );
}

function AuditPage() {
  const list = useListParams();
  const { data, isPending } = useAdminList<any>('/platform/admin/audit', list.query);
  return (
    <>
      <AdminPageHead title="Audit log" description="Important changes across every store: who did what, and when." />
      <div className="admin-toolbar">
        <SearchInput value={list.get('q')} onChange={(q) => list.set({ q })} placeholder="Action, item, person or store" />
      </div>
      <DataTable
        id="platform-audit"
        pageInfo={data}
        list={list}
        rows={data?.items}
        loading={isPending}
        rowKey={(r) => String(r.id)}
        columns={[
          { key: 'created_at', header: 'When', primary: true, render: (r) => <span className="small nowrap">{dateTime(r.created_at)}</span> },
          { key: 'actor', header: 'Who', render: (r) => <span className="small"><strong>{r.actor_name || r.actor_email || 'System'}</strong>{r.actor_name && r.actor_email ? <><br /><span className="muted">{r.actor_email}</span></> : null}</span> },
          { key: 'action', header: 'What', render: (r) => <span className="small"><span className="badge">{r.action.replace(/_/g, ' ')}</span> {r.entity}</span> },
          { key: 'store', header: 'Store', render: (r) => (r.store_id ? <Link className="small" to={`/platform/stores/${r.store_id}`}>{r.store_name ?? r.store_slug ?? 'Deleted store'}</Link> : <span className="small muted">Platform</span>) },
          { key: 'ip', header: 'IP', render: (r) => <span className="tiny mono muted">{r.ip ?? '—'}</span> },
        ]}
        empty={<EmptyState icon="list" title="Nothing recorded yet" />}
      />
    </>
  );
}

function UsersPage() {
  const list = useListParams();
  const { data, isPending } = useAdminList<any>('/platform/admin/users', list.query);
  const run = useView();
  return (
    <>
      <AdminPageHead title="Users" description="Everyone with an account on the platform. Give a trusted teammate super admin access to help verify payments." />
      <div className="admin-toolbar"><SearchInput value={list.get('q')} onChange={(q) => list.set({ q })} placeholder="Email or name" /></div>
      <DataTable
        pageInfo={data}
        list={list}
        rows={data?.items}
        loading={isPending}
        rowKey={(r) => r.id}
        columns={[
          { key: 'email', header: 'User', primary: true, sortKey: 'email', render: (r) => <span><strong>{r.email}</strong><br /><span className="tiny muted">{r.full_name ?? ''}</span></span> },
          { key: 'stores_owned', header: 'Stores owned', align: 'right', sortKey: 'stores' },
          { key: 'max_stores', header: 'Store limit', render: (r) => <StoreLimitInput user={r} /> },
          { key: 'trial_used_at', header: 'Trial', hideOnMobile: true, render: (r) => <span className="small">{r.trial_used_at ? `Used ${date(r.trial_used_at)}` : 'Available'}</span> },
          { key: 'created_at', header: 'Joined', sortKey: 'created', render: (r) => <span className="small">{date(r.created_at)}</span> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'platform_role', header: 'Access', render: (r) => <span className="cluster" style={{ '--cluster-gap': '6px' } as React.CSSProperties}><StatusBadge status={r.platform_role} />{r.two_step && <span className="badge badge-success" title="Two-step sign-in is on"><Icon name="shield" size={12} />2-step</span>}</span> },
          {
            key: 'actions', header: '', align: 'right', render: (r) => (
              <span className="cluster" style={{ '--cluster-gap': '4px', justifyContent: 'end' } as React.CSSProperties}>
                <Button size="sm" variant="ghost" onClick={() => run(() => api(`/platform/admin/users/${r.id}`, { method: 'PATCH', body: { platformRole: r.platform_role === 'super_admin' ? 'user' : 'super_admin' } }), 'Access updated')}>{r.platform_role === 'super_admin' ? 'Remove super admin' : 'Make super admin'}</Button>
                <Button size="sm" variant="ghost" onClick={() => run(() => api(`/platform/admin/users/${r.id}`, { method: 'PATCH', body: { status: r.status === 'active' ? 'suspended' : 'active' } }), 'User updated')}>{r.status === 'active' ? 'Suspend' : 'Reactivate'}</Button>
                {r.two_step && <Button size="sm" variant="ghost" onClick={() => window.confirm(`Turn off two-step sign-in for ${r.email}? Only do this after you have confirmed it is really them.`) && run(() => api(`/platform/admin/users/${r.id}/two-step/reset`, { method: 'POST' }), 'Two-step sign-in turned off')}>Turn off 2-step</Button>}
              </span>
            ),
          },
        ]}
      />
    </>
  );
}

function PlanLimits() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data } = useQuery({ queryKey: ['platform', 'limits'], queryFn: () => api<{ maxStoresPerOwner?: number }>('/platform/admin/settings/limits') });
  const [value, setValue] = useState('');
  useEffect(() => setValue(String(data?.maxStoresPerOwner ?? 3)), [data]);
  const save = useMutation({
    mutationFn: () => api('/platform/admin/settings/limits', { method: 'PUT', body: { value: { ...(data ?? {}), maxStoresPerOwner: Math.max(0, Math.min(100, Number(value) || 0)) } } }),
    onSuccess: () => {
      toast('Limit saved');
      queryClient.invalidateQueries({ queryKey: ['platform', 'limits'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  return (
    <div className="plan-guide">
      <div className="card plan-limit">
        <strong>Stores per owner</strong>
        <p className="small muted">How many stores one account can open. Change it for a single person on the Users page.</p>
        <div className="cluster" style={{ alignItems: 'end' }}>
          <TextField label="Default limit" type="number" min={0} max={100} value={value} onChange={(e) => setValue(e.target.value)} tip={false} />
          <Button onClick={() => save.mutate()} loading={save.isPending}>Save</Button>
        </div>
      </div>
      <div className="card plan-limit">
        <strong>How limits work</strong>
        <ul className="small muted">
          <li><b>Products:</b> owners cannot add more than the plan allows.</li>
          <li><b>Team:</b> people besides the owner, added under Team.</li>
          <li><b>Own domain:</b> only plans with it can connect yourname.pk.</li>
          <li><b>Free trial:</b> once per owner, no renewal.</li>
        </ul>
      </div>
    </div>
  );
}

function StoreLimitInput({ user }: { user: { id: string; max_stores: number | null } }) {
  const run = useView();
  const [value, setValue] = useState(user.max_stores === null ? '' : String(user.max_stores));
  const save = () => {
    const next = value.trim() === '' ? null : Math.max(0, Math.min(100, Number(value) || 0));
    if (next === user.max_stores) return;
    run(() => api(`/platform/admin/users/${user.id}`, { method: 'PATCH', body: { maxStores: next } }), next === null ? 'Using the default store limit' : `Store limit set to ${next}`);
  };
  return <input className="input input-sm store-limit" type="number" min={0} max={100} placeholder="Default" aria-label="Store limit" value={value} onChange={(e) => setValue(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />;
}

const describePlan = (r: Record<string, any>) => ({ label: String(r.name), sub: `${money(r.price, r.currency)} · ${r.duration_days} days${r.is_active === false ? ' · hidden' : ''}` });

const planConfig: ResourceConfig = {
  intro: <PlanLimits />,
  title: 'Plans',
  singular: 'Plan',
  endpoint: 'plans',
  base: 'platform',
  actions: <ArrangeButton endpoint="/platform/plans" title="Arrange plans" describe={describePlan} hint="Plans appear on the pricing page in this order." />,
  description: 'What store owners can buy. Price changes apply to the next payment.',
  columns: [
    { key: 'name', header: 'Plan', primary: true, sortKey: 'name', render: (r) => <strong>{r.name}</strong> },
    { key: 'price', header: 'Price', align: 'right', sortKey: 'price', render: (r) => money(r.price, r.currency) },
    { key: 'duration_days', header: 'Days', align: 'right' },
    { key: 'max_products', header: 'Products', align: 'right', render: (r) => r.max_products?.toLocaleString() ?? 'Unlimited' },
    { key: 'max_staff', header: 'Team', align: 'right', render: (r) => (r.max_staff === null ? 'Unlimited' : r.max_staff) },
    { key: 'custom_domain', header: 'Domain', render: (r) => (r.custom_domain ? 'Yes' : 'No') },
    { key: 'is_trial', header: 'Type', render: (r) => (r.is_trial ? <span className="badge badge-info">Free trial</span> : 'Paid') },
    { key: 'store_count', header: 'Stores', align: 'right' },
    { key: 'is_active', header: 'Status', render: (r) => <StatusBadge status={r.is_active ? 'active' : 'draft'} /> },
  ],
  fields: [
    { name: 'name', label: 'Name', required: true },
    { name: 'price', label: 'Price', type: 'money', required: true },
    { name: 'currency', label: 'Currency', placeholder: 'PKR' },
    { name: 'durationDays', label: 'Length in days', type: 'number', min: 1 },
    { name: 'maxProducts', label: 'Product limit', type: 'number', nullable: true, hint: 'Leave empty for unlimited.' },
    { name: 'maxStaff', label: 'Team member limit', type: 'number', nullable: true, min: 0, hint: 'People besides the owner. 0 means no team, empty means unlimited.' },
    { name: 'customDomain', label: 'Includes custom domain', type: 'checkbox' },
    { name: 'isTrial', label: 'Free trial plan', type: 'checkbox', hint: 'Opens the store without payment. Each owner can use a trial once and cannot renew it.' },
    { name: 'isActive', label: 'Available to buy', type: 'checkbox' },
    { name: 'sortOrder', label: 'Sort order', type: 'number' },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'features', label: 'Feature list', type: 'tags', span: true, hint: 'Comma separated, shown on the pricing page.' },
  ],
  defaults: { currency: 'PKR', durationDays: 30, customDomain: true, isActive: true, sortOrder: 1, features: [] },
};

const METHOD_TYPES = [{ value: 'bank', label: 'Bank account' }, { value: 'easypaisa', label: 'Easypaisa' }, { value: 'jazzcash', label: 'JazzCash' }, { value: 'other', label: 'Other' }];

function PaymentMethodsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data, isPending } = useQuery({ queryKey: ['platform', 'payment-methods'], queryFn: () => api<{ instructions?: string; methods: PaymentMethod[] }>('/platform/admin/settings/payment_methods') });
  const [value, setValue] = useState<{ instructions?: string; methods: PaymentMethod[] } | null>(null);
  useEffect(() => {
    if (data) setValue({ instructions: data.instructions ?? '', methods: data.methods ?? [] });
  }, [data]);
  const save = useMutation({
    mutationFn: () => api('/platform/admin/settings/payment_methods', { method: 'PUT', body: { value } }),
    onSuccess: () => {
      toast('Payment accounts saved');
      queryClient.invalidateQueries({ queryKey: ['platform', 'payment-methods'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  if (isPending || !value) return <PageLoader />;
  const update = (i: number, patch: Partial<PaymentMethod>) => setValue({ ...value, methods: value.methods.map((m, idx) => (idx === i ? { ...m, ...patch } : m)) });
  const placeholder = value.methods.some((m) => /X{2,}|0{6,}/.test(`${m.accountNumber ?? ''}${m.iban ?? ''}`));
  return (
    <>
      <AdminPageHead title="Payment accounts" description="The bank, Easypaisa and JazzCash accounts store owners pay into. Upload a QR code so they can scan and pay." actions={<Button onClick={() => save.mutate()} loading={save.isPending}>Save</Button>} />
      {placeholder && <Alert kind="warning">Some accounts still show placeholder numbers. Replace them with your real account details before you share the platform.</Alert>}
      <div className="card" style={{ marginTop: 'var(--space-4)' }}>
        <TextArea label="Instructions shown on the billing page" rows={3} value={value.instructions ?? ''} onChange={(e) => setValue({ ...value, instructions: e.target.value })} />
      </div>
      <div className="stack" style={{ marginTop: 'var(--space-5)' }}>
        {value.methods.map((m, i) => (
          <div className="card stack" key={i}>
            <div className="spread">
              <h2 className="card-title" style={{ margin: 0 }}>{m.title || 'New account'}</h2>
              <Button size="sm" variant="ghost" icon="trash" onClick={() => setValue({ ...value, methods: value.methods.filter((_, idx) => idx !== i) })}>Remove</Button>
            </div>
            <FormFields
              values={m as unknown as Record<string, unknown>}
              onChange={(name, v) => update(i, { [name]: v } as Partial<PaymentMethod>)}
              fields={[
                { name: 'title', label: 'Name shown to owners', required: true },
                { name: 'type', label: 'Type', type: 'select', options: METHOD_TYPES, required: true },
                { name: 'accountName', label: 'Account title' },
                { name: 'accountNumber', label: m.type === 'bank' ? 'Account number' : 'Mobile account number' },
                ...(m.type === 'bank' ? [{ name: 'bank', label: 'Bank name' }, { name: 'iban', label: 'IBAN' }] : []),
                { name: 'qrUrl', label: 'QR code', type: 'image' as const, uploadPath: '/platform/admin/media' },
                { name: 'note', label: 'Extra note', type: 'textarea' as const },
              ]}
            />
          </div>
        ))}
        <Button variant="outline" icon="plus" style={{ alignSelf: 'flex-start' }} onClick={() => setValue({ ...value, methods: [...value.methods, { id: `m${Date.now().toString(36)}`, type: 'bank', title: '' }] })}>Add account</Button>
      </div>
    </>
  );
}

function EmailsPage() {
  const [tab, setTab] = useState<'delivery' | 'log' | 'templates'>('delivery');
  return (
    <>
      <AdminPageHead title="Emails" description="Every order, payment, shipment and store event sends an email automatically. Check delivery here and design the emails all stores use." />
      <div className="tabs" role="tablist">
        <button role="tab" className="tab" aria-selected={tab === 'delivery'} onClick={() => setTab('delivery')}>Delivery status</button>
        <button role="tab" className="tab" aria-selected={tab === 'log'} onClick={() => setTab('log')}>Sent emails</button>
        <button role="tab" className="tab" aria-selected={tab === 'templates'} onClick={() => setTab('templates')}>Design templates</button>
      </div>
      <div className="tab-panel" key={tab}>
        {tab === 'delivery' && <DeliveryStatusPanel />}
        {tab === 'log' && <EmailLog endpoint="/platform/admin/email/outbox" retryBase="/platform/admin/email/outbox" showStore />}
        {tab === 'templates' && <TemplateStudio base="/platform/email-templates" editable />}
      </div>
    </>
  );
}

export function SuperAdminApp() {
  return (
    <Routes>
      <Route element={<SuperLayout />}>
        <Route index element={<OverviewPage />} />
        <Route path="payments" element={<PaymentsPage />} />
        <Route path="stores" element={<StoresPage />} />
        <Route path="stores/:id" element={<StoreDetailPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="plans" element={<ResourcePage config={planConfig} />} />
        <Route path="landing" element={<LandingEditorPage />} />
        <Route path="website" element={<WebsiteSettingsPage />} />
        <Route path="payment-methods" element={<PaymentMethodsPage />} />
        <Route path="emails" element={<EmailsPage />} />
        <Route path="audit" element={<AuditPage />} />
        <Route path="services" element={<ServicesAdminPage />} />
        <Route path="domains" element={<DomainsAdminPage />} />
        <Route path="*" element={<Navigate to="/platform" replace />} />
      </Route>
    </Routes>
  );
}
