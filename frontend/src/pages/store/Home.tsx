import { Carousel } from '../../components/ui/Carousel';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Seo, siteUrl } from '@/components/Seo';
import { ProductGrid } from '@/components/store/ProductCard';
import { ButtonLink } from '@/components/ui/Button';
import { ProductImage } from '@/components/ui/Display';
import { Icon } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { Page, ProductCard } from '@/lib/types';
import { useStore } from '@/providers/StoreProvider';
import { resolveLayout, visibleSections } from '@/lib/homeLayout';

const TILE_SHADES = [0, 18, 34, 10, 26, 42];

function useProducts(key: string, query: Record<string, string | number | boolean>) {
  return useQuery({
    queryKey: ['products', key, query],
    queryFn: () => api<Page<ProductCard>>('/catalog/products', { query }),
    staleTime: 5 * 60_000,
  });
}

function HeroTitle({ text }: { text: string }) {
  const words = text.split(' ');
  if (words.length < 3) return <>{text}</>;
  const last = words.pop();
  return (
    <>
      {words.join(' ')} <em>{last}</em>
    </>
  );
}

function SectionHead({ index, eyebrow, title, link }: { index: string; eyebrow: string; title: string; link?: { to: string; label: string } }) {
  return (
    <div className="section-head">
      <div className="stack" style={{ '--stack-gap': '8px' } as React.CSSProperties} data-index={index}>
        <span className="eyebrow">{eyebrow}</span>
        <h2 className="h2">{title}</h2>
      </div>
      {link && (
        <ButtonLink to={link.to} variant="outline" size="sm" iconRight="arrowRight">
          {link.label}
        </ButtonLink>
      )}
    </div>
  );
}

export default function Home() {
  const { settings, collections, banners, categoryTree } = useStore();
  const home = settings.homepage;
  const featured = useProducts('featured', { pageSize: 8, sort: 'featured' });
  const fresh = useProducts('new', { sort: 'newest', pageSize: 4 });
  const best = useProducts('best', { sort: 'bestselling', pageSize: 4 });
  const heroProducts = featured.data?.items ?? [];
  const [lead, second] = heroProducts;
  const promo = banners.find((b) => b.placement === 'home_promo');
  const sections = visibleSections(resolveLayout(home));
  let index = 0;
  const nextIndex = () => String(++index);
  const marquee = [...(home.values ?? []).map((v) => v.title), ...(settings.store.tagline ? [settings.store.tagline] : [])].filter(Boolean);

  const blocks: Record<string, React.ReactNode> = {
    categories: categoryTree.length > 0 && (
        <section key="categories" className="container-wide" aria-labelledby="categories-title" style={{ paddingTop: 'var(--space-6)' }}>
          <div className="section-head" style={{ marginBottom: 'var(--space-4)' }}>
            <h2 className="h3" id="categories-title">Shop by category</h2>
            <ButtonLink to="/shop" variant="ghost" size="sm" iconRight="arrowRight">See everything</ButtonLink>
          </div>
          <Carousel className="category-tiles" label="Categories">
            {categoryTree.map((cat, i) => (
              <Link key={cat.id} to={`/category/${cat.slug}`} className="category-tile" style={{ '--shade': `${TILE_SHADES[i % TILE_SHADES.length]}%` } as React.CSSProperties}>
                <strong>{cat.name}</strong>
                <span>{cat.children.length ? `${cat.children.length} ${cat.children.length === 1 ? 'type' : 'types'}` : 'Shop now'} <Icon name="arrowRight" size={16} /></span>
              </Link>
            ))}
          </Carousel>
        </section>
    ),
    marquee: marquee.length > 1 && (

        <div key="marquee" className="marquee" aria-hidden="true" style={{ marginTop: 'var(--space-7)' }}>
          <div className="marquee-track">
            {[...Array(3)].flatMap((_, n) => marquee.map((t) => <span key={`${n}-${t}`}>{t}</span>))}
          </div>
        </div>
    ),
    promo: (
      <section key="promo" className="container-wide section">
        <div className="promo-band">
          <div className="stack">
            <span className="eyebrow">{promo ? 'Offer' : 'Your account'}</span>
            <h2 className="h1">{promo?.title ?? `Shop faster at ${settings.store.name}.`}</h2>
            <p style={{ opacity: 0.75, maxWidth: '48ch' }}>{promo?.subtitle ?? 'Create a free account to save your addresses, track every order and check out faster next time.'}</p>
          </div>
          <ButtonLink to={promo?.link_url ?? '/register'} size="lg" iconRight="arrowRight">
            {promo?.cta_label ?? 'Create an account'}
          </ButtonLink>
        </div>
      </section>
    ),
    featured: (
      <section className="section container-wide" key="featured" aria-labelledby="featured-title">
        <SectionHead index={nextIndex()} eyebrow="Handpicked" title="Featured products" link={{ to: '/shop?featured=true', label: 'View all' }} />
        <ProductGrid products={featured.data?.items} loading={featured.isPending} count={8} />
      </section>
    ),
    collections: collections.length > 0 && (
      <section className="section container-wide" key="collections">
        <SectionHead index={nextIndex()} eyebrow="Collections" title="Shop our collections" />
        <div className="collection-tiles">
          {collections.filter((c) => c.is_featured).slice(0, 3).map((c) => (
            <Link key={c.id} to={`/collection/${c.slug}`} className="collection-tile">
              <ProductImage image={c.cover_url ? { url: c.cover_url, alt: c.title } : null} seed={c.slug} title={c.title} ratio="auto" sizes="(min-width: 900px) 33vw, 100vw" />
              <div className="stack" style={{ '--stack-gap': '6px' } as React.CSSProperties}>
                <span className="eyebrow" style={{ color: 'rgb(247 243 236 / 0.7)' }}>{c.product_count} {c.product_count === 1 ? 'product' : 'products'}</span>
                <h3>{c.title}</h3>
                {c.description && <p>{c.description}</p>}
              </div>
            </Link>
          ))}
        </div>
      </section>
    ),
    new: (
      <section className="section container-wide" key="new">
        <SectionHead index={nextIndex()} eyebrow="Just in" title="New arrivals" link={{ to: '/shop?sort=newest', label: 'Shop new' }} />
        <ProductGrid products={fresh.data?.items} loading={fresh.isPending} count={4} carousel />
      </section>
    ),
    bestsellers: (
      <section className="section container-wide" key="bestsellers">
        <SectionHead index={nextIndex()} eyebrow="Popular" title="Best sellers" link={{ to: '/shop?sort=bestselling', label: 'Shop best sellers' }} />
        <ProductGrid products={best.data?.items} loading={best.isPending} count={4} carousel />
      </section>
    ),
    values: home.values?.length > 0 && (
      <section className="section container-wide" key="values">
        <SectionHead index={nextIndex()} eyebrow="Why shop with us" title={`Why ${settings.store.name}`} />
        <div className="values-grid">
          {home.values.map((v) => (
            <div className="value" key={v.title}>
              <h3>{v.title}</h3>
              <p>{v.body}</p>
            </div>
          ))}
        </div>
      </section>
    ),
  };

  return (
    <>
      <Seo
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name: settings.store.name,
          url: siteUrl,
          logo: `${siteUrl}/icon-512.png`,
          slogan: settings.store.tagline,
        }}
      />
      <section className="hero container-wide">
        <div className="hero-grid">
          <div className="hero-copy fade-in">
            {home.heroEyebrow && <span className="eyebrow">{home.heroEyebrow}</span>}
            <h1 className="display">
              <HeroTitle text={home.heroTitle} />
            </h1>
            {home.heroSubtitle && <p className="hero-sub">{home.heroSubtitle}</p>}
            <div className="cluster">
              <ButtonLink to={home.heroCtaLink || '/shop'} size="lg" iconRight="arrowRight">
                {home.heroCtaLabel || 'Shop now'}
              </ButtonLink>
              <ButtonLink to="/about" size="lg" variant="ghost">
                Our story
              </ButtonLink>
            </div>
            {home.values?.length > 0 && (
              <div className="hero-meta">
                {home.values.slice(0, 3).map((v) => (
                  <div key={v.title}><strong>{v.title}</strong></div>
                ))}
              </div>
            )}
          </div>
          <div className="hero-stage" aria-hidden={!lead}>
            <span className="hero-orbit" />
            {lead && (
              <>
                <Link to={`/products/${lead.slug}`} className="hero-card hero-card-a" tabIndex={-1}>
                  <ProductImage image={lead.images[0]} seed={lead.slug} title={lead.title} priority ratio="auto" sizes="(min-width: 860px) 40vw, 90vw" />
                </Link>
                {second && (
                  <Link to={`/products/${second.slug}`} className="hero-card hero-card-b" tabIndex={-1}>
                    <ProductImage image={second.images[0]} seed={second.slug} title={second.title} ratio="auto" sizes="20vw" />
                  </Link>
                )}
                <Link to={`/products/${lead.slug}`} className="hero-tag">
                  <span className="eyebrow">Featured</span>
                  <strong>{lead.title}</strong>
                  <span className="tabular">{money(lead.price)}</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </section>
      {sections.map((key) => blocks[key])}
    </>
  );
}
