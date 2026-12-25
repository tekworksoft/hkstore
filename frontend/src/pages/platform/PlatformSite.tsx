import { Carousel } from '../../components/ui/Carousel';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router';
import { resolveLanding } from '@/lib/homeLayout';
import { Seo } from '@/components/Seo';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Logo } from '@/components/ui/Display';
import { SelectField, TextField } from '@/components/ui/Field';
import { Alert, EmptyState, PageLoader, StatusBadge } from '@/components/ui/Feedback';
import { Icon, IconName } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { date, isYearly, money, period, planBaseName, yearlySaving } from '@/lib/format';
import { storeAddressLabel, storefrontUrl } from '@/lib/tenant';
import { StoreOpening } from './StoreOpening';
import { CompareSection, StarterKitsSection, TrustSection } from './LandingExtras';
import { usePlatformBrand, usePlatformInfo } from '@/providers/PlatformBrand';
import { OwnedStore, Plan } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import '@/styles/platform.css';
import { AnimatedOutlet, useReveal } from '@/components/Motion';
import { ServiceCards, ServicePackage, ServiceRequestModal, useServiceCatalogue } from '@/pages/shared/Services';

export { usePlatformInfo } from '@/providers/PlatformBrand';

const storeAddress = (slug: string) => storeAddressLabel(slug);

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
            <NavLink to="/pricing">Pricing</NavLink>
            <SectionLink id="how">How it works</SectionLink>
            <SectionLink id="services">We run it for you</SectionLink>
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
      <PlatformFooter />
    </div>
  );
}

function PlatformFooter() {
  const brand = usePlatformBrand();
  const { session } = useAuth();
  const location = useLocation();
  const year = new Date().getFullYear();
  const socials = [
    { href: brand.facebookUrl, icon: 'facebook' as IconName, label: 'Facebook' },
    { href: brand.instagramUrl, icon: 'instagram' as IconName, label: 'Instagram' },
    { href: brand.tiktokUrl, icon: 'tiktok' as IconName, label: 'TikTok' },
    { href: brand.youtubeUrl, icon: 'youtube' as IconName, label: 'YouTube' },
  ].filter((x) => x.href);
  const wa = brand.whatsapp ? `https://wa.me/${brand.whatsapp.replace(/\D/g, '')}` : null;
  return (
    <footer className="pf-footer">
      <div className="container-wide">
        {!(location.pathname === '/' ? brand.showCta : /^\/(start|stores|login|register|forgot-password|reset-password|auth)/.test(location.pathname)) && (
        <div className="pf-footer-cta">
          <div>
            <h2>Ready to sell online?</h2>
            <p>Open your store today. Pay by bank transfer, Easypaisa or JazzCash.</p>
          </div>
          <ButtonLink to="/start" variant="accent" size="lg" iconRight="arrowRight">Start your store</ButtonLink>
        </div>
        )}
        <div className="pf-footer-grid">
          <div className="pf-footer-brand">
            <Logo platform name={brand.name} src={brand.logoUrl} />
            <p>{brand.tagline || brand.footerText}</p>
            <ul className="pf-footer-contact">
              {brand.supportEmail && <li><a href={`mailto:${brand.supportEmail}`}><Icon name="mail" size={16} /> {brand.supportEmail}</a></li>}
              {brand.phone && <li><a href={`tel:${brand.phone.replace(/\s+/g, '')}`}><Icon name="phone" size={16} /> {brand.phone}</a></li>}
              {wa && <li><a href={wa} target="_blank" rel="noreferrer"><Icon name="message" size={16} /> WhatsApp {brand.whatsapp}</a></li>}
            </ul>
            {socials.length > 0 && (
              <div className="pf-socials">
                {socials.map((x) => (
                  <a key={x.label} href={x.href} target="_blank" rel="noreferrer" aria-label={x.label} title={x.label}><Icon name={x.icon} size={18} /></a>
                ))}
              </div>
            )}
          </div>
          <nav aria-label="Product">
            <h3>Product</h3>
            <ul>
              <li><SectionLink id="features">Features</SectionLink></li>
              <li><SectionLink id="how">How it works</SectionLink></li>
              <li><Link to="/pricing">Pricing</Link></li>
              <li><SectionLink id="services">Done-for-you service</SectionLink></li>
              <li><Link to="/start">Create a store</Link></li>
            </ul>
          </nav>
          <nav aria-label="Account">
            <h3>Account</h3>
            <ul>
              {session ? (
                <>
                  <li><Link to="/stores">My stores</Link></li>
                  <li><Link to="/start">New store</Link></li>
                </>
              ) : (
                <>
                  <li><Link to="/login">Sign in</Link></li>
                  <li><Link to="/register">Create account</Link></li>
                </>
              )}
              <li><Link to="/forgot-password">Forgot password</Link></li>
            </ul>
          </nav>
          <nav aria-label="Help and legal">
            <h3>Help</h3>
            <ul>
              {brand.supportEmail && <li><a href={`mailto:${brand.supportEmail}`}>Contact support</a></li>}
              {wa && <li><a href={wa} target="_blank" rel="noreferrer">Chat on WhatsApp</a></li>}
              <li><Link to="/terms">Terms of service</Link></li>
              <li><Link to="/privacy">Privacy policy</Link></li>
            </ul>
          </nav>
        </div>
        <div className="pf-footer-pay" aria-label="Ways to pay for plans">
          <span className="tiny muted">Pay for your plan with</span>
          <span className="pay-badge"><Icon name="card" size={14} /> Bank transfer</span>
          <span className="pay-badge pay-easypaisa">Easypaisa</span>
          <span className="pay-badge pay-jazzcash">JazzCash</span>
          <span className="pay-badge"><Icon name="box" size={14} /> Cash on delivery for your shoppers</span>
        </div>
        <div className="pf-footer-bottom">
          <span>© {year} {brand.name}. All rights reserved.</span>
          <span>{brand.footerText}</span>
        </div>
      </div>
    </footer>
  );
}

function renderLegal(text: string) {
  return text.split(/\n\s*\n/).map((block, i) => {
    const trimmed = block.trim();
    if (trimmed.startsWith('## ')) {
      const [heading, ...rest] = trimmed.split('\n');
      return (
        <div key={i}>
          <h2>{heading.slice(3)}</h2>
          {rest.length > 0 && <p>{rest.join(' ')}</p>}
        </div>
      );
    }
    return <p key={i}>{trimmed}</p>;
  });
}

export function LegalPage({ kind }: { kind: 'terms' | 'privacy' }) {
  const brand = usePlatformBrand();
  const title = kind === 'terms' ? 'Terms of service' : 'Privacy policy';
  const text = (kind === 'terms' ? brand.termsText : brand.privacyText) ?? '';
  return (
    <div className="container section legal-page">
      <Seo title={title} />
      <span className="pf-pill"><Icon name="shield" size={14} /> {brand.name}</span>
      <h1>{title}</h1>
      <div className="legal-body">{renderLegal(text)}</div>
      {brand.supportEmail && <p className="small muted">Questions? Email <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>.</p>}
    </div>
  );
}

function ServicesSection() {
  const { data } = useServiceCatalogue();
  const [pkg, setPkg] = useState<ServicePackage | null>(null);
  if (!data?.show || !data.packages.length) return null;
  return (
    <section className="pf-band pf-services" id="services">
      <div className="container-wide">
        <div className="pf-section-head">
          <span className="eyebrow">Done for you</span>
          <h2 className="h2">{data.title || 'We can run your store for you'}</h2>
          {data.text && <p className="muted">{data.text}</p>}
        </div>
        <ServiceCards packages={data.packages} onChoose={setPkg} />
        <p className="small muted pf-services-note"><Icon name="message" size={14} /> Prefer to talk first? Send a request and we will WhatsApp you. No payment until you agree.</p>
      </div>
      <ServiceRequestModal pkg={pkg} onClose={() => setPkg(null)} />
    </section>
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
                <div className="pf-mock-bar"><span /><span /><span /><em>{storeAddress(slugify(name) || 'tom-fashion')}</em></div>
                <div className="pf-mock-body">
                  <div className="pf-mock-hero"><strong>{name || 'Tom Fashion'}</strong><small>New summer collection</small></div>
                  <div className="pf-mock-grid">{[0, 1, 2, 3].map((i) => <div key={i} className="pf-mock-card"><div /><span /><b /></div>)}</div>
                </div>
              </div>
              <div className="pf-float pf-float-a"><Icon name="check" size={16} /> Payment approved</div>
              <div className="pf-float pf-float-b"><Icon name="box" size={16} /> New order #1042</div>
            </div>
          )}
        </div>
      </section>

      {resolveLanding(brand as unknown as Record<string, unknown>).filter((i) => !i.hidden).map((i) => {
        switch (i.key) {
          case 'features': return brand.features.length > 0 && (
            <section key="features" className="container-wide section" id="features">
          <div className="pf-section-head"><span className="eyebrow">{brand.featuresEyebrow}</span><h2 className="h2">{brand.featuresTitle}</h2></div>
          <Carousel className="pf-features" label="Features">
            {brand.features.map((f, i) => (
              <div className="pf-feature" key={i}>
                <span className="pf-feature-icon"><Icon name={f.icon ?? 'check'} /></span>
                <h3 className="h4">{f.title}</h3>
                <p className="muted small">{f.body}</p>
              </div>
            ))}
          </Carousel>
        </section>
          );
          case 'kits': return <StarterKitsSection key="kits" />;
          case 'compare': return <CompareSection key="compare" />;
          case 'steps': return brand.steps.length > 0 && (
            <section key="steps" className="pf-band" id="how">
          <div className="container-wide">
            <div className="pf-section-head"><span className="eyebrow">{brand.stepsEyebrow}</span><h2 className="h2">{brand.stepsTitle}</h2></div>
            <Carousel as="ol" className="pf-steps" label="How it works">
              {brand.steps.map((step, i) => <li key={i}><strong>{step.title}</strong><span>{step.body}</span></li>)}
            </Carousel>
          </div>
        </section>
          );
          case 'pricing': return (
            <section key="pricing" className="container-wide section" id="pricing">
          <div className="pf-section-head">
            <span className="eyebrow">{brand.pricingEyebrow}</span>
            <h2 className="h2">{brand.pricingTitle}</h2>
            {brand.pricingText && <p className="muted">{brand.pricingText}</p>}
          </div>
          {info.isPending ? <PageLoader /> : info.isError ? <PlansError retry={() => info.refetch()} /> : <PlanCards plans={info.data?.plans ?? []} action={(p) => <ButtonLink to={`/start?plan=${p.id}`} block variant={p.sort === 1 ? 'accent' : 'primary'}>{session ? 'Create store' : 'Get started'}</ButtonLink>} />}
        </section>
          );
          case 'services': return <ServicesSection key="services" />;
          case 'trust': return <TrustSection key="trust" />;
          case 'cta': return (
            <section key="cta" className="container-wide section">
          <div className="pf-cta">
            <div>
              <h2 className="h2">{brand.ctaTitle}</h2>
              {brand.ctaText && <p>{brand.ctaText}</p>}
            </div>
            <ButtonLink to="/start" size="lg" variant="primary" iconRight="arrowRight">{brand.ctaButton}</ButtonLink>
          </div>
        </section>
          );
          default: return null;
        }
      })}
    </>
  );
}

const FAQ = [
  ['How do my customers pay?', 'Cash on delivery, or by sending money to your own bank account, Easypaisa or JazzCash. They upload the receipt and you approve it.'],
  ['How do I pay for my plan?', 'By bank transfer, Easypaisa or JazzCash. Upload the receipt and we open or renew your store once we check it.'],
  ['Can I change plans later?', 'Yes. Pick a new plan from Plan and billing in your dashboard. The new plan starts when the payment is checked.'],
  ['What happens if I do not renew?', 'Your store closes to shoppers, but your products and orders stay saved. Renew and it opens again.'],
];

function PlansError({ retry }: { retry: () => void }) {
  return (
    <Alert kind="warning">
      <span className="cluster" style={{ justifyContent: 'space-between', width: '100%' }}>
        <span>We could not load the plans. Check your internet connection and try again.</span>
        <Button size="sm" variant="outline" icon="refresh" onClick={retry}>Try again</Button>
      </span>
    </Alert>
  );
}

export function PricingPage() {
  const info = usePlatformInfo();
  const { session } = useAuth();
  const plans = info.data?.plans ?? [];
  const table = plans.filter((p) => !isYearly(p));
  const yes = <Icon name="check" size={18} />;
  const rows: [string, (p: Plan) => React.ReactNode][] = [
    ['Price', (p) => (Number(p.price) === 0 ? 'Free' : `${money(p.price, p.currency)} / ${period(p.duration_days)}`)],
    ['Products', (p) => (p.max_products == null ? 'Unlimited' : p.max_products.toLocaleString())],
    ['Team members', (p) => (p.max_staff == null ? 'Unlimited' : p.max_staff === 0 ? 'Just you' : `You + ${p.max_staff}`)],
    ['Your own domain', (p) => (p.custom_domain ? yes : '—')],
    ['Cash on delivery, bank, Easypaisa and JazzCash', () => yes],
    ['Order emails to you and your customers', () => yes],
  ];
  return (
    <>
      <Seo title="Pricing" description="Simple prices for your online store. Start free, no card needed." />
      <section className="container-wide section">
        <div className="pf-section-head">
          <span className="eyebrow">Pricing</span>
          <h1 className="h1">Simple prices. Start free.</h1>
          <p className="muted">No card needed to start. Pay by bank transfer, Easypaisa or JazzCash when you are ready.</p>
        </div>
        {info.isPending ? <PageLoader /> : info.isError ? <PlansError retry={() => info.refetch()} /> : <PlanCards plans={plans} action={(p) => <ButtonLink to={`/start?plan=${p.id}`} block variant={p.sort === 1 ? 'accent' : 'primary'}>{session ? 'Create store' : 'Get started'}</ButtonLink>} />}
      </section>
      {table.length > 1 && (
        <section className="container-wide section">
          <div className="pf-section-head"><h2 className="h2">Compare plans</h2></div>
          <div className="pf-table-wrap">
            <table className="pf-compare-table">
              <thead><tr><th scope="col"><span className="sr-only">Feature</span></th>{table.map((p) => <th key={p.id} scope="col">{p.name}</th>)}</tr></thead>
              <tbody>{rows.map(([label, cell]) => <tr key={label}><th scope="row">{label}</th>{table.map((p) => <td key={p.id}>{cell(p)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </section>
      )}
      <section className="container-wide section">
        <div className="pf-section-head"><h2 className="h2">Questions people ask</h2></div>
        <div className="pf-faq">{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>
    </>
  );
}

function featuredIndex(plans: Plan[]) {
  const paid = plans.map((p, i) => ({ p, i })).filter(({ p }) => Number(p.price) > 0);
  const withDomain = paid.find(({ p }) => p.custom_domain);
  return (withDomain ?? paid[1] ?? paid[0])?.i ?? -1;
}

export function PlanCards({ plans, action, selected, onSelect }: { plans: Plan[]; action?: (p: Plan & { sort: number }) => React.ReactNode; selected?: string; onSelect?: (id: string) => void }) {
  const hasYearly = plans.some(isYearly);
  const selectedPlan = plans.find((p) => p.id === selected);
  const [yearly, setYearly] = useState(Boolean(selectedPlan && isYearly(selectedPlan)));
  useEffect(() => {
    if (selectedPlan && !selectedPlan.is_trial) setYearly(isYearly(selectedPlan));
  }, [selectedPlan?.id]);
  const visible = hasYearly ? plans.filter((p) => p.is_trial || isYearly(p) === yearly) : plans;
  const featured = featuredIndex(visible);
  const switchTo = (next: boolean) => {
    setYearly(next);
    if (!onSelect || !selectedPlan || selectedPlan.is_trial) return;
    const match = plans.find((p) => !p.is_trial && isYearly(p) === next && planBaseName(p.name) === planBaseName(selectedPlan.name));
    if (match) onSelect(match.id);
  };
  return (
    <div className="stack" style={{ '--stack-gap': 'var(--space-5)' } as React.CSSProperties}>
      {hasYearly && (
        <div className="billing-toggle" role="group" aria-label="Billing period">
          <button type="button" aria-pressed={!yearly} onClick={() => switchTo(false)}>Monthly</button>
          <button type="button" aria-pressed={yearly} onClick={() => switchTo(true)}>Yearly <span>2 months free</span></button>
        </div>
      )}
      <Carousel className="pf-plans" label="Plans">
        {visible.map((plan, i) => {
          const saving = yearlySaving(plan, plans);
          return (
            <div
              key={plan.id}
              className="pf-plan"
              data-featured={i === featured}
              data-selected={selected === plan.id}
              role={onSelect ? 'radio' : undefined}
              aria-checked={onSelect ? selected === plan.id : undefined}
              tabIndex={onSelect ? 0 : undefined}
              onClick={() => onSelect?.(plan.id)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect?.(plan.id)}
            >
              {i === featured && <span className="pf-plan-flag">Most popular</span>}
              <h3 className="h4">{planBaseName(plan.name)}</h3>
              <p className="muted small">{plan.description}</p>
              <div className="pf-price">{Number(plan.price) === 0 ? 'Free' : money(plan.price, plan.currency)}<small> {Number(plan.price) === 0 ? `for ${period(plan.duration_days)}` : `/ ${period(plan.duration_days)}`}</small></div>
              {saving && <p className="pf-saving">{money(saving.perMonth, plan.currency)} a month · you save {money(saving.saving, plan.currency)}</p>}
              <ul className="pf-plan-list">
                {(plan.features?.length ? plan.features : [plan.max_products ? `Up to ${plan.max_products} products` : 'Unlimited products', plan.custom_domain ? 'Connect your own domain' : 'Free store address']).map((f) => <li key={f}><Icon name="check" size={16} />{f}</li>)}
              </ul>
              {action?.({ ...plan, sort: i })}
            </div>
          );
        })}
      </Carousel>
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
  const [opening, setOpening] = useState(false);
  const allowance = useQuery({
    queryKey: ['platform', 'allowance'],
    queryFn: () => api<{ count: number; limit: number; remaining: number; unlimited: boolean; trialAvailable: boolean }>('/platform/allowance'),
    enabled: Boolean(session),
  });
  const plans = useMemo(() => (info.data?.plans ?? []).filter((p) => !p.is_trial || allowance.data?.trialAvailable !== false), [info.data, allowance.data]);

  useEffect(() => {
    if (!slugTouched) setSlug(slugify(name));
  }, [name, slugTouched]);
  useEffect(() => {
    if (plans.length && !plans.some((p) => p.id === planId)) setPlanId(plans[0].id);
  }, [plans, planId]);
  useEffect(() => {
    if (slug.length < 3) return setCheck(null);
    const t = setTimeout(() => api<typeof check>('/platform/slug-available', { query: { slug } }).then(setCheck).catch(() => setCheck(null)), 350);
    return () => clearTimeout(t);
  }, [slug]);

  const create = useMutation({
    mutationFn: () => api<OwnedStore & { status: string }>('/platform/stores', { method: 'POST', body: { name, slug, planId, currency } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform', 'my-stores'] });
      queryClient.invalidateQueries({ queryKey: ['platform', 'allowance'] });
      queryClient.invalidateQueries({ queryKey: ['account'] });
    },
    onError: () => setOpening(false),
  });

  const plan = useMemo(() => plans.find((p) => p.id === planId), [plans, planId]);
  const atLimit = Boolean(allowance.data && !allowance.data.unlimited && allowance.data.remaining <= 0);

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
    setOpening(true);
    create.mutate();
  };
  const created = create.data;
  const isPaid = Boolean(created && created.status !== 'active');
  return (
    <section className="container section">
      <Seo title="Create your store" />
      {opening && (
        <StoreOpening
          name={name}
          address={storeAddress(created?.slug ?? slug)}
          done={create.isSuccess}
          paid={isPaid}
          storeUrl={created && !isPaid ? (created.storefrontUrl ?? storefrontUrl(created.slug)) : null}
          onDashboard={() => created && navigate(`/dashboard/${created.slug}/${isPaid ? 'billing' : 'setup'}`)}
        />
      )}
      <form className="pf-start" onSubmit={submit}>
        <div className="stack" style={{ '--stack-gap': 'var(--space-5)' } as React.CSSProperties}>
          <div className="stack" style={{ '--stack-gap': '6px' } as React.CSSProperties}>
            <span className="eyebrow">Step 2 of 3</span>
            <h1 className="h2">Name your store</h1>
          </div>
          <div className="card stack pf-card-pad">
            <TextField label="Store name" required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Tom Fashion" />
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
          {allowance.data && !allowance.data.trialAvailable && <p className="small muted">You have already used your free trial, so only paid plans are shown.</p>}
          {info.isPending ? <PageLoader /> : info.isError ? <PlansError retry={() => info.refetch()} /> : <PlanCards plans={plans} selected={planId} onSelect={setPlanId} />}
        </div>
        <aside className="card pf-card-pad pf-summary stack">
          <h2 className="h4">Summary</h2>
          <div className="summary-row"><span>Store</span><strong>{name || '—'}</strong></div>
          <div className="summary-row"><span>Address</span><span className="small">{storeAddress(slug)}</span></div>
          <div className="summary-row"><span>Plan</span><strong>{plan?.name ?? '—'}</strong></div>
          <div className="summary-row"><span>Price</span><strong>{plan ? (Number(plan.price) === 0 ? 'Free' : money(plan.price, plan.currency)) : '—'}</strong></div>
          {plan && Number(plan.price) > 0 && <p className="tiny muted">Step 3: pay by bank transfer, Easypaisa or JazzCash and upload your receipt. We open your store once the payment is verified.</p>}
          {allowance.data && !allowance.data.unlimited && (
            <p className="tiny muted">Stores on your account: <strong>{allowance.data.count} of {allowance.data.limit}</strong></p>
          )}
          {atLimit && <Alert kind="warning">You have reached your limit of {allowance.data!.limit} {allowance.data!.limit === 1 ? 'store' : 'stores'}. Contact support if you need more.</Alert>}
          {create.error && <Alert kind="danger">{(create.error as Error).message}</Alert>}
          <Button type="submit" variant="accent" block loading={create.isPending} disabled={atLimit || !planId || !name || (check?.slug === slug && !check.available)}>{plan?.is_trial ? 'Start free trial' : 'Create store'}</Button>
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
