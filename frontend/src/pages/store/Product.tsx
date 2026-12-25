import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Seo, siteUrl } from '@/components/Seo';
import { ProductGrid } from '@/components/store/ProductCard';
import { Button } from '@/components/ui/Button';
import { Breadcrumbs, Pagination, Price, ProductImage, QuantityInput, Rating, SaleBadge } from '@/components/ui/Display';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { EmptyState, ErrorState, PageLoader, useToast } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { track } from '@/lib/analytics';
import { api } from '@/lib/api';
import { date } from '@/lib/format';
import { Page, ProductDetail, Variant } from '@/lib/types';
import { useWishlist } from '@/hooks/useWishlist';
import { useAuth } from '@/providers/AuthProvider';
import { useCart } from '@/providers/CartProvider';
import { useStore } from '@/providers/StoreProvider';

interface Review {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  author: string;
  is_verified_purchase: boolean;
  created_at: string;
}

function useVariantSelection(product?: ProductDetail) {
  const [selected, setSelected] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!product) return;
    const first = product.variants.find((v) => v.available) ?? product.variants[0];
    setSelected(first?.options ?? {});
  }, [product]);

  const variant = useMemo<Variant | undefined>(() => {
    if (!product) return undefined;
    if (product.variants.length === 1) return product.variants[0];
    return product.variants.find((v) => Object.entries(v.options).every(([k, val]) => selected[k] === val));
  }, [product, selected]);

  const optionValues = useMemo(() => {
    const names = product?.option_names?.length ? product.option_names : [...new Set(product?.variants.flatMap((v) => Object.keys(v.options)) ?? [])];
    return names.map((name) => ({ name, values: [...new Set(product!.variants.map((v) => v.options[name]).filter(Boolean))] }));
  }, [product]);

  const isAvailable = (name: string, value: string) =>
    product?.variants.some((v) => v.available && v.options[name] === value && Object.entries(selected).every(([k, val]) => k === name || v.options[k] === val)) ?? false;

  return { selected, setOption: (name: string, value: string) => setSelected((s) => ({ ...s, [name]: value })), variant, optionValues, isAvailable };
}

function Gallery({ product }: { product: ProductDetail }) {
  const [index, setIndex] = useState(0);
  const images = product.images.length ? product.images : [null];
  const current = images[index] ?? null;
  return (
    <div className={`gallery${images.length < 2 ? ' gallery-single' : ''}`}>
      {images.length > 1 && (
        <div className="gallery-thumbs" role="tablist" aria-label="Product images">
          {images.map((img, i) => (
            <button key={img?.id ?? i} role="tab" aria-current={i === index} aria-selected={i === index} aria-label={`Image ${i + 1}`} onClick={() => setIndex(i)}>
              <ProductImage image={img} seed={product.slug} title={product.title} sizes="76px" />
            </button>
          ))}
        </div>
      )}
      <div className="gallery-main">
        <ProductImage image={current} seed={product.slug} title={product.title} priority sizes="(min-width: 900px) 55vw, 100vw" />
      </div>
    </div>
  );
}

function ReviewForm({ productId }: { productId: string }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ rating: '5', title: '', body: '' });
  const mine = useQuery({ queryKey: ['account', 'review', productId], queryFn: () => api<{ status: string } | null>(`/catalog/products/${productId}/reviews/mine`) });
  const mutation = useMutation({
    mutationFn: () => api(`/catalog/products/${productId}/reviews`, { method: 'POST', body: { rating: Number(form.rating), title: form.title || undefined, body: form.body || undefined } }),
    onSuccess: () => {
      toast('Thanks! Your review will appear once approved.');
      queryClient.invalidateQueries({ queryKey: ['account', 'review', productId] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  if (mine.data) return <p className="small muted">You reviewed this product. Status: {mine.data.status}.</p>;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };
  return (
    <form className="card stack" onSubmit={submit}>
      <h3 className="h4">Write a review</h3>
      <SelectField label="Rating" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} star${n > 1 ? 's' : ''}` }))} />
      <TextField label="Title" value={form.title} maxLength={120} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      <TextArea label="Review" value={form.body} maxLength={4000} onChange={(e) => setForm({ ...form, body: e.target.value })} />
      <Button type="submit" loading={mutation.isPending}>Submit review</Button>
    </form>
  );
}

function Reviews({ product }: { product: ProductDetail }) {
  const { session } = useAuth();
  const [page, setPage] = useState(1);
  const { data } = useQuery({
    queryKey: ['reviews', product.id, page],
    queryFn: () => api<Page<Review> & { distribution: { rating: number; count: number }[] }>(`/catalog/products/${product.id}/reviews`, { query: { page, pageSize: 5 } }),
  });
  const total = product.rating_count;
  return (
    <section className="section" id="reviews" aria-labelledby="reviews-title">
      <div className="reviews">
        <div className="stack">
          <h2 className="h2" id="reviews-title">Reviews</h2>
          {total > 0 ? (
            <>
              <div className="cluster">
                <span className="stat-value">{product.rating_avg.toFixed(1)}</span>
                <Rating value={product.rating_avg} count={total} />
              </div>
              <div className="distribution">
                {[5, 4, 3, 2, 1].map((r) => {
                  const count = data?.distribution.find((d) => d.rating === r)?.count ?? 0;
                  return (
                    <div className="distribution-row" key={r}>
                      <span>{r}★</span>
                      <span className="distribution-bar"><span style={{ width: `${total ? (count / total) * 100 : 0}%` }} /></span>
                      <span className="muted">{count}</span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="muted">No reviews yet.</p>
          )}
          {session ? <ReviewForm productId={product.id} /> : <p className="small"><Link to={`/login?next=/products/${product.slug}`}>Sign in</Link> to write a review.</p>}
        </div>
        <div>
          {data?.items.length ? (
            data.items.map((r) => (
              <article className="review" key={r.id}>
                <div className="spread">
                  <Rating value={r.rating} />
                  <span className="tiny muted">{date(r.created_at)}</span>
                </div>
                {r.title && <h3 className="h4">{r.title}</h3>}
                {r.body && <p className="muted">{r.body}</p>}
                <span className="tiny">
                  {r.author}
                  {r.is_verified_purchase && <span className="badge badge-success" style={{ marginLeft: 8 }}>Verified purchase</span>}
                </span>
              </article>
            ))
          ) : (
            <EmptyState icon="star" title="Be the first to review">Bought this? Tell other shoppers what you think.</EmptyState>
          )}
          {data && <Pagination page={data.page} pageCount={data.pageCount} onPage={setPage} />}
        </div>
      </div>
    </section>
  );
}

export default function Product() {
  const { slug } = useParams();
  const { settings } = useStore();
  const { add, pending } = useCart();
  const wishlist = useWishlist();
  const [quantity, setQuantity] = useState(1);
  const [showBar, setShowBar] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);

  const { data: product, isPending, isError, error, refetch } = useQuery({
    queryKey: ['product', slug],
    queryFn: () => api<ProductDetail>(`/catalog/products/${slug}`),
  });
  const { selected, setOption, variant, optionValues, isAvailable } = useVariantSelection(product);

  useEffect(() => {
    if (product) track('product_view', product.id);
    setQuantity(1);
  }, [product]);

  useEffect(() => {
    const node = actionsRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setShowBar(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    observer.observe(node);
    return () => observer.disconnect();
  }, [product]);

  if (isPending) return <PageLoader />;
  if (isError) return <div className="container section"><ErrorState error={error} retry={refetch} /></div>;

  const price = variant?.price ?? product.price;
  const compareAt = variant?.compare_at_price ?? product.compare_at_price;
  const canBuy = Boolean(variant?.available);
  const saved = wishlist.has(product.id);
  const crumbs = [
    { label: 'Home', to: '/' },
    ...(product.parent_category ? [{ label: product.parent_category.name, to: `/category/${product.parent_category.slug}` }] : []),
    ...(product.category ? [{ label: product.category.name, to: `/category/${product.category.slug}` }] : []),
    { label: product.title },
  ];
  const buy = () => variant && add(variant.id, quantity, product.id);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    description: product.seo_description || product.description.slice(0, 300),
    sku: variant?.sku,
    brand: product.brand ? { '@type': 'Brand', name: product.brand } : undefined,
    image: product.images.map((i) => i.url),
    url: `${siteUrl}/products/${product.slug}`,
    aggregateRating: product.rating_count ? { '@type': 'AggregateRating', ratingValue: product.rating_avg, reviewCount: product.rating_count } : undefined,
    offers: product.variants.map((v) => ({
      '@type': 'Offer',
      sku: v.sku,
      price: v.price.toFixed(2),
      priceCurrency: settings.store.currency,
      availability: v.available ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      url: `${siteUrl}/products/${product.slug}`,
    })),
  };

  return (
    <div className="container-wide">
      <Seo title={product.seo_title || product.title} description={product.seo_description || product.description} image={product.images[0]?.url} type="product" jsonLd={jsonLd} />
      <div className="page-head" style={{ paddingBottom: 0 }}>
        <Breadcrumbs items={crumbs} />
      </div>
      <div className="pdp">
        <Gallery product={product} />
        <div className="pdp-info">
          <div className="stack" style={{ '--stack-gap': '12px' } as React.CSSProperties}>
            {product.brand && <span className="eyebrow">{product.brand}</span>}
            <h1 className="pdp-title">{product.title}</h1>
            <div className="cluster">
              <span className="pdp-price"><Price price={price} compareAt={compareAt} /></span>
              <SaleBadge price={price} compareAt={compareAt} />
            </div>
            {product.rating_count > 0 && (
              <a href="#reviews" className="cluster small" style={{ textDecoration: 'none' }}>
                <Rating value={product.rating_avg} count={product.rating_count} />
              </a>
            )}
          </div>

          {optionValues.filter((o) => o.values.length > 0 && product.variants.length > 1).map((option) => (
            <div className="option-group" key={option.name}>
              <fieldset>
                <legend>
                  {option.name}: <span className="muted" style={{ fontWeight: 400 }}>{selected[option.name]}</span>
                </legend>
                <div className="cluster" style={{ '--cluster-gap': '8px' } as React.CSSProperties}>
                  {option.values.map((value) => (
                    <button key={value} type="button" className="chip" aria-pressed={selected[option.name] === value} onClick={() => setOption(option.name, value)} data-unavailable={!isAvailable(option.name, value) || undefined} style={!isAvailable(option.name, value) ? { opacity: 0.45 } : undefined}>
                      {value}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          ))}

          <div className="pdp-actions" ref={actionsRef}>
            <QuantityInput value={quantity} max={Math.max(1, variant?.max_quantity ?? 1)} onChange={setQuantity} disabled={!canBuy} />
            <Button variant="accent" size="lg" onClick={buy} disabled={!canBuy} loading={pending} icon="bag">
              {!variant ? 'Unavailable' : canBuy ? 'Add to bag' : 'Sold out'}
            </Button>
            <Button className="wish-btn" variant="outline" size="lg" iconOnly icon="heart" aria-pressed={saved} aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'} onClick={() => wishlist.toggle(product.id)} style={saved ? { color: 'var(--ember)' } : undefined} />
          </div>
          {variant && canBuy && variant.max_quantity <= 5 && <span className="small" style={{ color: 'var(--warning)', fontWeight: 600 }}>Only {variant.max_quantity} left in stock</span>}

          <div className="pdp-perks">
            {(settings.homepage.values?.length ? settings.homepage.values.slice(0, 3) : [{ title: 'Delivered to your door', body: '' }, { title: 'Easy returns', body: '' }, { title: 'Secure checkout', body: '' }]).map((v, i) => (
              <div key={v.title}><Icon name={(['truck', 'refresh', 'shield'] as const)[i]} /> <span><strong>{v.title}</strong>{v.body ? ` · ${v.body}` : ''}</span></div>
            ))}
          </div>

          <div className="accordion">
            <details open>
              <summary>Description <Icon name="chevronDown" size={18} /></summary>
              <div className="accordion-body">{product.description}</div>
            </details>
            <details>
              <summary>Shipping & returns <Icon name="chevronDown" size={18} /></summary>
              <div className="accordion-body">
                {settings.policies.shipping?.body.split('\n')[0]} <Link to="/policies/shipping">Shipping policy</Link> · <Link to="/policies/returns">Returns</Link>
              </div>
            </details>
            {variant && (
              <details>
                <summary>Details <Icon name="chevronDown" size={18} /></summary>
                <div className="accordion-body">
                  SKU <span className="mono">{variant.sku}</span>
                  {product.tags.length > 0 && <>{'\n'}Tags: {product.tags.join(', ')}</>}
                </div>
              </details>
            )}
          </div>
        </div>
      </div>

      <Reviews product={product} />

      {product.related.length > 0 && (
        <section className="section" aria-labelledby="related-title">
          <div className="section-head">
            <h2 className="h2" id="related-title">You may also like</h2>
          </div>
          <ProductGrid products={product.related.slice(0, 8)} carousel />
        </section>
      )}

      <div className="mobile-buy-bar" data-visible={showBar} aria-hidden={!showBar}>
        <div className="stack" style={{ '--stack-gap': '0' } as React.CSSProperties}>
          <span className="small truncate" style={{ fontWeight: 600, maxWidth: '45vw' }}>{product.title}</span>
          <Price price={price} compareAt={compareAt} />
        </div>
        <Button variant="accent" onClick={buy} disabled={!canBuy} loading={pending} tabIndex={showBar ? 0 : -1}>
          {canBuy ? 'Add to bag' : 'Sold out'}
        </Button>
      </div>
    </div>
  );
}
