import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Seo } from '@/components/Seo';
import { ProductGrid } from '@/components/store/ProductCard';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Breadcrumbs, Pagination } from '@/components/ui/Display';
import { Checkbox } from '@/components/ui/Field';
import { EmptyState, ErrorState } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { Drawer } from '@/components/ui/Overlay';
import { api } from '@/lib/api';
import { money, number } from '@/lib/format';
import { Page, ProductCard } from '@/lib/types';
import { useStore } from '@/providers/StoreProvider';

const SORTS = [
  { value: 'featured', label: 'Featured' },
  { value: 'newest', label: 'Newest' },
  { value: 'bestselling', label: 'Best selling' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'rating', label: 'Top rated' },
];

const FLAGS = [
  { key: 'inStock', label: 'In stock only' },
  { key: 'onSale', label: 'On sale' },
  { key: 'featured', label: 'Featured' },
  { key: 'bestseller', label: 'Best sellers' },
];

function Filters({ params, update }: { params: URLSearchParams; update: (patch: Record<string, string | null>) => void }) {
  const { categoryTree } = useStore();
  const { category } = useParams();
  const [min, setMin] = useState(params.get('minPrice') ?? '');
  const [max, setMax] = useState(params.get('maxPrice') ?? '');
  const qs = (() => {
    const copy = new URLSearchParams(params);
    copy.delete('page');
    const text = copy.toString();
    return text ? `?${text}` : '';
  })();

  const applyPrice = (e: FormEvent) => {
    e.preventDefault();
    update({ minPrice: min || null, maxPrice: max || null });
  };

  return (
    <>
      <div className="filter-group">
        <h3>Category</h3>
        <ul className="filter-links">
          <li>
            <Link to={`/shop${qs}`} className={!category ? 'active' : ''}>All products</Link>
          </li>
          {categoryTree.map((root) => (
            <li key={root.id}>
              <Link to={`/category/${root.slug}${qs}`} className={category === root.slug ? 'active' : ''}>
                {root.name}
              </Link>
              {root.children.length > 0 && (
                <ul className="filter-links sub">
                  {root.children.map((child) => (
                    <li key={child.id}>
                      <Link to={`/category/${child.slug}${qs}`} className={category === child.slug ? 'active' : ''}>
                        {child.name}
                        <span className="muted tiny">{child.product_count}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="filter-group">
        <h3>Refine</h3>
        {FLAGS.map((f) => (
          <Checkbox key={f.key} label={f.label} checked={params.get(f.key) === 'true'} onChange={(e) => update({ [f.key]: e.target.checked ? 'true' : null })} />
        ))}
      </div>
      <form className="filter-group" onSubmit={applyPrice}>
        <h3>Price</h3>
        <div className="price-inputs">
          <input className="input input-sm" type="number" min={0} inputMode="numeric" placeholder="Min" aria-label="Minimum price" value={min} onChange={(e) => setMin(e.target.value)} />
          <input className="input input-sm" type="number" min={0} inputMode="numeric" placeholder="Max" aria-label="Maximum price" value={max} onChange={(e) => setMax(e.target.value)} />
        </div>
        <Button type="submit" variant="outline" size="sm">Apply</Button>
      </form>
    </>
  );
}

export default function Shop({ mode }: { mode: 'all' | 'category' | 'collection' | 'search' }) {
  const { category, collection } = useParams();
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { categories, collections } = useStore();
  const page = Number(params.get('page') ?? 1);
  const q = params.get('q') ?? '';

  const query = {
    q: q || undefined,
    category,
    collection,
    sort: params.get('sort') ?? (q ? undefined : 'featured'),
    page,
    pageSize: 24,
    inStock: params.get('inStock') === 'true',
    onSale: params.get('onSale') === 'true',
    featured: params.get('featured') === 'true',
    bestseller: params.get('bestseller') === 'true',
    minPrice: params.get('minPrice') ?? undefined,
    maxPrice: params.get('maxPrice') ?? undefined,
  };

  const { data, isPending, isError, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ['products', 'list', query],
    queryFn: () => api<Page<ProductCard>>('/catalog/products', { query }),
    placeholderData: keepPreviousData,
  });

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) v === null ? next.delete(k) : next.set(k, v);
    if (!('page' in patch)) next.delete('page');
    setParams(next);
  };

  const cat = categories.find((c) => c.slug === category);
  const parent = cat?.parent_id ? categories.find((c) => c.id === cat.parent_id) : undefined;
  const col = collections.find((c) => c.slug === collection);
  const title = mode === 'search' ? (q ? `Results for “${q}”` : 'Search') : cat?.name ?? col?.title ?? (params.get('onSale') ? 'Sale' : 'Shop all');
  const description = cat?.description ?? col?.description ?? (mode === 'search' ? null : 'Considered essentials in honest materials.');
  const crumbs = [{ label: 'Home', to: '/' }, { label: 'Shop', to: '/shop' }, ...(parent ? [{ label: parent.name, to: `/category/${parent.slug}` }] : []), ...(mode !== 'all' ? [{ label: title }] : [])];

  const activeChips = [
    ...FLAGS.filter((f) => params.get(f.key) === 'true').map((f) => ({ label: f.label, clear: { [f.key]: null } })),
    ...(params.get('minPrice') || params.get('maxPrice') ? [{ label: `${params.get('minPrice') ? money(Number(params.get('minPrice'))) : money(0)} – ${params.get('maxPrice') ? money(Number(params.get('maxPrice'))) : 'any'}`, clear: { minPrice: null, maxPrice: null } }] : []),
  ];

  return (
    <div className="container-wide">
      <Seo title={title} description={description} noindex={mode === 'search'} />
      <header className="page-head">
        <Breadcrumbs items={crumbs} />
        <h1 className="h1">{title}</h1>
        {description && <p className="muted" style={{ maxWidth: '60ch' }}>{description}</p>}
      </header>
      <div className="shop-layout">
        <aside className="shop-sidebar desktop" aria-label="Filters">
          <Filters params={params} update={update} />
        </aside>
        <section aria-live="polite" aria-busy={isPending || isPlaceholderData}>
          <div className="shop-toolbar">
            <div className="cluster">
              <Button variant="outline" size="sm" icon="filter" className="filter-toggle" onClick={() => setFiltersOpen(true)}>
                Filters{activeChips.length ? ` (${activeChips.length})` : ''}
              </Button>
              <span className="small muted">{data ? `${number(data.total)} ${data.total === 1 ? 'product' : 'products'}` : ' '}</span>
            </div>
            <label className="cluster small">
              <span className="muted">Sort by</span>
              <select className="select" value={params.get('sort') ?? (q ? 'relevance' : 'featured')} onChange={(e) => update({ sort: e.target.value })}>
                {q && <option value="relevance">Relevance</option>}
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </label>
          </div>
          {activeChips.length > 0 && (
            <div className="active-filters">
              {activeChips.map((chip) => (
                <button key={chip.label} className="chip" onClick={() => update(chip.clear)}>
                  {chip.label}
                  <Icon name="close" size={14} />
                </button>
              ))}
            </div>
          )}
          {isError ? (
            <ErrorState error={error} retry={refetch} />
          ) : data && data.items.length === 0 ? (
            <EmptyState icon="search" title="No products match" action={<ButtonLink to="/shop" variant="outline">Clear all filters</ButtonLink>}>
              Try removing a filter or searching for something broader.
            </EmptyState>
          ) : (
            <div style={{ opacity: isPlaceholderData ? 0.6 : 1, transition: 'opacity 200ms' }}>
              <ProductGrid products={data?.items} loading={isPending} count={12} priorityCount={4} />
            </div>
          )}
          {data && <Pagination page={data.page} pageCount={data.pageCount} onPage={(p) => update({ page: String(p) })} />}
        </section>
      </div>
      <Drawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filters"
        side="left"
        width={360}
        footer={<Button block onClick={() => setFiltersOpen(false)}>Show {data ? number(data.total) : ''} products</Button>}
      >
        <div className="stack">
          <Filters params={params} update={update} />
        </div>
      </Drawer>
    </div>
  );
}
