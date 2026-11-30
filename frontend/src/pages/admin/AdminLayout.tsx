import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { Seo } from '@/components/Seo';
import { Logo } from '@/components/ui/Display';
import { EmptyState, PageLoader } from '@/components/ui/Feedback';
import { Icon, IconName } from '@/components/ui/Icon';
import { ButtonLink } from '@/components/ui/Button';
import { api } from '@/lib/api';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import '@/styles/admin.css';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
  adminOnly?: boolean;
}

const NAV: { label: string; items: NavItem[] }[] = [
  { label: 'Overview', items: [{ to: '/admin', label: 'Dashboard', icon: 'home', end: true }, { to: '/admin/reports', label: 'Reports', icon: 'chart' }] },
  {
    label: 'Sales',
    items: [
      { to: '/admin/orders', label: 'Orders', icon: 'box' },
      { to: '/admin/customers', label: 'Customers', icon: 'users' },
      { to: '/admin/customer-groups', label: 'Customer groups', icon: 'layers' },
      { to: '/admin/support', label: 'Support', icon: 'message' },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      { to: '/admin/products', label: 'Products', icon: 'tag' },
      { to: '/admin/inventory', label: 'Inventory', icon: 'clipboard' },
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
      { to: '/admin/shipping', label: 'Shipping', icon: 'truck' },
      { to: '/admin/taxes', label: 'Taxes', icon: 'globe', adminOnly: true },
      { to: '/admin/settings', label: 'Settings', icon: 'settings' },
      { to: '/admin/emails', label: 'Email templates', icon: 'mail' },
      { to: '/admin/audit', label: 'Audit log', icon: 'shield', adminOnly: true },
    ],
  },
];

export function AdminLayout() {
  const { session, loading, isStaff, isAdmin, profile, signOut } = useAuth();
  const { resolved, toggle } = useTheme();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const notifications = useQuery({
    queryKey: ['admin', 'notifications'],
    queryFn: () => api<{ unread: number }>('/admin/notifications', { query: { pageSize: 1 } }),
    enabled: isStaff,
    refetchInterval: 60_000,
  });

  useEffect(() => setOpen(false), [location.pathname]);

  if (loading) return <PageLoader />;
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (!isStaff) {
    return (
      <div className="container section">
        <EmptyState icon="shield" title="Staff access required" action={<ButtonLink to="/">Return to store</ButtonLink>}>
          This area is restricted to store staff. If you believe you should have access, ask an administrator to update your role.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="admin">
      <Seo title="Admin" noindex />
      {open && <div className="overlay" onClick={() => setOpen(false)} />}
      <aside className="admin-sidebar" data-open={open} aria-label="Admin navigation">
        <Link to="/admin" className="admin-brand">
          <Logo />
          <span className="badge">Admin</span>
        </Link>
        <nav className="admin-nav">
          {NAV.map((group) => (
            <div key={group.label}>
              <div className="admin-nav-label">{group.label}</div>
              {group.items.filter((i) => !i.adminOnly || isAdmin).map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? 'active' : '')}>
                  <Icon name={item.icon} size={18} />
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div style={{ marginTop: 'auto' }} className="admin-nav">
          <Link to="/"><Icon name="external" size={18} />View store</Link>
          <button className="link-btn cluster" style={{ padding: '9px 12px', textDecoration: 'none', fontWeight: 600, fontSize: 'var(--step--1)' }} onClick={signOut}>
            <Icon name="logout" size={18} />Sign out
          </button>
        </div>
      </aside>
      <div className="admin-main">
        <div className="admin-topbar">
          <div className="cluster">
            <button className="icon-btn admin-mobile-toggle" onClick={() => setOpen(true)} aria-label="Open navigation"><Icon name="menu" /></button>
            <span className="small muted hide-mobile">Signed in as <strong>{profile?.email}</strong> · {profile?.role}</span>
          </div>
          <div className="cluster" style={{ '--cluster-gap': '4px' } as React.CSSProperties}>
            <button className="icon-btn" onClick={toggle} aria-label="Toggle theme"><Icon name={resolved === 'dark' ? 'sun' : 'moon'} /></button>
            <Link to="/admin/notifications" className="icon-btn" aria-label={`Notifications${notifications.data?.unread ? `, ${notifications.data.unread} unread` : ''}`}>
              <Icon name="bell" />
              {Boolean(notifications.data?.unread) && <span className="count-dot">{notifications.data!.unread > 99 ? '99+' : notifications.data!.unread}</span>}
            </Link>
          </div>
        </div>
        <main className="admin-content" id="main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
