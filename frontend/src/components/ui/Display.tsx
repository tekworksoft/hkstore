import { PLATFORM_NAME } from '@/lib/tenant';
import { useId } from 'react';
import { Link } from 'react-router';
import { hashHue, money, percentOff } from '@/lib/format';
import { Icon } from './Icon';

export function Price({ price, compareAt, from, currency }: { price: number; compareAt?: number | null; from?: boolean; currency?: string }) {
  const onSale = Boolean(compareAt && compareAt > price);
  return (
    <span className="price">
      <span className={onSale ? 'price-sale' : undefined}>
        {from && <span className="muted small">From </span>}
        {money(price, currency)}
      </span>
      {onSale && (
        <>
          <span className="sr-only">Was</span>
          <span className="price-was">{money(compareAt!, currency)}</span>
        </>
      )}
    </span>
  );
}

export function SaleBadge({ price, compareAt }: { price: number; compareAt?: number | null }) {
  const off = percentOff(price, compareAt);
  return off ? <span className="badge badge-accent">−{off}%</span> : null;
}

export function Rating({ value, count, size = 14 }: { value: number; count?: number; size?: number }) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <span className="rating" aria-label={`Rated ${value.toFixed(1)} out of 5${count !== undefined ? ` from ${count} reviews` : ''}`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name="star" size={size} filled={n <= rounded} strokeWidth={1.3} style={{ opacity: n <= rounded + 0.5 ? 1 : 0.35 }} />
      ))}
      {count !== undefined && <span className="rating-count">({count})</span>}
    </span>
  );
}

export function srcSet(url: string) {
  if (/\.webp$/.test(url) && /(product-media|store-media)/.test(url)) return `${url.replace(/\.webp$/, '-640.webp')} 640w, ${url} 1600w`;
  return undefined;
}

export function ProductArt({ seed, title, className, ratio = '4 / 5' }: { seed: string; title: string; className?: string; ratio?: string }) {
  const hue = hashHue(seed);
  const initial = title.trim().charAt(0).toUpperCase();
  const words = title.split(' ').slice(0, 3).join(' ');
  return (
    <div className={['product-art', className].filter(Boolean).join(' ')} style={{ aspectRatio: ratio, '--art-h': hue } as React.CSSProperties} role="img" aria-label={title}>
      <span className="product-art-ring" />
      <span className="product-art-initial">{initial}</span>
      <span className="product-art-label">{words}</span>
    </div>
  );
}

export function ProductImage({ image, seed, title, sizes = '(min-width: 1200px) 25vw, (min-width: 700px) 33vw, 50vw', priority, ratio = '4 / 5', className }: {
  image?: { url: string; alt?: string | null; width?: number | null; height?: number | null } | null;
  seed: string;
  title: string;
  sizes?: string;
  priority?: boolean;
  ratio?: string;
  className?: string;
}) {
  if (!image?.url) return <ProductArt seed={seed} title={title} ratio={ratio} className={className} />;
  return (
    <img
      className={['product-img', className].filter(Boolean).join(' ')}
      src={image.url}
      srcSet={srcSet(image.url)}
      sizes={sizes}
      alt={image.alt || title}
      width={image.width ?? 1200}
      height={image.height ?? 1500}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      style={{ aspectRatio: ratio }}
    />
  );
}

export function Breadcrumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="breadcrumbs">
      <ol>
        {items.map((item, i) => (
          <li key={i}>
            {item.to && i < items.length - 1 ? <Link to={item.to}>{item.label}</Link> : <span aria-current={i === items.length - 1 ? 'page' : undefined}>{item.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function QuantityInput({ value, onChange, min = 1, max = 99, label = 'Quantity', disabled }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label?: string; disabled?: boolean }) {
  return (
    <div className="qty" role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={disabled || value <= min} aria-label="Decrease quantity">
        <Icon name="minus" size={16} />
      </button>
      <output aria-live="polite">{value}</output>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={disabled || value >= max} aria-label="Increase quantity">
        <Icon name="plus" size={16} />
      </button>
    </div>
  );
}

export function Pagination({ page, pageCount, onPage }: { page: number; pageCount: number; onPage: (page: number) => void }) {
  if (pageCount <= 1) return null;
  const pages = Array.from({ length: pageCount }, (_, i) => i + 1).filter((p) => p === 1 || p === pageCount || Math.abs(p - page) <= 1);
  return (
    <nav className="pagination" aria-label="Pagination">
      <button className="btn btn-outline btn-sm btn-icon" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page">
        <Icon name="chevronLeft" size={16} />
      </button>
      {pages.map((p, i) => (
        <span key={p} className="cluster" style={{ '--cluster-gap': '8px' } as React.CSSProperties}>
          {i > 0 && p - pages[i - 1] > 1 && <span className="muted">…</span>}
          <button className="btn btn-outline btn-sm btn-icon" aria-current={p === page ? 'page' : undefined} onClick={() => onPage(p)}>
            {p}
          </button>
        </span>
      ))}
      <button className="btn btn-outline btn-sm btn-icon" onClick={() => onPage(page + 1)} disabled={page >= pageCount} aria-label="Next page">
        <Icon name="chevronRight" size={16} />
      </button>
    </nav>
  );
}

const SHOP_AWNING = 'M8 8h16l1.5 5.2a2.375 2.375 0 0 1-4.75 0 2.375 2.375 0 0 1-4.75 0 2.375 2.375 0 0 1-4.75 0 2.375 2.375 0 0 1-4.75 0z';

export function Logo({ className, compact, name = PLATFORM_NAME, src, platform }: { className?: string; compact?: boolean; name?: string; src?: string | null; platform?: boolean }) {
  const gradientId = useId();
  if (src) {
    return (
      <span className={['logo', className].filter(Boolean).join(' ')}>
        <img className="logo-image" src={src} alt={name} height={36} />
      </span>
    );
  }
  return (
    <span className={['logo', className].filter(Boolean).join(' ')}>
      <svg className="logo-mark" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--ember, #6d3bff)' }} />
            <stop offset="1" style={{ stopColor: 'var(--pink, #ff3d8b)' }} />
          </linearGradient>
        </defs>
        <rect x="1" y="1" width="30" height="30" rx="10" fill={`url(#${gradientId})`} />
        {platform || name === PLATFORM_NAME ? (
          <g fill="#fff">
            <path d={SHOP_AWNING} />
            <path d="M8.6 16.4v7.6h14.8v-7.6" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
            <rect x="14" y="19" width="4" height="5" rx="1" />
          </g>
        ) : (
          <text x="16" y="21.5" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff" fontFamily="inherit">{name.trim().charAt(0).toUpperCase() || 'S'}</text>
        )}
      </svg>
      {!compact && <span className="logo-word">{name}</span>}
    </span>
  );
}
