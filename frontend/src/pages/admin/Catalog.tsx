import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useStore } from '@/providers/StoreProvider';
import { ChangeEvent, DragEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Button, ButtonLink } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { ProductImage } from '@/components/ui/Display';
import { Checkbox, SelectField, TextField } from '@/components/ui/Field';
import { Alert, EmptyState, ErrorState, PageLoader, useToast } from '@/components/ui/Feedback';
import { FieldDef, FormFields, FormValues } from '@/components/ui/FormFields';
import { Icon } from '@/components/ui/Icon';
import { ConfirmDialog, Modal } from '@/components/ui/Overlay';
import { api, downloadFile } from '@/lib/api';
import { dateTime, money, number } from '@/lib/format';
import { AdminPageHead, FilterSelect, SearchInput, statusOptions, useAdminList, useAdminMutation, useListParams, useOptions } from './shared';
import { ImageUrlAdder } from '@/components/ui/ImageUrl';
import { QuickAddProduct, QuickCell } from './QuickProduct';

interface ProductRow {
  id: string;
  title: string;
  slug: string;
  status: string;
  price: number;
  compare_at_price: number | null;
  is_featured: boolean;
  is_bestseller: boolean;
  sales_count: number;
  updated_at: string;
  category_name: string | null;
  image: string | null;
  stock: number;
  variant_count: number;
}

const BULK_ACTIONS = [
  { value: 'activate', label: 'Set active' },
  { value: 'draft', label: 'Set draft' },
  { value: 'archive', label: 'Archive' },
  { value: 'feature', label: 'Mark featured' },
  { value: 'unfeature', label: 'Remove featured' },
  { value: 'bestseller', label: 'Mark best seller' },
  { value: 'unbestseller', label: 'Remove best seller' },
  { value: 'add_collection', label: 'Add to collection…' },
  { value: 'remove_collection', label: 'Remove from collection…' },
  { value: 'set_category', label: 'Move to category…' },
  { value: 'delete', label: 'Delete' },
];

const CSV_TEMPLATE = [
  'handle,title,price,compare_at_price,category,brand,status,tags,description,variant_sku,variant_title,variant_options,variant_price,variant_stock',
  'basmati-rice,Basmati Rice,1150,1300,Rice,Guard,active,rice|basmati,Long-grain aged basmati rice.,RICE-BAS-1KG,1 kg,Size=1 kg,1150,40',
  'basmati-rice,Basmati Rice,1150,1300,Rice,Guard,active,rice|basmati,Long-grain aged basmati rice.,RICE-BAS-5KG,5 kg,Size=5 kg,5400,25',
  'cooking-oil-1l,Cooking Oil 1 Litre,620,,Oil and ghee,Dalda,active,oil,Fortified cooking oil.,OIL-DAL-1L,,,,60',
  'black-tea,Black Tea,450,,Tea and beverages,Tapal,draft,tea|chai,Strong black tea.,TEA-TAP-190G,190 g,Weight=190 g,450,50',
].join('\n');

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([CSV_TEMPLATE], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'products-template.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<{ created: number; updated: number; errors: string[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const submit = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const body = new FormData();
      body.append('file', file);
      setResult(await api('/admin/products/import', { method: 'POST', body }));
      queryClient.invalidateQueries({ queryKey: ['admin', '/admin/products'] });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Modal open={open} onClose={() => { onClose(); setResult(null); setFile(null); }} title="Import products" footer={!result && <Button onClick={submit} loading={loading} disabled={!file} icon="upload">Import</Button>}>
      {result ? (
        <div className="stack">
          <Alert kind={result.errors.length ? 'warning' : 'success'}>Created {result.created}, updated {result.updated}{result.errors.length ? `, ${result.errors.length} rows failed` : ''}.</Alert>
          {result.errors.length > 0 && <ul className="small">{result.errors.slice(0, 20).map((e) => <li key={e}>{e}</li>)}</ul>}
        </div>
      ) : (
        <div className="stack">
          <ol className="import-steps small">
            <li><button type="button" className="link-btn" onClick={downloadTemplate}>Download the template</button> and open it in Excel or Google Sheets.</li>
            <li>Add one row per product. For sizes or colours, add one row per option with the same <span className="mono">handle</span>.</li>
            <li>Save as CSV and upload it here. Categories that do not exist yet are created for you.</li>
          </ol>
          <details className="small muted">
            <summary>All columns</summary>
            <p>Required: <span className="mono">handle, title, price</span>. Optional: status (draft or active), category (name), brand, compare_at_price, tags (separate with |), featured, bestseller, description, variant_sku, variant_title, variant_options (Size=M;Colour=Black), variant_price, variant_stock. Rows are matched by handle and SKU, so you can export, edit and import again safely.</p>
          </details>
          <input type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="input" style={{ paddingTop: 10 }} />
          {error && <Alert kind="danger">{error}</Alert>}
        </div>
      )}
    </Modal>
  );
}

export function Products() {
  const list = useListParams();
  const navigate = useNavigate();
  const { data, isPending } = useAdminList<ProductRow>('/admin/products', list.query);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [action, setAction] = useState('');
  const [target, setTarget] = useState('');
  const [importing, setImporting] = useState(() => new URLSearchParams(window.location.search).get('import') === '1');
  const [quickAdd, setQuickAdd] = useState(() => new URLSearchParams(window.location.search).get('quick') === '1');
  const queryClientQuick = useQueryClient();
  const toastQuick = useToast();
  const quick = async (id: string, body: { price?: number; stock?: number; status?: string }) => {
    try {
      await api(`/admin/products/${id}/quick`, { method: 'PATCH', body });
      queryClientQuick.invalidateQueries({ queryKey: ['admin', '/admin/products'] });
      toastQuick(body.status ? `Status changed to ${body.status}` : body.price !== undefined ? 'Price updated' : 'Stock updated');
    } catch (e) {
      toastQuick((e as Error).message, 'error');
    }
  };
  const [confirmDelete, setConfirmDelete] = useState(false);
  const categories = useOptions('/admin/categories');
  const collections = useOptions('/admin/collections', 'title');
  const bulk = useAdminMutation<void, { affected: number }>(() => ({ path: '/admin/products/bulk', method: 'POST', body: { ids: [...selected], action, targetId: target || undefined } }), {
    success: (r) => `Updated ${r.affected} products`,
    invalidate: ['/admin/products'],
    onSuccess: () => {
      setSelected(new Set());
      setAction('');
      setTarget('');
      setConfirmDelete(false);
    },
  });
  const needsTarget = ['add_collection', 'remove_collection', 'set_category'].includes(action);
  const targetOptions = action === 'set_category' ? categories : collections;

  return (
    <>
      <AdminPageHead
        title="Products"
        description={data ? `${number(data.total)} products` : undefined}
        actions={
          <>
            <Button variant="outline" icon="download" onClick={() => downloadFile('/admin/products/export', 'products.csv')}>Export</Button>
            <Button variant="outline" icon="upload" onClick={() => setImporting(true)}>Import</Button>
            <ButtonLink variant="outline" icon="list" to="/admin/products/bulk">Add many</ButtonLink>
            <Button variant="outline" icon="sparkle" onClick={() => setQuickAdd(true)}>Quick add</Button>
            <ButtonLink to="/admin/products/new" icon="plus">Add product</ButtonLink>
          </>
        }
      />
      <div className="admin-toolbar">
        <SearchInput value={list.get('q')} onChange={(q) => list.set({ q })} placeholder="Search title, handle or SKU" />
        <FilterSelect label="Status" value={list.get('status')} options={statusOptions(['active', 'draft', 'archived'])} onChange={(status) => list.set({ status })} />
        <FilterSelect label="Category" value={list.get('categoryId')} options={categories} onChange={(categoryId) => list.set({ categoryId })} />
        <FilterSelect label="Collection" value={list.get('collectionId')} options={collections} onChange={(collectionId) => list.set({ collectionId })} />
      </div>
      {selected.size > 0 && (
        <div className="bulk-bar" role="region" aria-label="Bulk actions">
          <strong>{selected.size} selected</strong>
          <select className="select" value={action} onChange={(e) => { setAction(e.target.value); setTarget(''); }} aria-label="Bulk action">
            <option value="">Choose action</option>
            {BULK_ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
          {needsTarget && (
            <select className="select" value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Target">
              <option value="">Select…</option>
              {targetOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          )}
          <Button size="sm" disabled={!action || (needsTarget && !target)} loading={bulk.isPending} onClick={() => (action === 'delete' ? setConfirmDelete(true) : bulk.mutate())}>Apply</Button>
          <Button size="sm" variant="outline" icon="grid" onClick={() => navigate(`/admin/products/labels?ids=${[...selected].join(',')}`)}>Print labels</Button>
          <Button size="sm" onClick={() => setSelected(new Set())}>Clear</Button>
        </div>
      )}
      <DataTable
        pageInfo={data}
        list={list}
        rows={data?.items}
        loading={isPending}
        rowKey={(r) => r.id}
        selected={selected}
        onSelect={setSelected}
        sort={list.sort}
        onSort={list.toggleSort}
        onRowClick={(r) => navigate(`/admin/products/${r.id}`)}
        columns={[
          {
            key: 'title', header: 'Product', primary: true, sortKey: 'title',
            render: (r) => (
              <span className="cluster" style={{ flexWrap: 'nowrap' }}>
                <span style={{ width: 40, flex: 'none', borderRadius: 8, overflow: 'hidden' }}><ProductImage image={r.image ? { url: r.image, alt: r.title } : null} seed={r.slug} title={r.title} sizes="40px" /></span>
                <span style={{ minWidth: 0 }}>
                  <Link to={`/admin/products/${r.id}`} style={{ fontWeight: 700, textDecoration: 'none' }}>{r.title}</Link>
                  <span className="tiny muted" style={{ display: 'block' }}>{r.variant_count} variant{r.variant_count === 1 ? '' : 's'}{r.is_featured ? ' · Featured' : ''}{r.is_bestseller ? ' · Best seller' : ''}</span>
                </span>
              </span>
            ),
          },
          {
            key: 'status', header: 'Status', sortKey: 'status',
            render: (r) => (
              <select className={`select select-sm quick-status is-${r.status}`} aria-label={`Status of ${r.title}`} value={r.status} onChange={(e) => quick(r.id, { status: e.target.value })}>
                <option value="active">Active</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            ),
          },
          { key: 'category_name', header: 'Category', render: (r) => r.category_name ?? '—' },
          { key: 'stock', header: 'Stock', align: 'right', render: (r) => <span className={r.stock === 0 ? 'quick-out' : undefined}><QuickCell title="Stock" value={r.stock} format={(v) => number(v)} disabled={r.variant_count > 1 ? `${r.variant_count} sizes or colours: change stock in the product editor or on Inventory` : undefined} onSave={(stock) => quick(r.id, { stock })} /></span> },
          { key: 'price', header: 'Price', align: 'right', sortKey: 'price', render: (r) => <QuickCell title="Price" value={r.price} format={(v) => money(v)} onSave={(price) => quick(r.id, { price })} /> },
          { key: 'sales_count', header: 'Sold', align: 'right', sortKey: 'sales', render: (r) => number(r.sales_count) },
        ]}
        empty={<EmptyState icon="tag" title="No products found" action={<ButtonLink to="/admin/products/new" icon="plus">Add product</ButtonLink>}>Adjust the filters or add your first product.</EmptyState>}
      />
      <ImportDialog open={importing} onClose={() => setImporting(false)} />
      <QuickAddProduct open={quickAdd} onClose={() => setQuickAdd(false)} />
      <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={() => bulk.mutate()} title={`Delete ${selected.size} products?`} message="Products that appear in past orders are archived instead of deleted to keep order history intact." confirmLabel="Delete" danger loading={bulk.isPending} />
    </>
  );
}

interface VariantForm {
  id?: string;
  sku: string;
  title?: string;
  options: Record<string, string>;
  price: number | null;
  compareAtPrice: number | null;
  costPrice?: number | null;
  barcode?: string | null;
  stock: number;
  lowStockThreshold: number;
  isActive: boolean;
}

interface ProductImageRow {
  id: string;
  url: string;
  alt: string | null;
  sort_order: number;
}

const PRODUCT_FIELDS = (categories: { value: string; label: string }[]): FieldDef[] => [
  { name: 'title', label: 'Title', required: true, span: true },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'price', label: 'Price', type: 'money', required: true },
  { name: 'compareAtPrice', label: 'Compare-at price', type: 'money', nullable: true, hint: 'Shows a sale price when higher than the price.' },
  { name: 'brand', label: 'Brand' },
  { name: 'categoryId', label: 'Category', type: 'select', options: categories, nullable: true, placeholder: 'Uncategorised' },
  { name: 'tags', label: 'Tags', type: 'tags', span: true },
];

const SEO_FIELDS: FieldDef[] = [
  { name: 'slug', label: 'URL handle', hint: 'Used in /products/handle' },
  { name: 'seoTitle', label: 'SEO title', hint: 'Up to 70 characters.' },
  { name: 'seoDescription', label: 'SEO description', type: 'textarea' },
];

function ProfitCard({ price, variants, onCost }: { price: number; variants: VariantForm[]; onCost: (cost: number | null) => void }) {
  const costs = variants.map((v) => v.costPrice).filter((c): c is number => c !== null && c !== undefined);
  const same = costs.length === variants.length && costs.every((c) => c === costs[0]);
  const shared = same ? costs[0]! : costs.length === 0 ? null : undefined;
  const rows = variants
    .filter((v) => v.costPrice !== null && v.costPrice !== undefined)
    .map((v) => {
      const sell = v.price ?? price;
      const profit = sell - (v.costPrice as number);
      return { sell, profit, margin: sell > 0 ? Math.round((profit / sell) * 100) : null };
    });
  const low = rows.length ? rows.reduce((a, b) => (b.profit < a.profit ? b : a)) : null;
  const high = rows.length ? rows.reduce((a, b) => (b.profit > a.profit ? b : a)) : null;
  const tone = low && low.profit < 0 ? 'loss' : low && low.margin !== null && low.margin < 15 ? 'thin' : 'ok';
  return (
    <div className="card profit-card">
      <div className="spread"><h2 className="card-title" style={{ margin: 0 }}>Cost and profit</h2><span className="badge"><Icon name="lock" size={12} />Only you see this</span></div>
      <div className="profit-grid">
        {shared === undefined ? (
          <p className="small muted">Each variant has its own cost. Edit them in the variants table below.</p>
        ) : (
          <TextField label="Cost per item" type="number" min={0} step={0.01} placeholder="What you pay for one" value={shared ?? ''} onChange={(e) => onCost(e.target.value === '' ? null : Number(e.target.value))} hint={variants.length > 1 ? 'Applies to every variant. Set different costs in the table below.' : undefined} />
        )}
        <div className="profit-out" data-tone={rows.length ? tone : undefined}>
          {rows.length && low && high ? (
            <>
              <span className="tiny muted">Profit per sale</span>
              <strong>{low.profit === high.profit ? money(low.profit) : `${money(low.profit)} – ${money(high.profit)}`}</strong>
              <span className="small">{low.margin === null ? '' : low.margin === high.margin ? `${low.margin}% margin` : `${low.margin}% – ${high!.margin}% margin`}{tone === 'loss' ? ' · you lose money at this price' : tone === 'thin' ? ' · thin margin' : ''}</span>
            </>
          ) : <span className="small muted">Add what one item costs you to see your profit on each sale.</span>}
        </div>
      </div>
    </div>
  );
}

function GooglePreview({ values }: { values: Record<string, any> }) {
  const { settings } = useStore();
  const storeName = settings.store.name || 'Your store';
  const title = String(values.seoTitle || values.title || 'Product title');
  const plain = String(values.seoDescription || values.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const description = plain || 'Add a description so shoppers know what they are buying.';
  const slug = String(values.slug || String(values.title || 'product').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'product');
  const host = typeof window === 'undefined' ? '' : window.location.host;
  const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
  return (
    <div className="gpreview" aria-label="Google preview">
      <span className="tiny muted">How it may look on Google</span>
      <div className="gpreview-site"><span className="gpreview-fav">{storeName.slice(0, 1).toUpperCase()}</span><span><strong>{storeName}</strong><br /><span className="tiny">{host} › products › {slug}</span></span></div>
      <div className="gpreview-title">{cut(title, 60)}{title.length > 60 && <span className="tiny" style={{ color: '#b45309', marginLeft: 6 }}>(too long)</span>}</div>
      <p className="gpreview-desc">{cut(description, 158)}</p>
    </div>
  );
}

function cartesian(options: { name: string; values: string[] }[]) {
  const usable = options.filter((o) => o.name && o.values.length);
  if (!usable.length) return [{}];
  return usable.reduce<Record<string, string>[]>((acc, o) => acc.flatMap((combo) => o.values.map((v) => ({ ...combo, [o.name]: v }))), [{}]);
}

function ImageManager({ productId, images, onChange }: { productId: string; images: ProductImageRow[]; onChange: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState(0);
  const toast = useToast();
  const upload = async (files: FileList | File[]) => {
    const list = [...files].filter((f) => f.type.startsWith('image/'));
    setUploading(list.length);
    for (const file of list) {
      try {
        const body = new FormData();
        body.append('file', file);
        await api(`/admin/products/${productId}/images`, { method: 'POST', body });
      } catch (e) {
        toast(`${file.name}: ${(e as Error).message}`, 'error');
      }
      setUploading((n) => n - 1);
    }
    onChange();
  };
  const move = async (index: number, dir: -1 | 1) => {
    const ids = images.map((i) => i.id);
    const [item] = ids.splice(index, 1);
    ids.splice(index + dir, 0, item);
    await api(`/admin/products/${productId}/images/order`, { method: 'PUT', body: { ids } });
    onChange();
  };
  const remove = async (id: string) => {
    await api(`/admin/products/${productId}/images/${id}`, { method: 'DELETE' });
    onChange();
  };
  return (
    <div className="image-grid">
      {images.map((img, i) => (
        <div className="image-tile" key={img.id}>
          <img src={img.url.replace(/\.webp$/, '-640.webp')} alt={img.alt ?? ''} loading="lazy" onError={(e) => ((e.target as HTMLImageElement).src = img.url)} />
          {i === 0 && <span className="badge badge-ink">Cover</span>}
          <div className="image-tile-actions">
            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move earlier"><Icon name="chevronLeft" size={14} /></button>
            <button type="button" onClick={() => remove(img.id)} aria-label="Remove image"><Icon name="trash" size={14} /></button>
            <button type="button" onClick={() => move(i, 1)} disabled={i === images.length - 1} aria-label="Move later"><Icon name="chevronRight" size={14} /></button>
          </div>
        </div>
      ))}
      <button
        type="button"
        className="dropzone"
        data-drag={drag}
        onClick={() => input.current?.click()}
        onDragOver={(e: DragEvent) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e: DragEvent) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
      >
        {uploading > 0 ? <span className="spinner" /> : <Icon name="upload" />}
        <span>{uploading > 0 ? `Uploading ${uploading}…` : 'Drop images or click to upload'}</span>
        <span className="tiny">JPEG, PNG, WebP, AVIF · 8 MB max</span>
      </button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={(e: ChangeEvent<HTMLInputElement>) => e.target.files && upload(e.target.files)} />
      <div className="image-grid-url">
        <ImageUrlAdder onAdd={async (url) => { await api(`/admin/products/${productId}/images/url`, { method: 'POST', body: { url } }); onChange(); }} />
      </div>
    </div>
  );
}

function PendingImages({ urls, onChange }: { urls: string[]; onChange: (urls: string[]) => void }) {
  return (
    <div className="image-grid">
      {urls.map((url, i) => (
        <div className="image-tile" key={url}>
          <img src={url} alt="" referrerPolicy="no-referrer" />
          {i === 0 && <span className="badge badge-ink">Cover</span>}
          <div className="image-tile-actions">
            <button type="button" onClick={() => onChange(urls.filter((u) => u !== url))} aria-label="Remove image"><Icon name="trash" size={14} /></button>
          </div>
        </div>
      ))}
      <div className="image-grid-url">
        <ImageUrlAdder onAdd={(url) => { if (urls.includes(url)) throw new Error('This image is already added.'); onChange([...urls, url].slice(0, 10)); }} />
        <p className="tiny muted">To upload photos from your phone or computer instead, save the product first.</p>
      </div>
    </div>
  );
}

export function ProductEditor() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const categories = useOptions('/admin/categories');
  const collections = useOptions('/admin/collections', 'title');
  const { data, isPending, error, refetch } = useQuery({ queryKey: ['admin', 'product', id], queryFn: () => api<Record<string, any>>(`/admin/products/${id}`), enabled: !isNew });
  const [values, setValues] = useState<FormValues>({ status: 'draft', price: 0, tags: [], isFeatured: false, isBestseller: false });
  const [optionDefs, setOptionDefs] = useState<{ name: string; values: string[] }[]>([]);
  const [variants, setVariants] = useState<VariantForm[]>(() => [{ sku: '', options: {}, price: null, compareAtPrice: null, stock: 0, lowStockThreshold: 5, isActive: true, barcode: new URLSearchParams(window.location.search).get('barcode') ?? '' }]);
  const [collectionIds, setCollectionIds] = useState<string[]>([]);
  const [pendingUrls, setPendingUrls] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!data) return;
    setValues({
      title: data.title, description: data.description, price: data.price, compareAtPrice: data.compare_at_price, brand: data.brand, categoryId: data.category_id,
      tags: data.tags, status: data.status, isFeatured: data.is_featured, isBestseller: data.is_bestseller, slug: data.slug, seoTitle: data.seo_title, seoDescription: data.seo_description,
    });
    setOptionDefs((data.option_names as string[]).map((name) => ({ name, values: [...new Set((data.variants as any[]).map((v) => v.options[name]).filter(Boolean))] as string[] })));
    setVariants((data.variants as any[]).map((v) => ({ id: v.id, sku: v.sku, title: v.title, options: v.options, price: v.price, compareAtPrice: v.compare_at_price, costPrice: v.cost_price === null || v.cost_price === undefined ? null : Number(v.cost_price), barcode: v.barcode ?? '', stock: v.stock, lowStockThreshold: v.low_stock_threshold, isActive: v.is_active })));
    setCollectionIds(data.collection_ids);
  }, [data]);

  const anotherRef = useRef(false);
  if (!isNew && isPending) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;

  const regenerate = () => {
    const combos = cartesian(optionDefs);
    const base = String(values.title ?? 'SKU').replace(/[^A-Za-z0-9]+/g, '').slice(0, 8).toUpperCase() || 'SKU';
    setVariants(combos.map((options) => {
      const existing = variants.find((v) => JSON.stringify(v.options) === JSON.stringify(options));
      const suffix = Object.values(options).map((v) => v.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase()).join('-');
      return existing ?? { sku: suffix ? `${base}-${suffix}` : base, options, price: null, compareAtPrice: null, stock: 0, lowStockThreshold: 5, isActive: true };
    }));
  };

  const setVariant = (i: number, patch: Partial<VariantForm>) => setVariants((list) => list.map((v, idx) => (idx === i ? { ...v, ...patch } : v)));

  const autoSku = (options: Record<string, string>, index: number) => {
    const base = String(values.title ?? '').replace(/[^A-Za-z0-9 ]+/g, '').trim().split(/\s+/).map((w) => w.slice(0, 4)).join('-').toUpperCase().slice(0, 20) || 'ITEM';
    const suffix = Object.values(options).map((v) => v.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase()).filter(Boolean).join('-');
    return `${base}${suffix ? `-${suffix}` : variants.length > 1 ? `-${index + 1}` : ''}`.slice(0, 64);
  };


  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    const addAnother = anotherRef.current;
    anotherRef.current = false;
    if (!String(values.title ?? '').trim()) {
      toast('Give the product a title first.', 'error');
      return;
    }
    const filled = variants.map((v, i) => (v.sku.trim() ? v : { ...v, sku: autoSku(v.options, i) }));
    if (filled.some((v, i) => v !== variants[i])) setVariants(filled);
    if (filled.some((v) => !/^[A-Za-z0-9._-]{2,64}$/.test(v.sku))) {
      toast('Every variant needs a SKU of 2–64 letters, numbers, dots, dashes or underscores.', 'error');
      return;
    }
    setSaving(true);
    try {
      const body = {
        ...Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && v !== '')),
        compareAtPrice: values.compareAtPrice ?? null,
        categoryId: values.categoryId || null,
        optionNames: optionDefs.filter((o) => o.name && o.values.length).map((o) => o.name),
        collectionIds,
        ...(isNew && pendingUrls.length ? { imageUrls: pendingUrls } : {}),
        variants: filled.map((v) => ({ ...v, barcode: v.barcode?.trim() || null, title: Object.values(v.options).join(' / ') || 'Default' })),
      };
      const saved = await api<{ id: string }>(isNew ? '/admin/products' : `/admin/products/${id}`, { method: isNew ? 'POST' : 'PATCH', body });
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      queryClient.invalidateQueries({ queryKey: ['product'] });
      if (isNew && addAnother) {
        toast(`${values.title} saved. Add the next one; category, brand and tags are kept.`);
        setValues({ status: values.status, price: 0, tags: values.tags, isFeatured: false, isBestseller: false, categoryId: values.categoryId, brand: values.brand });
        setVariants([{ sku: '', options: {}, price: null, compareAtPrice: null, stock: 0, lowStockThreshold: 5, isActive: true }]);
        setOptionDefs([]);
        setPendingUrls([]);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      toast('Product saved');
      if (isNew) navigate(`/admin/products/${saved.id}`, { replace: true });
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const duplicate = async () => {
    try {
      const copy = await api<{ id: string }>(`/admin/products/${id}/duplicate`, { method: 'POST' });
      toast('Copy created as a draft. Change the title, price or options and save.');
      queryClient.invalidateQueries({ queryKey: ['admin', '/admin/products'] });
      navigate(`/admin/products/${copy.id}`);
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const remove = async () => {
    const result = await api<{ archived?: boolean }>(`/admin/products/${id}`, { method: 'DELETE' });
    toast(result.archived ? 'Product archived because it appears in past orders' : 'Product deleted');
    queryClient.invalidateQueries({ queryKey: ['admin', '/admin/products'] });
    navigate('/admin/products');
  };

  const multi = optionDefs.some((o) => o.name && o.values.length);

  return (
    <form onSubmit={save}>
      <AdminPageHead
        title={isNew ? 'New product' : String(values.title ?? 'Product')}
        back={<Link to="/admin/products" className="small cluster" style={{ textDecoration: 'none' }}><Icon name="chevronLeft" size={16} />Products</Link>}
        actions={
          <>
            {!isNew && data?.status === 'active' && <ButtonLink to={`/products/${data.slug}`} target="_blank" variant="outline" icon="external">View</ButtonLink>}
            {!isNew && <Button variant="ghost" icon="trash" onClick={() => setDeleting(true)}>Delete</Button>}
            {!isNew && <Button variant="outline" icon="clipboard" onClick={duplicate}>Duplicate</Button>}
            {isNew && <Button type="submit" variant="outline" icon="plus" loading={saving} onClick={() => { anotherRef.current = true; }}>Save and add another</Button>}
            <Button type="submit" loading={saving} onClick={() => { anotherRef.current = false; }}>Save product</Button>
          </>
        }
      />
      <div className="editor-layout">
        <div className="stack">
          <div className="card">
            <FormFields fields={PRODUCT_FIELDS(categories)} values={values} onChange={(n, v) => setValues((s) => ({ ...s, [n]: v }))} />
          </div>
          <ProfitCard price={Number(values.price) || 0} variants={variants} onCost={(cost) => setVariants((list) => list.map((v) => ({ ...v, costPrice: cost })))} />
          <div className="card">
            <h2 className="card-title">Images</h2>
            {isNew ? <PendingImages urls={pendingUrls} onChange={setPendingUrls} /> : <ImageManager productId={id!} images={data?.images ?? []} onChange={() => refetch()} />}
          </div>
          <div className="card stack">
            <div className="spread">
              <h2 className="card-title" style={{ margin: 0 }}>Options & variants</h2>
              <div className="cluster">
                {optionDefs.length < 3 && <Button size="sm" variant="outline" icon="plus" onClick={() => setOptionDefs([...optionDefs, { name: '', values: [] }])}>Add option</Button>}
                {multi && <Button size="sm" variant="outline" icon="refresh" onClick={regenerate}>Generate variants</Button>}
              </div>
            </div>
            {optionDefs.map((o, i) => (
              <div key={i} className="form-grid" style={{ alignItems: 'end' }}>
                <TextField label="Option name" placeholder="Size" value={o.name} onChange={(e) => setOptionDefs(optionDefs.map((x, idx) => (idx === i ? { ...x, name: e.target.value } : x)))} />
                <TextField label="Values" placeholder="S, M, L" defaultValue={o.values.join(', ')} onBlur={(e) => setOptionDefs(optionDefs.map((x, idx) => (idx === i ? { ...x, values: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) } : x)))} />
                <Button variant="ghost" size="sm" icon="trash" onClick={() => setOptionDefs(optionDefs.filter((_, idx) => idx !== i))}>Remove</Button>
              </div>
            ))}
            <div className="table-wrap">
              <table className="table variant-table">
                <thead>
                  <tr><th>Variant</th><th>SKU</th><th>Barcode</th><th>Price</th>{multi && <th>Cost</th>}<th>Stock</th><th>Alert at</th><th>Active</th><th /></tr>
                </thead>
                <tbody>
                  {variants.map((v, i) => (
                    <tr key={v.id ?? i}>
                      <td className="small" style={{ fontWeight: 600 }}>{Object.values(v.options).join(' / ') || 'Default'}</td>
                      <td><input className="input input-sm mono" aria-label="SKU" value={v.sku} onChange={(e) => setVariant(i, { sku: e.target.value })} /></td>
                      <td><input className="input input-sm mono" aria-label="Barcode" placeholder="Scan or type" value={v.barcode ?? ''} onChange={(e) => setVariant(i, { barcode: e.target.value.trim() })} /></td>
                      <td><input className="input input-sm" aria-label="Variant price" type="number" min={0} step={0.01} placeholder={String(values.price ?? '')} value={v.price ?? ''} onChange={(e) => setVariant(i, { price: e.target.value === '' ? null : Number(e.target.value) })} /></td>
                      {multi && <td><input className="input input-sm" aria-label="Variant cost" type="number" min={0} step={0.01} placeholder="—" value={v.costPrice ?? ''} onChange={(e) => setVariant(i, { costPrice: e.target.value === '' ? null : Number(e.target.value) })} /></td>}
                      <td><input className="input input-sm" aria-label="Stock" type="number" min={0} value={v.stock} onChange={(e) => setVariant(i, { stock: Math.max(0, Number(e.target.value)) })} /></td>
                      <td><input className="input input-sm" aria-label="Low stock threshold" type="number" min={0} value={v.lowStockThreshold} onChange={(e) => setVariant(i, { lowStockThreshold: Math.max(0, Number(e.target.value)) })} /></td>
                      <td><Checkbox label={<span className="sr-only">Active</span>} checked={v.isActive} onChange={(e) => setVariant(i, { isActive: e.target.checked })} /></td>
                      <td>{variants.length > 1 && <Button size="sm" variant="ghost" iconOnly icon="close" aria-label="Remove variant" onClick={() => setVariants(variants.filter((_, idx) => idx !== i))} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="tiny muted">Leave a variant price empty to use the product price. Barcode is the code printed on the item or your own; leave it empty and labels use the SKU. Stock changes are recorded in the inventory history.</p>
          </div>
          <div className="card">
            <h2 className="card-title">Search engine listing</h2>
            <GooglePreview values={values} />
            <FormFields fields={SEO_FIELDS} values={values} onChange={(n, v) => setValues((s) => ({ ...s, [n]: v }))} />
          </div>
        </div>
        <aside className="editor-side">
          <div className="card stack">
            <SelectField label="Status" value={String(values.status ?? 'draft')} onChange={(e) => setValues({ ...values, status: e.target.value })} options={statusOptions(['draft', 'active', 'archived'])} />
            <Checkbox label="Featured on homepage" checked={Boolean(values.isFeatured)} onChange={(e) => setValues({ ...values, isFeatured: e.target.checked })} />
            <Checkbox label="Best seller badge" checked={Boolean(values.isBestseller)} onChange={(e) => setValues({ ...values, isBestseller: e.target.checked })} />
          </div>
          <div className="card stack">
            <h2 className="card-title" style={{ margin: 0 }}>Collections</h2>
            {collections.length ? collections.map((c) => (
              <Checkbox key={c.value} label={c.label} checked={collectionIds.includes(c.value)} onChange={(e) => setCollectionIds(e.target.checked ? [...collectionIds, c.value] : collectionIds.filter((x) => x !== c.value))} />
            )) : <p className="small muted">No collections yet.</p>}
          </div>
          {data && (
            <div className="card small muted stack" style={{ '--stack-gap': '4px' } as React.CSSProperties}>
              <span>Sold: {number(data.sales_count)}</span>
              <span>Rating: {data.rating_count ? `${data.rating_avg} (${data.rating_count})` : '—'}</span>
              <span>Updated {dateTime(data.updated_at)}</span>
            </div>
          )}
        </aside>
      </div>
      <ConfirmDialog open={deleting} onClose={() => setDeleting(false)} onConfirm={remove} title="Delete this product?" message="If it appears in past orders it will be archived instead." confirmLabel="Delete" danger />
    </form>
  );
}

export function Inventory() {
  const list = useListParams();
  const { data, isPending } = useAdminList<{ id: string; sku: string; variant_title: string; stock: number; low_stock_threshold: number; product_id: string; title: string; slug: string; price: number; image: string | null }>('/admin/inventory', list.query, 50);
  const stats = useQuery({ queryKey: ['admin', 'inventory-stats'], queryFn: () => api<{ sku_count: number; units: number; stock_value: number; out_of_stock: number; low_stock: number }>('/admin/inventory/stats') });
  const [adjusting, setAdjusting] = useState<{ id: string; title: string; stock: number } | null>(null);
  const [form, setForm] = useState({ mode: 'delta', amount: '', reason: 'Stock count' });
  const [history, setHistory] = useState<string | null>(null);
  const movements = useQuery({ queryKey: ['admin', 'movements', history], queryFn: () => api<{ items: { id: number; delta: number; stock_after: number; reason: string; reference: string | null; actor_email: string | null; created_at: string }[] }>(`/admin/inventory/${history}/movements`, { query: { pageSize: 50 } }), enabled: Boolean(history) });
  const adjust = useAdminMutation(() => ({ path: `/admin/inventory/${adjusting!.id}/adjust`, method: 'POST', body: { [form.mode === 'set' ? 'set' : 'delta']: Number(form.amount), reason: form.reason } }), {
    success: 'Stock updated',
    invalidate: ['/admin/inventory', 'inventory-stats'],
    onSuccess: () => setAdjusting(null),
  });
  const s = stats.data;
  return (
    <>
      <AdminPageHead title="Inventory" description="Stock levels by SKU with a full movement history." />
      {s && (
        <div className="kpis">
          {[['SKUs', number(s.sku_count)], ['Units on hand', number(s.units)], ['Stock value', money(s.stock_value)], ['Low stock', number(s.low_stock)], ['Out of stock', number(s.out_of_stock)]].map(([k, v]) => (
            <div key={k} className="card kpi"><span className="eyebrow">{k}</span><span className="stat-value">{v}</span></div>
          ))}
        </div>
      )}
      <div className="admin-toolbar">
        <SearchInput value={list.get('q')} onChange={(q) => list.set({ q })} placeholder="Search product or SKU" />
        <Checkbox label="Low stock only" checked={list.get('lowStock') === 'true'} onChange={(e) => list.set({ lowStock: e.target.checked ? 'true' : null })} />
      </div>
      <DataTable
        pageInfo={data}
        list={list}
        rows={data?.items}
        loading={isPending}
        rowKey={(r) => r.id}
        sort={list.sort}
        onSort={list.toggleSort}
        columns={[
          { key: 'title', header: 'Product', primary: true, sortKey: 'title', render: (r) => <span><Link to={`/admin/products/${r.product_id}`} style={{ fontWeight: 700 }}>{r.title}</Link>{r.variant_title !== 'Default' && <span className="muted small"> · {r.variant_title}</span>}</span> },
          { key: 'sku', header: 'SKU', sortKey: 'sku', render: (r) => <span className="mono small">{r.sku}</span> },
          { key: 'stock', header: 'On hand', align: 'right', sortKey: 'stock', render: (r) => <span className={`badge ${r.stock === 0 ? 'badge-danger' : r.stock <= r.low_stock_threshold ? 'badge-warning' : 'badge-success'}`}>{r.stock}</span> },
          { key: 'low_stock_threshold', header: 'Alert at', align: 'right' },
          { key: 'value', header: 'Value', align: 'right', render: (r) => money(r.stock * r.price) },
          {
            key: 'actions', header: '', align: 'right',
            render: (r) => (
              <span className="cluster" style={{ justifyContent: 'flex-end', '--cluster-gap': '4px' } as React.CSSProperties}>
                <Button size="sm" variant="outline" onClick={() => { setAdjusting({ id: r.id, title: `${r.title} ${r.variant_title !== 'Default' ? `· ${r.variant_title}` : ''}`, stock: r.stock }); setForm({ mode: 'delta', amount: '', reason: 'Stock count' }); }}>Adjust</Button>
                <Button size="sm" variant="ghost" onClick={() => setHistory(r.id)}>History</Button>
              </span>
            ),
          },
        ]}
      />
      <Modal open={Boolean(adjusting)} onClose={() => setAdjusting(null)} title="Adjust stock" footer={<Button onClick={() => adjust.mutate(undefined)} loading={adjust.isPending} disabled={form.amount === '' || form.reason.length < 2}>Save</Button>}>
        {adjusting && (
          <div className="stack">
            <p className="small"><strong>{adjusting.title}</strong> · currently {adjusting.stock} on hand</p>
            <SelectField label="Adjustment" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })} options={[{ value: 'delta', label: 'Add or remove units' }, { value: 'set', label: 'Set exact count' }]} />
            <TextField label={form.mode === 'set' ? 'New stock level' : 'Change (use negative to remove)'} type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            <TextField label="Reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </div>
        )}
      </Modal>
      <Modal open={Boolean(history)} onClose={() => setHistory(null)} title="Stock history" width={720}>
        {movements.isPending ? <PageLoader /> : (
          <DataTable
            rows={movements.data?.items}
            rowKey={(r) => String(r.id)}
            columns={[
              { key: 'created_at', header: 'When', render: (r) => <span className="small">{dateTime(r.created_at)}</span> },
              { key: 'delta', header: 'Change', align: 'right', render: (r) => <strong style={{ color: r.delta < 0 ? 'var(--danger)' : 'var(--success)' }}>{r.delta > 0 ? `+${r.delta}` : r.delta}</strong> },
              { key: 'stock_after', header: 'After', align: 'right' },
              { key: 'reason', header: 'Reason', render: (r) => <span className="small">{r.reason.replace(/_/g, ' ')}{r.reference ? ` · ${r.reference}` : ''}</span> },
              { key: 'actor_email', header: 'By', render: (r) => <span className="small muted">{r.actor_email ?? 'System'}</span> },
            ]}
          />
        )}
      </Modal>
    </>
  );
}

export function Reviews() {
  const list = useListParams({ status: 'pending' });
  const { data, isPending } = useAdminList<{ id: string; rating: number; title: string | null; body: string | null; status: string; product_title: string; product_slug: string; author_email: string; is_verified_purchase: boolean; created_at: string }>('/admin/reviews', list.query);
  const moderate = useAdminMutation<{ id: string; status: string }>(({ id, status }) => ({ path: `/admin/reviews/${id}`, method: 'PATCH', body: { status } }), { success: 'Review updated', invalidate: ['/admin/reviews'] });
  return (
    <>
      <AdminPageHead title="Reviews" description="Approve reviews before they appear on product pages. Ratings update automatically." />
      <div className="tabs" role="tablist">
        {['pending', 'approved', 'rejected'].map((s) => (
          <button key={s} role="tab" className="tab" aria-selected={list.get('status') === s} onClick={() => list.set({ status: s })}>{s.charAt(0).toUpperCase() + s.slice(1)}</button>
        ))}
      </div>
      <DataTable
        pageInfo={data}
        list={list}
        rows={data?.items}
        loading={isPending}
        rowKey={(r) => r.id}
        columns={[
          { key: 'review', header: 'Review', primary: true, render: (r) => (
            <div className="stack" style={{ '--stack-gap': '2px', textAlign: 'left' } as React.CSSProperties}>
              <span><span style={{ color: 'var(--brass)' }}>{'★'.repeat(r.rating)}</span> <strong>{r.title}</strong></span>
              {r.body && <span className="small muted" style={{ maxWidth: 560 }}>{r.body}</span>}
              <span className="tiny muted">{r.author_email}{r.is_verified_purchase ? ' · Verified purchase' : ''} · {dateTime(r.created_at)}</span>
            </div>
          ) },
          { key: 'product', header: 'Product', render: (r) => <Link to={`/products/${r.product_slug}`} target="_blank" className="small">{r.product_title}</Link> },
          { key: 'actions', header: '', align: 'right', render: (r) => (
            <span className="cluster" style={{ justifyContent: 'flex-end', '--cluster-gap': '4px' } as React.CSSProperties}>
              {r.status !== 'approved' && <Button size="sm" onClick={() => moderate.mutate({ id: r.id, status: 'approved' })}>Approve</Button>}
              {r.status !== 'rejected' && <Button size="sm" variant="outline" onClick={() => moderate.mutate({ id: r.id, status: 'rejected' })}>Reject</Button>}
            </span>
          ) },
        ]}
        empty={<EmptyState icon="star" title="No reviews here">Reviews in this state will appear here.</EmptyState>}
      />
    </>
  );
}

