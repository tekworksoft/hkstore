import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, useLocation, useNavigate } from 'react-router';
import { Seo } from '@/components/Seo';
import { Logo } from '@/components/ui/Display';
import { EmptyState, PageLoader } from '@/components/ui/Feedback';
import { Icon, IconName } from '@/components/ui/Icon';
import { ButtonLink } from '@/components/ui/Button';
import { api } from '@/lib/api';
import { activeStore, storefrontUrl, useActiveStore } from '@/lib/tenant';
import { areaForPath, canOpen } from '@/lib/areas';
import { useStaffAccess } from './shared';
import { useStore } from '@/providers/StoreProvider';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import '@/styles/admin.css';
import { AnimatedOutlet } from '@/components/Motion';
import { Avatar, Dropdown, MenuHeader, MenuSeparator } from '@/components/ui/Menu';
import { useAvatarUrl } from './AccountSettings';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
  adminOnly?: boolean;
}

const NAV: { label: string; items: NavItem[] }[] = [
  { label: 'Overview', items: [{ to: '/admin', label: 'Dashboard', icon: 'home', end: true }, { to: '/admin/setup', label: 'Guided setup', icon: 'sparkle' }, { to: '/admin/services', label: 'Done-for-you help', icon: 'users' }, { to: '/admin/reports', label: 'Reports', icon: 'chart' }] },
  {
    label: 'Sales',
    items: [
      { to: '/admin/orders', label: 'Orders', icon: 'box' },
      { to: '/admin/customers', label: 'Customers', icon: 'users' },
      { to: '/admin/customer-groups', label: 'Customer groups', icon: 'layers' },
      { to: '/admin/support', label: 'Messages', icon: 'message' },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      { to: '/admin/products', label: 'Products', icon: 'tag' },
      { to: '/admin/inventory', label: 'Inventory', icon: 'clipboard' },
      { to: '/admin/scan', label: 'Scan', icon: 'grid' },
      { to: '/admin/categories', label: 'Categories', icon: 'list' },
      { to: '/admin/collections', label: 'Collections', icon: 'grid' },
      { to: '/admin/reviews', label: 'Reviews', icon: 'star' },
    ],
  },
  {
    label: 'Marketing',
    items: [
      { to: '/admin/discounts', label: 'Discounts', icon: 'percent' },
      { to: '/admin/banners', label: 'Banners', icon: 'image' },
    ],
  },
  {
    label: 'Store',
    items: [
      { to: '/admin/billing', label: 'Plan and billing', icon: 'card', adminOnly: true },
      { to: '/admin/team', label: 'Team', icon: 'users' },
      { to: '/admin/domain', label: 'Domain', icon: 'globe', adminOnly: true },
      { to: '/admin/design', label: 'Store design', icon: 'sparkle' },
      { to: '/admin/payments', label: 'Payment methods', icon: 'card' },
      { to: '/admin/shipping', label: 'Shipping', icon: 'truck' },
      { to: '/admin/taxes', label: 'Taxes', icon: 'percent', adminOnly: true },
      { to: '/admin/settings', label: 'Settings', icon: 'settings' },
      { to: '/admin/emails', label: 'Emails', icon: 'mail' },
      { to: '/admin/developers', label: 'Developers', icon: 'grid', adminOnly: true },
      { to: '/admin/audit', label: 'Audit log', icon: 'shield', adminOnly: true },
    ],
  },
];

export function AdminLayout() {
  const { session, loading, isStaff, isAdmin, isSuperAdmin, profile, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const avatar = useAvatarUrl();
  const location = useLocation();
  const navigate = useNavigate();
  const slug = useActiveStore();
  const { permissions } = useStaffAccess();
  const blocked = !canOpen(permissions, areaForPath(location.pathname));
  const { store, settings } = useStore();
  const [open, setOpen] = useState(false);
  const notifications = useQuery({
    queryKey: ['admin', 'notifications', slug],
    queryFn: () => api<{ unread: number }>('/admin/notifications', { query: { pageSize: 1 } }),
    enabled: isStaff,
    refetchInterval: 60_000,
  });

  useEffect(() => setOpen(false), [location.pathname]);

  if (!slug) return <Navigate to="/stores" replace />;
  if (loading) return <PageLoader />;
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(`/dashboard/${slug}${location.pathname.replace(/^\/admin/, '')}`)}`} replace />;
  if (!isStaff) {
    return (
      <div className="container section">
        <EmptyState icon="shield" title="You do not have access to this store" action={<ButtonLink to="/stores">Go to my stores</ButtonLink>}>
          Ask the store owner to add you as staff, or open one of your own stores.
        </EmptyState>
      </div>
    );
  }
  const stores = profile?.stores ?? [];
  const switchStore = (next: string) => {
    if (next === '__new') return navigate('/start');
    activeStore.set(next);
    navigate('/admin');
  };

  return (
    <div className="admin">
      <Seo title="Dashboard" noindex />
      {open && <div className="overlay" onClick={() => setOpen(false)} />}
      <aside className="admin-sidebar" data-open={open} aria-label="Admin navigation">
        <Link to="/admin" className="admin-brand">
          <Logo name={settings.store.name || store?.name} src={settings.store.logoUrl} />
        </Link>
        {(stores.length > 1 || isSuperAdmin) && (
          <select className="select admin-store-switch" aria-label="Switch store" value={slug} onChange={(e) => switchStore(e.target.value)}>
            {!stores.some((s) => s.slug === slug) && <option value={slug}>{store?.name ?? slug}</option>}
            {stores.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
            <option value="__new">+ New store</option>
          </select>
        )}
        <nav className="admin-nav">
          {NAV.filter((group) => group.items.some((i) => (!i.adminOnly || isAdmin) && canOpen(permissions, areaForPath(i.to)))).map((group) => (
            <div key={group.label}>
              <div className="admin-nav-label">{group.label}</div>
              {group.items.filter((i) => (!i.adminOnly || isAdmin) && canOpen(permissions, areaForPath(i.to))).map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? 'active' : '')}>
                  <Icon name={item.icon} size={18} />
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div style={{ marginTop: 'auto' }} className="admin-nav">
          <a href={storefrontUrl(slug)} target="_blank" rel="noreferrer"><Icon name="external" size={18} />View store</a>
          <Link to="/stores"><Icon name="grid" size={18} />All my stores</Link>
          {isSuperAdmin && <Link to="/platform"><Icon name="shield" size={18} />Super admin</Link>}
          <button className="link-btn cluster" style={{ padding: '9px 12px', textDecoration: 'none', fontWeight: 600, fontSize: 'var(--step--1)' }} onClick={signOut}>
            <Icon name="logout" size={18} />Sign out
          </button>
        </div>
      </aside>
      <div className="admin-main">
        <div className="admin-topbar">
          <div className="cluster">
            <button className="icon-btn admin-mobile-toggle" onClick={() => setOpen(true)} aria-label="Open navigation"><Icon name="menu" /></button>
            <span className="small muted hide-mobile">Signed in as <strong>{profile?.email}</strong> · {profile?.role === 'admin' ? 'owner' : profile?.role}</span>
            <span className="admin-topbar-title">{settings.store.name || store?.name}</span>
          </div>
          <div className="cluster" style={{ '--cluster-gap': '4px' } as React.CSSProperties}>
            <Link to="/admin/notifications" className="icon-btn" aria-label={`Notifications${notifications.data?.unread ? `, ${notifications.data.unread} unread` : ''}`}>
              <Icon name="bell" />
              {Boolean(notifications.data?.unread) && <span className="count-dot">{notifications.data!.unread > 99 ? '99+' : notifications.data!.unread}</span>}
            </Link>
            <Dropdown label="Your account menu" width={260} trigger={<Avatar name={profile?.full_name || profile?.email} src={avatar} size={32} />}>
              {(close) => (
                <>
                  <MenuHeader>
                    <Avatar name={profile?.full_name || profile?.email} src={avatar} size={38} />
                    <div><strong>{profile?.full_name || 'Your account'}</strong><span className="tiny muted">{profile?.email}</span></div>
                  </MenuHeader>
                  <MenuSeparator />
                  <Link role="menuitem" to="/admin/account" onClick={close}><Icon name="user" size={16} />Your profile</Link>
                  <Link role="menuitem" to="/admin/account/security" onClick={close}><Icon name="lock" size={16} />Password and sign-in</Link>
                  <Link role="menuitem" to="/admin/settings" onClick={close}><Icon name="settings" size={16} />Store settings</Link>
                  <Link role="menuitem" to="/stores" onClick={close}><Icon name="grid" size={16} />All my stores</Link>
                  <MenuSeparator />
                  <div className="dropdown-theme">
                    <span className="small">Theme</span>
                    <div className="seg" role="group" aria-label="Theme">
                      <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')} aria-label="Light"><Icon name="sun" size={14} /></button>
                      <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')} aria-label="Dark"><Icon name="moon" size={14} /></button>
                      <button type="button" aria-pressed={theme === 'system'} onClick={() => setTheme('system')}>Auto</button>
                    </div>
                  </div>
                  <MenuSeparator />
                  <button role="menuitem" type="button" onClick={() => { close(); signOut(); }}><Icon name="logout" size={16} />Sign out</button>
                </>
              )}
            </Dropdown>
          </div>
        </div>
        <main className="admin-content" id="main">
          {store && store.status !== 'active' && !location.pathname.startsWith('/admin/billing') && (
            <div className="admin-status-bar" data-status={store.status}>
              <span>
                {store.status === 'pending_payment' && 'Your store is not open to shoppers yet. Pay for your plan to open it.'}
                {store.status === 'pending_review' && 'We are verifying your payment. Your store opens as soon as it is approved.'}
                {store.status === 'suspended' && 'Your store is closed to shoppers. Renew your plan to reopen it.'}
                {store.status === 'cancelled' && 'This store has been cancelled.'}
              </span>
              {isAdmin && store.status !== 'pending_review' && <Link to="/admin/billing" className="btn btn-sm btn-accent">Go to billing</Link>}
            </div>
          )}
          {blocked ? <EmptyState icon="lock" title="You do not have access to this page">Ask the store owner to give you access on the Team page.</EmptyState> : <AnimatedOutlet />}
        </main>
      </div>
    </div>
  );
}
