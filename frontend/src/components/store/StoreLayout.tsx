import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { track } from '@/lib/analytics';
import { useAuth } from '@/providers/AuthProvider';
import { useCart } from '@/providers/CartProvider';
import { useStore } from '@/providers/StoreProvider';
import { dashboardUrl, PLATFORM_NAME, PLATFORM_URL } from '@/lib/tenant';
import { Seo } from '../Seo';
import { PageLoader } from '../ui/Feedback';
import { useTheme } from '@/providers/ThemeProvider';
import { Logo } from '../ui/Display';
import { Icon } from '../ui/Icon';
import { Drawer } from '../ui/Overlay';
import { CartDrawer } from './CartDrawer';
import { SearchDialog } from './SearchDialog';
import { AnimatedOutlet, useReveal } from '@/components/Motion';

function Header({ onMenu, onSearch }: { onMenu: () => void; onSearch: () => void }) {
  const { settings, categoryTree, store } = useStore();
  const { count, setOpen } = useCart();
  const { session, isStaff } = useAuth();
  const { resolved, toggle } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const [mega, setMega] = useState(false);
  const closeTimer = useRef<number>(undefined);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const openMega = () => {
    window.clearTimeout(closeTimer.current);
    setMega(true);
  };
  const closeMega = () => {
    closeTimer.current = window.setTimeout(() => setMega(false), 120);
  };

  return (
    <header className="site-header" data-scrolled={scrolled}>
      <div className="container-wide header-row">
        <button className="icon-btn menu-toggle" onClick={onMenu} aria-label="Open menu">
          <Icon name="menu" />
        </button>
        <nav className="header-nav" aria-label="Main">
          {settings.navigation.main.map((link, i) => (
            <NavLink
              key={link.href}
              to={link.href}
              className={({ isActive }) => `nav-link${isActive && !link.href.includes('?') ? ' active' : ''}`}
              onMouseEnter={i === 0 ? openMega : undefined}
              onMouseLeave={i === 0 ? closeMega : undefined}
              onFocus={i === 0 ? openMega : undefined}
              onClick={() => setMega(false)}
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <Link to="/" className="header-brand" aria-label={`${settings.store.name} home`}>
          <Logo name={settings.store.name} src={settings.store.logoUrl} />
        </Link>
        <div className="header-actions">
          <button className="icon-btn" onClick={onSearch} aria-label="Search">
            <Icon name="search" />
          </button>
          <button className="icon-btn hide-mobile" onClick={toggle} aria-label={`Switch to ${resolved === 'dark' ? 'light' : 'dark'} theme`}>
            <Icon name={resolved === 'dark' ? 'sun' : 'moon'} />
          </button>
          {isStaff && (
            <a href={dashboardUrl(store?.slug ?? '')} className="icon-btn hide-mobile" aria-label="Store dashboard">
              <Icon name="grid" />
            </a>
          )}
          <Link to={session ? '/account' : '/login'} className="icon-btn hide-mobile" aria-label={session ? 'Your account' : 'Sign in'}>
            <Icon name="user" />
          </Link>
          <button className="icon-btn" onClick={() => setOpen(true)} aria-label={`Open bag, ${count} items`}>
            <Icon name="bag" />
            {count > 0 && <span className="count-dot" key={count}>{count}</span>}
          </button>
        </div>
      </div>
      {mega && categoryTree.length > 0 && (
        <div className="mega" onMouseEnter={openMega} onMouseLeave={closeMega}>
          <div className="container-wide mega-inner">
            {categoryTree.map((cat) => (
              <div key={cat.id}>
                <h4>
                  <Link to={`/category/${cat.slug}`} onClick={() => setMega(false)}>{cat.name}</Link>
                </h4>
                <ul>
                  {cat.children.map((child) => (
                    <li key={child.id}>
                      <Link to={`/category/${child.slug}`} onClick={() => setMega(false)}>{child.name}</Link>
                    </li>
                  ))}
                  <li>
                    <Link to={`/category/${cat.slug}`} className="muted" onClick={() => setMega(false)}>All {cat.name.toLowerCase()}</Link>
                  </li>
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}

function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { settings, categoryTree, store } = useStore();
  const { session, isStaff } = useAuth();
  const { resolved, toggle } = useTheme();
  return (
    <Drawer open={open} onClose={onClose} title="Menu" side="left" width={380}>
      <nav className="mobile-nav" aria-label="Mobile">
        <div className="mobile-nav-main">
          {settings.navigation.main.map((link) => (
            <Link key={link.href} to={link.href} onClick={onClose}>{link.label}</Link>
          ))}
        </div>
        {categoryTree.some((cat) => cat.children.length > 0) && (
          <div className="stack" style={{ '--stack-gap': 'var(--space-5)' } as React.CSSProperties}>
            {categoryTree.map((cat) => (
              <div key={cat.id} className="stack" style={{ '--stack-gap': '8px' } as React.CSSProperties}>
                <Link to={`/category/${cat.slug}`} onClick={onClose} className="eyebrow">{cat.name}</Link>
                {cat.children.length > 0 && (
                  <div className="mobile-nav-sub">
                    {cat.children.map((child) => (
                      <Link key={child.id} to={`/category/${child.slug}`} onClick={onClose}>{child.name}</Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <hr className="rule" />
        <div className="stack" style={{ '--stack-gap': '12px' } as React.CSSProperties}>
          <Link to={session ? '/account' : '/login'} onClick={onClose} className="cluster"><Icon name="user" size={18} />{session ? 'Your account' : 'Sign in or create account'}</Link>
          {session && <Link to="/account/wishlist" onClick={onClose} className="cluster"><Icon name="heart" size={18} />Wishlist</Link>}
          <Link to="/track" onClick={onClose} className="cluster"><Icon name="truck" size={18} />Track an order</Link>
          {isStaff && <a href={dashboardUrl(store?.slug ?? '')} className="cluster"><Icon name="grid" size={18} />Store dashboard</a>}
          <button className="link-btn cluster" style={{ textDecoration: 'none', fontWeight: 400 }} onClick={toggle}>
            <Icon name={resolved === 'dark' ? 'sun' : 'moon'} size={18} />
            {resolved === 'dark' ? 'Light theme' : 'Dark theme'}
          </button>
        </div>
      </nav>
    </Drawer>
  );
}

function Footer() {
  const { settings } = useStore();
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="container-wide">
        <div className="footer-grid">
          <div className="footer-brand">
            <Logo name={settings.store.name} src={settings.store.logoUrl} />
            {settings.store.tagline && <p className="muted">{settings.store.tagline}</p>}
            {settings.store.supportEmail && (
              <a href={`mailto:${settings.store.supportEmail}`} className="small">{settings.store.supportEmail}</a>
            )}
          </div>
          {settings.navigation.footer.map((col) => (
            <div key={col.title}>
              <h4>{col.title}</h4>
              <ul>
                {col.links.map((link) => (
                  <li key={link.href}>
                    <Link to={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="footer-wordmark" aria-hidden="true">{settings.store.name}</div>
        <div className="footer-bottom spread tiny muted">
          <span>© {year} {settings.store.name}. All rights reserved.</span>
          <a href={PLATFORM_URL} className="muted">Powered by {PLATFORM_NAME}</a>
        </div>
      </div>
    </footer>
  );
}

function StoreGate({ children }: { children: React.ReactNode }) {
  const { store, missing, settings, ready } = useStore();
  const { isStaff, loading } = useAuth();
  if (!ready || loading) return <PageLoader />;
  if (missing) {
    return (
      <div className="store-gate">
        <Seo title="Store not found" noindex />
        <Logo />
        <h1 className="h2">This store does not exist</h1>
        <p className="muted">Check the address, or open your own store in a few minutes.</p>
        <a className="btn" href={PLATFORM_URL}>Visit {PLATFORM_NAME}</a>
      </div>
    );
  }
  if (store && store.status !== 'active' && !isStaff) {
    return (
      <div className="store-gate">
        <Seo title={store.status === 'suspended' ? 'Closed for now' : 'Opening soon'} noindex />
        <div className="store-gate-card">
          <div className="store-gate-logo">
            {settings.store.logoUrl ? <img src={settings.store.logoUrl} alt={settings.store.name} /> : <Logo name={settings.store.name} compact className="store-gate-mark" />}
          </div>
          {!settings.store.logoUrl && <p className="store-gate-name">{settings.store.name}</p>}
          <span className="store-gate-pill">{store.status === 'suspended' ? 'Closed for now' : 'Coming soon'}</span>
          <h1>{store.status === 'suspended' ? 'We will be back soon' : 'Something great is on the way'}</h1>
          <p className="muted">{store.status === 'suspended' ? `${store.name} is taking a short break. Please check back later.` : `${store.name} is getting ready to open. Check back soon to start shopping.`}</p>
          {settings.store.tagline && <p className="store-gate-tagline">“{settings.store.tagline}”</p>}
          <div className="store-gate-contact">
            {settings.store.supportEmail && <a href={`mailto:${settings.store.supportEmail}`} className="btn btn-outline btn-sm"><Icon name="mail" size={14} />{settings.store.supportEmail}</a>}
            {settings.store.social?.whatsapp && <a href={`https://wa.me/${String(settings.store.social.whatsapp).replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm"><Icon name="message" size={14} />WhatsApp</a>}
          </div>
        </div>
        <Link to={`/login?next=${encodeURIComponent('/')}`} className="store-gate-owner">Are you the owner? Sign in to see your store</Link>
      </div>
    );
  }
  return <>{children}</>;
}

function OwnerBar() {
  const { store } = useStore();
  const { isStaff } = useAuth();
  if (!store || !isStaff || store.status === 'active') return null;
  return (
    <div className="owner-bar">
      Only you can see this store. It opens to shoppers once {store.status === 'suspended' ? 'it is reactivated' : 'your payment is approved'}.
      <a href={dashboardUrl(store.slug, 'billing')}>Go to billing</a>
    </div>
  );
}

export function StoreLayout() {
  return (
    <StoreGate>
      <StoreShell />
    </StoreGate>
  );
}

function StoreShell() {
  useReveal();
  const { banners } = useStore();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const { pathname, search: qs } = useLocation();
  const announcement = banners.find((b) => b.placement === 'announcement');

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    track('page_view');
  }, [pathname, qs]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !(e.target as HTMLElement).closest('input,textarea,select'))) {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <OwnerBar />
      {announcement && (
        <div className="announcement">
          {announcement.link_url ? <Link to={announcement.link_url}>{announcement.title}</Link> : announcement.title}
        </div>
      )}
      <Header onMenu={() => setMenu(true)} onSearch={() => setSearch(true)} />
      <main id="main" tabIndex={-1}>
        <AnimatedOutlet />
      </main>
      <Footer />
      <CartDrawer />
      <MobileMenu open={menu} onClose={() => setMenu(false)} />
      <SearchDialog open={search} onClose={() => setSearch(false)} />
    </>
  );
}
