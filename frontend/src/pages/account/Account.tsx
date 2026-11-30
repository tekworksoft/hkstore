import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useParams } from 'react-router';
import { Seo } from '@/components/Seo';
import { AddressBlock, AddressFields, emptyAddress } from '@/components/store/AddressFields';
import { OrderDetails } from '@/components/store/OrderDetails';
import { ProductGrid } from '@/components/store/ProductCard';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Pagination, ProductImage } from '@/components/ui/Display';
import { Checkbox, TextField } from '@/components/ui/Field';
import { EmptyState, ErrorState, PageLoader, StatusBadge, useToast } from '@/components/ui/Feedback';
import { Icon, IconName } from '@/components/ui/Icon';
import { ConfirmDialog, Modal } from '@/components/ui/Overlay';
import { api } from '@/lib/api';
import { date, dateTime, money, toCamel } from '@/lib/format';
import { Address, OrderView, Page } from '@/lib/types';
import { useWishlist } from '@/hooks/useWishlist';
import { useAuth } from '@/providers/AuthProvider';

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/account', label: 'Overview', icon: 'user', end: true },
  { to: '/account/orders', label: 'Orders', icon: 'box' },
  { to: '/account/addresses', label: 'Addresses', icon: 'map' },
  { to: '/account/wishlist', label: 'Wishlist', icon: 'heart' },
  { to: '/account/notifications', label: 'Notifications', icon: 'bell' },
  { to: '/account/support', label: 'Support', icon: 'message' },
];

export function AccountLayout() {
  const { session, loading, signOut } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader />;
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  return (
    <div className="container-wide">
      <Seo title="Your account" noindex />
      <div className="account-layout">
        <nav className="account-nav" aria-label="Account">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'active' : '')}>
              <Icon name={n.icon} size={18} />
              {n.label}
            </NavLink>
          ))}
          <button className="link-btn cluster" style={{ padding: '10px 12px', textDecoration: 'none' }} onClick={signOut}>
            <Icon name="logout" size={18} />
            Sign out
          </button>
        </nav>
        <div style={{ minWidth: 0, paddingBottom: 'var(--space-7)' }}>
          <Outlet />
        </div>
      </div>
    </div>
  );
}

function useOrders(page: number, pageSize = 10) {
  return useQuery({
    queryKey: ['account', 'orders', page, pageSize],
    queryFn: () => api<Page<{ id: string; number: number; status: string; payment_status: string; total: number; currency: string; placed_at: string; item_count: number; images: string[] }>>('/account/orders', { query: { page, pageSize } }),
    placeholderData: keepPreviousData,
  });
}

function OrderList({ pageSize = 10, paginate = true }: { pageSize?: number; paginate?: boolean }) {
  const [page, setPage] = useState(1);
  const { data, isPending, error } = useOrders(page, pageSize);
  if (isPending) return <PageLoader />;
  if (error) return <ErrorState error={error} />;
  if (!data.items.length) return <EmptyState icon="box" title="No orders yet" action={<ButtonLink to="/shop">Start shopping</ButtonLink>}>When you place an order it will appear here with live status updates.</EmptyState>;
  return (
    <div className="stack" style={{ '--stack-gap': '10px' } as React.CSSProperties}>
      {data.items.map((o) => (
        <Link key={o.id} to={`/account/orders/${o.id}`} className="order-row">
          <div className="order-thumbs">
            {(o.images.length ? o.images : [null]).map((img, i) => (
              <div key={i}><ProductImage image={img ? { url: img, alt: '' } : null} seed={`${o.number}-${i}`} title={`#${o.number}`} sizes="44px" /></div>
            ))}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700 }}>Order #{o.number}</div>
            <div className="small muted">{date(o.placed_at)} · {o.item_count} {o.item_count === 1 ? 'item' : 'items'} · {money(o.total, o.currency)}</div>
          </div>
          <StatusBadge status={o.status} />
        </Link>
      ))}
      {paginate && <Pagination page={data.page} pageCount={data.pageCount} onPage={setPage} />}
    </div>
  );
}

export function AccountOverview() {
  const { profile, refreshProfile } = useAuth();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ fullName: '', phone: '', marketingOptIn: false });
  useEffect(() => {
    if (profile) setForm({ fullName: profile.full_name ?? '', phone: profile.phone ?? '', marketingOptIn: profile.marketing_opt_in });
  }, [profile]);
  const save = useMutation({
    mutationFn: () => api('/account/me', { method: 'PATCH', body: { fullName: form.fullName || undefined, phone: form.phone || undefined, marketingOptIn: form.marketingOptIn } }),
    onSuccess: () => {
      refreshProfile();
      setEditing(false);
      toast('Profile updated');
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  if (!profile) return <PageLoader />;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  return (
    <div className="stack" style={{ '--stack-gap': 'var(--space-6)' } as React.CSSProperties}>
      <header className="stack" style={{ '--stack-gap': '6px' } as React.CSSProperties}>
        <span className="eyebrow">Member since {date(profile.created_at, { month: 'long', year: 'numeric' })}</span>
        <h1 className="h1">Hello, {profile.full_name?.split(' ')[0] || 'there'}.</h1>
        {profile.group_name && <span className="badge badge-accent" style={{ alignSelf: 'flex-start' }}>{profile.group_name}{profile.group_discount ? ` · ${profile.group_discount}% member pricing` : ''}</span>}
      </header>
      <div className="card">
        <div className="spread" style={{ marginBottom: 16 }}>
          <h2 className="card-title" style={{ margin: 0 }}>Profile</h2>
          {!editing && <Button variant="outline" size="sm" icon="edit" onClick={() => setEditing(true)}>Edit</Button>}
        </div>
        {editing ? (
          <form className="form-grid" onSubmit={submit}>
            <TextField label="Full name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            <TextField label="Phone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <div className="span-all"><Checkbox label="Email me about new arrivals and offers" checked={form.marketingOptIn} onChange={(e) => setForm({ ...form, marketingOptIn: e.target.checked })} /></div>
            <div className="span-all cluster">
              <Button type="submit" loading={save.isPending}>Save</Button>
              <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
            </div>
          </form>
        ) : (
          <dl className="grid-auto" style={{ '--min': '200px', margin: 0 } as React.CSSProperties}>
            {[['Name', profile.full_name || '—'], ['Email', profile.email], ['Phone', profile.phone || '—'], ['Marketing emails', profile.marketing_opt_in ? 'Subscribed' : 'Not subscribed']].map(([k, v]) => (
              <div key={k}><dt className="tiny muted">{k}</dt><dd style={{ margin: 0, fontWeight: 600, overflowWrap: 'anywhere' }}>{v}</dd></div>
            ))}
          </dl>
        )}
      </div>
      <section className="stack">
        <div className="spread"><h2 className="h3">Recent orders</h2><Link to="/account/orders" className="small">View all</Link></div>
        <OrderList pageSize={3} paginate={false} />
      </section>
    </div>
  );
}

export function AccountOrders() {
  return (
    <div className="stack">
      <h1 className="h2">Orders</h1>
      <OrderList />
    </div>
  );
}

export function AccountOrderDetail() {
  const { id } = useParams();
  const { data, isPending, error } = useQuery({ queryKey: ['account', 'order', id], queryFn: () => api<OrderView>(`/account/orders/${id}`) });
  if (isPending) return <PageLoader />;
  if (error) return <ErrorState error={error} />;
  return (
    <div className="stack">
      <Link to="/account/orders" className="small cluster" style={{ textDecoration: 'none' }}><Icon name="chevronLeft" size={16} />All orders</Link>
      <h1 className="h2">Order #{data.number}</h1>
      <OrderDetails order={data} />
    </div>
  );
}

export function AccountAddresses() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState<(Address & { id?: string }) | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const { data, isPending } = useQuery({ queryKey: ['account', 'addresses'], queryFn: () => api<Record<string, unknown>[]>('/account/addresses') });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['account', 'addresses'] });
  const save = useMutation({
    mutationFn: (a: Address & { id?: string }) => {
      const { id, ...body } = a;
      const clean = Object.fromEntries(Object.entries(body).filter(([k, v]) => v !== '' && v !== null && !['userId', 'createdAt', 'updatedAt'].includes(k)));
      return api(id ? `/account/addresses/${id}` : '/account/addresses', { method: id ? 'PATCH' : 'POST', body: clean });
    },
    onSuccess: () => {
      invalidate();
      setEditing(null);
      toast('Address saved');
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/account/addresses/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      invalidate();
      setRemoving(null);
      toast('Address removed');
    },
  });
  if (isPending) return <PageLoader />;
  return (
    <div className="stack">
      <div className="spread">
        <h1 className="h2">Addresses</h1>
        <Button icon="plus" onClick={() => setEditing({ ...emptyAddress(), isDefault: !data?.length })}>Add address</Button>
      </div>
      {data?.length ? (
        <div className="grid-auto" style={{ '--min': '260px' } as React.CSSProperties}>
          {data.map((raw) => {
            const a = toCamel(raw) as unknown as Address & { id: string };
            return (
              <div key={a.id} className="card stack">
                <div className="spread">
                  <span className="eyebrow">{a.label || 'Address'}</span>
                  {a.isDefault && <span className="badge badge-ink">Default</span>}
                </div>
                <AddressBlock address={a} />
                <div className="cluster">
                  <Button size="sm" variant="outline" onClick={() => setEditing(a)}>Edit</Button>
                  {!a.isDefault && <Button size="sm" variant="ghost" onClick={() => save.mutate({ ...a, isDefault: true })}>Make default</Button>}
                  <Button size="sm" variant="ghost" onClick={() => setRemoving(a.id)}>Remove</Button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState icon="map" title="No saved addresses">Save an address to check out faster next time.</EmptyState>
      )}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit address' : 'New address'}
        width={640}
        footer={<><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button loading={save.isPending} onClick={() => editing && save.mutate(editing)}>Save address</Button></>}
      >
        {editing && (
          <div className="stack">
            <TextField label="Label (optional)" placeholder="Home, Work…" value={editing.label ?? ''} onChange={(e) => setEditing({ ...editing, label: e.target.value })} />
            <AddressFields value={editing} onChange={(next) => setEditing({ ...editing, ...next })} />
            <Checkbox label="Use as my default address" checked={Boolean(editing.isDefault)} onChange={(e) => setEditing({ ...editing, isDefault: e.target.checked })} />
          </div>
        )}
      </Modal>
      <ConfirmDialog open={Boolean(removing)} onClose={() => setRemoving(null)} onConfirm={() => removing && remove.mutate(removing)} title="Remove address?" message="This address will be removed from your account." confirmLabel="Remove" danger loading={remove.isPending} />
    </div>
  );
}

export function AccountWishlist() {
  const { items, loading } = useWishlist();
  return (
    <div className="stack">
      <h1 className="h2">Wishlist</h1>
      {loading ? <ProductGrid loading count={4} /> : items.length ? <ProductGrid products={items} /> : <EmptyState icon="heart" title="Nothing saved yet" action={<ButtonLink to="/shop">Browse the shop</ButtonLink>}>Tap the heart on any product to keep it here.</EmptyState>}
    </div>
  );
}

export function AccountNotifications() {
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery({ queryKey: ['account', 'notifications'], queryFn: () => api<Page<{ id: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string }> & { unread: number }>('/account/notifications', { query: { pageSize: 50 } }) });
  const markRead = useMutation({ mutationFn: () => api('/account/notifications/read', { method: 'POST', body: {} }), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['account', 'notifications'] }) });
  if (isPending) return <PageLoader />;
  return (
    <div className="stack">
      <div className="spread">
        <h1 className="h2">Notifications</h1>
        {Boolean(data?.unread) && <Button variant="outline" size="sm" onClick={() => markRead.mutate()}>Mark all read</Button>}
      </div>
      {data?.items.length ? (
        <div className="card" style={{ padding: 0 }}>
          {data.items.map((n) => (
            <Link key={n.id} to={n.link ?? '#'} className="spread" style={{ padding: '14px 18px', borderBottom: '1px solid var(--line)', textDecoration: 'none' }}>
              <span className="cluster">
                {!n.read_at && <span className="badge badge-accent" style={{ padding: '0 6px' }}>New</span>}
                <span style={{ fontWeight: n.read_at ? 400 : 700 }}>{n.title}</span>
              </span>
              <span className="tiny muted">{dateTime(n.created_at)}</span>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState icon="bell" title="You are all caught up">Order and support updates will appear here.</EmptyState>
      )}
    </div>
  );
}

export function AccountSupport() {
  const { data, isPending } = useQuery({ queryKey: ['account', 'tickets'], queryFn: () => api<Page<{ id: string; subject: string; status: string; created_at: string; message_count: number }>>('/support/tickets') });
  const [open, setOpen] = useState<string | null>(null);
  const detail = useQuery({ queryKey: ['account', 'ticket', open], queryFn: () => api<{ subject: string; messages: { id: string; body: string; is_staff: boolean; created_at: string }[] }>(`/support/tickets/${open}`), enabled: Boolean(open) });
  if (isPending) return <PageLoader />;
  return (
    <div className="stack">
      <div className="spread">
        <h1 className="h2">Support</h1>
        <ButtonLink to="/contact" icon="plus">New request</ButtonLink>
      </div>
      {data?.items.length ? (
        <div className="stack" style={{ '--stack-gap': '10px' } as React.CSSProperties}>
          {data.items.map((t) => (
            <button key={t.id} className="order-row" style={{ gridTemplateColumns: '1fr auto', textAlign: 'left', cursor: 'pointer', width: '100%' }} onClick={() => setOpen(t.id)}>
              <div>
                <div style={{ fontWeight: 700 }}>{t.subject}</div>
                <div className="small muted">{date(t.created_at)} · {t.message_count} messages</div>
              </div>
              <StatusBadge status={t.status} />
            </button>
          ))}
        </div>
      ) : (
        <EmptyState icon="message" title="No support requests">Need a hand? We usually reply within one business day.</EmptyState>
      )}
      <Modal open={Boolean(open)} onClose={() => setOpen(null)} title={detail.data?.subject ?? 'Conversation'} width={640}>
        {detail.isPending ? <PageLoader /> : (
          <div className="stack">
            {detail.data?.messages.map((m) => (
              <div key={m.id} className="card" style={{ background: m.is_staff ? 'var(--paper-2)' : undefined }}>
                <div className="tiny muted" style={{ marginBottom: 6 }}>{m.is_staff ? 'Customer care' : 'You'} · {dateTime(m.created_at)}</div>
                <p style={{ whiteSpace: 'pre-line' }}>{m.body}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
