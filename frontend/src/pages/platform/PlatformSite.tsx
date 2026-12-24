import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Seo } from '@/components/Seo';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Logo } from '@/components/ui/Display';
import { SelectField, TextField } from '@/components/ui/Field';
import { Alert, EmptyState, PageLoader, StatusBadge } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { date, money } from '@/lib/format';
import { ROOT_DOMAIN } from '@/lib/tenant';
import { usePlatformBrand, usePlatformInfo } from '@/providers/PlatformBrand';
import { OwnedStore, Plan } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import '@/styles/platform.css';
import { AnimatedOutlet, useReveal } from '@/components/Motion';

export { usePlatformInfo } from '@/providers/PlatformBrand';

const storeAddress = (slug: string) => `${slug || 'your-store'}.${ROOT_DOMAIN}`;

export function slugify(text: string) {
  return text.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
}

function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return false;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  return true;
}

function SectionLink({ id, children }: { id: string; children: React.ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <a
      href={`/#${id}`}
      aria-current={location.pathname === '/' && location.hash === `#${id}` ? 'true' : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        if (location.pathname === '/') {
          scrollToSection(id);
          navigate({ pathname: '/', hash: id }, { replace: true, preventScrollReset: true });
        } else {
          navigate({ pathname: '/', hash: id });
        }
      }}
    >
      {children}
    </a>
  );
}

function useScrollToHash() {
  const location = useLocation();
  useEffect(() => {
    if (!location.hash) return;
    const id = decodeURIComponent(location.hash.slice(1));
    let tries = 0;
    const tick = () => {
      if (scrollToSection(id) || tries++ > 20) return;
      timer = window.setTimeout(tick, 60);
    };
    let timer = window.setTimeout(tick, 30);
    return () => window.clearTimeout(timer);
  }, [location.pathname, location.hash]);
}

export function PlatformLayout() {
  const { session, isSuperAdmin, signOut } = useAuth();
  const { resolved, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const brand = usePlatformBrand();
  useEffect(() => setOpen(false), [location.pathname, location.hash]);
  useScrollToHash();
  useReveal();
  return (
    <div className="pf">
      <a href="#main" className="skip-link">Skip to content</a>
      {brand.announcement && <div className="pf-announcement">{brand.announcement}</div>}
      <header className="pf-header">
        <div className="container-wide pf-header-row">
          <Link to="/" className="pf-brand" aria-label={`${brand.name} home`}><Logo platform name={brand.name} src={brand.logoUrl} /></Link>
          <nav className="pf-nav" data-open={open} aria-label="Main">
            <NavLink to="/" end>Home</NavLink>
            <SectionLink id="pricing">Pricing</SectionLink>
            <SectionLink id="how">How it works</SectionLink>
            {session && <NavLink to="/stores">My stores</NavLink>}
            {isSuperAdmin && <NavLink to="/platform">Super admin</NavLink>}
          </nav>
          <div className="cluster pf-actions">
            <button className="icon-btn" onClick={toggle} aria-label="Toggle theme"><Icon name={resolved === 'dark' ? 'sun' : 'moon'} /></button>
            {session ? (
              <>
                <ButtonLink to="/start" size="sm" icon="plus" className="hide-mobile">New store</ButtonLink>
                <button className="icon-btn" onClick={signOut} aria-label="Sign out"><Icon name="logout" /></button>
              </>
            ) : (
              <>
                <Link to="/login" className="small hide-mobile" style={{ fontWeight: 700 }}>Sign in</Link>
                <ButtonLink to="/start" size="sm" variant="accent">Start free</ButtonLink>
              </>
            )}
            <button className="icon-btn pf-menu" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}><Icon name={open ? 'close' : 'menu'} /></button>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <AnimatedOutlet />
      </main>
      <footer className="pf-footer">
        <div className="container-wide spread">
          <Logo platform name={brand.name} src={brand.logoUrl} />
          <div className="pf-footer-meta tiny muted">
            {brand.supportEmail && <a href={`mailto:${brand.supportEmail}`}><Icon name="mail" size={14} /> {brand.supportEmail}</a>}
            {brand.phone && <a href={`tel:${brand.phone.replace(/\s+/g, '')}`}><Icon name="phone" size={14} /> {brand.phone}</a>}
            {brand.whatsapp && <a href={`https://wa.me/${brand.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">WhatsApp {brand.whatsapp}</a>}
            <span>© {new Date().getFullYear()} {brand.name}. {brand.footerText}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function Landing() {
  const info = usePlatformInfo();
  const brand = usePlatformBrand();
  const { session } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  return (
    <>
      <Seo title={brand.tagline || 'Create your online store'} description={`Start selling online with ${brand.name}. Pay with bank transfer, Easypaisa or JazzCash.`} />
      <section className="pf-hero">
        <div className="container-wide pf-hero-grid" data-mockup={brand.showMockup}>
          <div className="stack" style={{ '--stack-gap': 'var(--space-5)' } as React.CSSProperties}>
            {brand.heroBadge && <span className="pf-pill"><Icon name="sparkle" size={14} /> {brand.heroBadge}</span>}
            <h1 className="pf-title">{brand.heroTitle} {brand.heroHighlight && <span className="pf-grad">{brand.heroHighlight}</span>}</h1>
            <p className="pf-lead">{brand.heroText}</p>
            <form className="pf-quick" onSubmit={(e) => { e.preventDefault(); navigate(`/start?name=${encodeURIComponent(name)}`); }}>
              <input className="input" placeholder="Your store name" aria-label="Your store name" value={name} onChange={(e) => setName(e.target.value)} />
              <Button type="submit" variant="accent" iconRight="arrowRight">{brand.heroCta}</Button>
            </form>
            <p className="tiny muted">Your free address: <strong>{storeAddress(slugify(name))}</strong></p>
          </div>
          {brand.showMockup && (
            <div className="pf-hero-art" aria-hidden="true">
              <div className="pf-mock">
                <div className="pf-mock-bar"><span /><span /><span /><em>{storeAddress(slugify(name) || 'ayesha-fashion')}</em></div>
                <div className="pf-mock-body">
                  <div className="pf-mock-hero"><strong>{name || 'Ayesha Fashion'}</strong><small>New summer collection</small></div>
                  <div className="pf-mock-grid">{[0, 1, 2, 3].map((i) => <div key={i} className="pf-mock-card"><div /><span /><b /></div>)}</div>
                </div>
              </div>
              <div className="pf-float pf-float-a"><Icon name="check" size={16} /> Payment approved</div>
              <div className="pf-float pf-float-b"><Icon name="box" size={16} /> New order #1042</div>
            </div>
          )}
        </div>
      </section>

      {brand.showFeatures && brand.features.length > 0 && (
        <section className="container-wide section" id="features">
          <div className="pf-section-head"><span className="eyebrow">{brand.featuresEyebrow}</span><h2 className="h2">{brand.featuresTitle}</h2></div>
          <div className="pf-features">
            {brand.features.map((f, i) => (
              <div className="pf-feature" key={i}>
                <span className="pf-feature-icon"><Icon name={f.icon ?? 'check'} /></span>
                <h3 className="h4">{f.title}</h3>
                <p className="muted small">{f.body}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {brand.showSteps && brand.steps.length > 0 && (
        <section className="pf-band" id="how">
          <div className="container-wide">
            <div className="pf-section-head"><span className="eyebrow">{brand.stepsEyebrow}</span><h2 className="h2">{brand.stepsTitle}</h2></div>
            <ol className="pf-steps">
              {brand.steps.map((step, i) => <li key={i}><strong>{step.title}</strong><span>{step.body}</span></li>)}
            </ol>
          </div>
        </section>
      )}

      {brand.showPricing && (
        <section className="container-wide section" id="pricing">
          <div className="pf-section-head">
            <span className="eyebrow">{brand.pricingEyebrow}</span>
            <h2 className="h2">{brand.pricingTitle}</h2>
            {brand.pricingText && <p className="muted">{brand.pricingText}</p>}
          </div>
          {info.isPending ? <PageLoader /> : <PlanCards plans={info.data?.plans ?? []} action={(p) => <ButtonLink to={`/start?plan=${p.id}`} block variant={p.sort === 1 ? 'accent' : 'primary'}>{session ? 'Create store' : 'Get started'}</ButtonLink>} />}
        </section>
      )}

      {brand.showCta && (
        <section className="container-wide section">
          <div className="pf-cta">
            <div>
              <h2 className="h2">{brand.ctaTitle}</h2>
              {brand.ctaText && <p>{brand.ctaText}</p>}
            </div>
            <ButtonLink to="/start" size="lg" variant="primary" iconRight="arrowRight">{brand.ctaButton}</ButtonLink>
          </div>
        </section>
      )}
    </>
  );
}

export function PlanCards({ plans, action, selected, onSelect }: { plans: Plan[]; action?: (p: Plan & { sort: number }) => React.ReactNode; selected?: string; onSelect?: (id: string) => void }) {
  return (
    <div className="pf-plans">
      {plans.map((plan, i) => (
        <div
          key={plan.id}
          className="pf-plan"
          data-featured={i === 1}
          data-selected={selected === plan.id}
          role={onSelect ? 'radio' : undefined}
          aria-checked={onSelect ? selected === plan.id : undefined}
          tabIndex={onSelect ? 0 : undefined}
          onClick={() => onSelect?.(plan.id)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect?.(plan.id)}
        >
          {i === 1 && <span className="pf-plan-flag">Most popular</span>}
          <h3 className="h4">{plan.name}</h3>
          <p className="muted small">{plan.description}</p>
          <div className="pf-price">{Number(plan.price) === 0 ? 'Free' : money(plan.price, plan.currency)}<small> / {plan.duration_days} days</small></div>
          <ul className="pf-plan-list">
            {(plan.features?.length ? plan.features : [plan.max_products ? `Up to ${plan.max_products} products` : 'Unlimited products', plan.custom_domain ? 'Connect your own domain' : `Free ${ROOT_DOMAIN} address`]).map((f) => <li key={f}><Icon name="check" size={16} />{f}</li>)}
          </ul>
          {action?.({ ...plan, sort: i })}
        </div>
      ))}
    </div>
  );
}

export function StartStore() {
  const { session, loading } = useAuth();
  const [params] = useSearchParams();
  const info = usePlatformInfo();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState(params.get('name') ?? '');
  const [slug, setSlug] = useState(slugify(params.get('name') ?? ''));
  const [slugTouched, setSlugTouched] = useState(false);
  const [planId, setPlanId] = useState(params.get('plan') ?? '');
  const [currency, setCurrency] = useState('PKR');
  const [check, setCheck] = useState<{ slug: string; available: boolean; reason: string | null } | null>(null);

  useEffect(() => {
    if (!slugTouched) setSlug(slugify(name));
  }, [name, slugTouched]);
  useEffect(() => {
    if (!planId && info.data?.plans.length) setPlanId(info.data.plans[0].id);
  }, [info.data, planId]);
  useEffect(() => {
    if (slug.length < 3) return setCheck(null);
    const t = setTimeout(() => api<typeof check>('/platform/slug-available', { query: { slug } }).then(setCheck).catch(() => setCheck(null)), 350);
    return () => clearTimeout(t);
  }, [slug]);

  const create = useMutation({
    mutationFn: () => api<OwnedStore & { status: string }>('/platform/stores', { method: 'POST', body: { name, slug, planId, currency } }),
    onSuccess: (store) => {
      queryClient.invalidateQueries({ queryKey: ['platform', 'my-stores'] });
      queryClient.invalidateQueries({ queryKey: ['account'] });
      navigate(`/dashboard/${store.slug}/${store.status === 'active' ? '' : 'billing'}`);
    },
  });

  const plan = useMemo(() => info.data?.plans.find((p) => p.id === planId), [info.data, planId]);

  if (loading) return <PageLoader />;
  if (!session) {
    const next = `/start?${new URLSearchParams({ name, plan: planId }).toString()}`;
    return (
      <section className="container section" style={{ maxWidth: 560 }}>
        <Seo title="Create your store" />
        <div className="card stack pf-card-pad">
          <span className="eyebrow">Step 1 of 3</span>
          <h1 className="h2">Create your account first</h1>
          <p className="muted">Your account will own the store. You can open more stores with the same account later.</p>
          <div className="cluster">
            <ButtonLink to={`/register?next=${encodeURIComponent(next)}`} variant="accent">Create account</ButtonLink>
            <ButtonLink to={`/login?next=${encodeURIComponent(next)}`} variant="outline">I have an account</ButtonLink>
          </div>
        </div>
      </section>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };
  return (
    <section className="container section">
      <Seo title="Create your store" />
      <form className="pf-start" onSubmit={submit}>
        <div className="stack" style={{ '--stack-gap': 'var(--space-5)' } as React.CSSProperties}>
          <div className="stack" style={{ '--stack-gap': '6px' } as React.CSSProperties}>
            <span className="eyebrow">Step 2 of 3</span>
            <h1 className="h2">Name your store</h1>
          </div>
          <div className="card stack pf-card-pad">
            <TextField label="Store name" required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ayesha Fashion" />
            <TextField
              label="Store address"
              required
              value={slug}
              onChange={(e) => { setSlugTouched(true); setSlug(slugify(e.target.value)); }}
              hint={check && check.slug === slug ? (check.available ? <span className="pf-ok"><Icon name="check" size={14} /> {storeAddress(slug)} is available</span> : <span className="pf-bad">{check.reason}</span>) : storeAddress(slug)}
            />
            <SelectField label="Store currency" value={currency} onChange={(e) => setCurrency(e.target.value)} options={[{ value: 'PKR', label: 'Pakistani rupee (PKR)' }, { value: 'USD', label: 'US dollar (USD)' }, { value: 'AED', label: 'UAE dirham (AED)' }, { value: 'GBP', label: 'British pound (GBP)' }, { value: 'EUR', label: 'Euro (EUR)' }]} />
          </div>
          <h2 className="h3">Choose a plan</h2>
          {info.data && <PlanCards plans={info.data.plans} selected={planId} onSelect={setPlanId} />}
        </div>
        <aside className="card pf-card-pad pf-summary stack">
          <h2 className="h4">Summary</h2>
          <div className="summary-row"><span>Store</span><strong>{name || '—'}</strong></div>
          <div className="summary-row"><span>Address</span><span className="small">{storeAddress(slug)}</span></div>
          <div className="summary-row"><span>Plan</span><strong>{plan?.name ?? '—'}</strong></div>
          <div className="summary-row"><span>Price</span><strong>{plan ? (Number(plan.price) === 0 ? 'Free' : money(plan.price, plan.currency)) : '—'}</strong></div>
          {plan && Number(plan.price) > 0 && <p className="tiny muted">Step 3: pay by bank transfer, Easypaisa or JazzCash and upload your receipt. We open your store once the payment is verified.</p>}
          {create.error && <Alert kind="danger">{(create.error as Error).message}</Alert>}
          <Button type="submit" variant="accent" block loading={create.isPending} disabled={!planId || !name || (check?.slug === slug && !check.available)}>Create store</Button>
        </aside>
      </form>
    </section>
  );
}

export function MyStores() {
  const { session, loading, isSuperAdmin } = useAuth();
  const stores = useQuery({ queryKey: ['platform', 'my-stores'], queryFn: () => api<OwnedStore[]>('/platform/my-stores'), enabled: Boolean(session) });
  if (loading) return <PageLoader />;
  if (!session) return <Navigate to="/login?next=/stores" replace />;
  return (
    <section className="container-wide section">
      <Seo title="My stores" noindex />
      <div className="spread" style={{ marginBottom: 'var(--space-5)' }}>
        <div><span className="eyebrow">Your account</span><h1 className="h2">My stores</h1></div>
        <div className="cluster">
          {isSuperAdmin && <ButtonLink to="/platform" variant="outline" icon="shield">Super admin</ButtonLink>}
          <ButtonLink to="/start" icon="plus">New store</ButtonLink>
        </div>
      </div>
      {stores.isPending ? <PageLoader /> : stores.data?.length ? (
        <div className="pf-store-grid">
          {stores.data.map((s) => (
            <article key={s.id} className="card pf-store">
              <div className="spread">
                <span className="pf-store-avatar">{s.name.charAt(0).toUpperCase()}</span>
                <StatusBadge status={s.status} />
              </div>
              <div>
                <h2 className="h4">{s.name}</h2>
                <a href={s.storefrontUrl} target="_blank" rel="noreferrer" className="small muted">{s.custom_domain && s.domain_status === 'active' ? s.custom_domain : storeAddress(s.slug)}</a>
              </div>
              <div className="pf-store-stats small">
                <span><strong>{s.product_count}</strong> products</span>
                <span><strong>{s.order_count}</strong> orders</span>
                <span>{s.plan_name ?? 'No plan'}{s.current_period_end ? ` · until ${date(s.current_period_end)}` : ''}</span>
              </div>
              {s.status === 'pending_payment' && <Alert kind="warning">Pay for your plan to open this store.</Alert>}
              {s.status === 'pending_review' && <Alert kind="info">We are verifying your payment.</Alert>}
              {s.status === 'suspended' && <Alert kind="danger">This store is closed. Renew your plan to reopen it.</Alert>}
              <div className="cluster">
                <ButtonLink to={`/dashboard/${s.slug}`} size="sm" icon="grid">Dashboard</ButtonLink>
                {s.status !== 'active' && s.role === 'owner' && <ButtonLink to={`/dashboard/${s.slug}/billing`} size="sm" variant="accent">Pay now</ButtonLink>}
                <a className="btn btn-outline btn-sm" href={s.storefrontUrl} target="_blank" rel="noreferrer"><Icon name="external" size={16} />View store</a>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState icon="bag" title="You have no stores yet" action={<ButtonLink to="/start" variant="accent">Create your first store</ButtonLink>}>
          Create a store in a minute. You pay for your plan only when you are ready.
        </EmptyState>
      )}
    </section>
  );
}
