import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Checkbox, TextField } from '@/components/ui/Field';
import { Alert, PageLoader, useToast } from '@/components/ui/Feedback';
import { FormFields } from '@/components/ui/FormFields';
import { Icon, IconName } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { PALETTES } from '@/lib/palettes';
import { storefrontUrl } from '@/lib/tenant';
import { useAuth } from '@/providers/AuthProvider';
import { BulkCategories } from './BulkCategories';
import { AdminPageHead, useAdminMutation } from './shared';

interface Kit {
  id: string;
  label: string;
  description: string;
  categories: string[];
  products: string[];
  shipping: string[];
}

interface SetupState {
  steps: { id: string; done: boolean }[];
  slug: string;
}

const KIT_ICONS: Record<string, IconName> = { groceries: 'bag', fashion: 'tag', electronics: 'phone', beauty: 'sparkle', home: 'home' };

const STEPS: { id: string; title: string; short: string; icon: IconName }[] = [
  { id: 'kit', title: 'Choose your type of business', short: 'Business type', icon: 'grid' },
  { id: 'brand', title: 'Add your name, logo and colour', short: 'Branding', icon: 'sparkle' },
  { id: 'categories', title: 'Organise your shelves', short: 'Categories', icon: 'list' },
  { id: 'products', title: 'Add your products', short: 'Products', icon: 'tag' },
  { id: 'delivery', title: 'Set delivery charges', short: 'Delivery', icon: 'truck' },
  { id: 'live', title: 'Open your store and share it', short: 'Go live', icon: 'globe' },
];

function KitStep({ onDone }: { onDone: () => void }) {
  const { data } = useQuery({ queryKey: ['admin', 'setup-kits'], queryFn: () => api<{ kits: Kit[]; samples: number }>('/admin/setup/kits') });
  const [kit, setKit] = useState<string | null>(null);
  const [opts, setOpts] = useState({ categories: true, products: true, shipping: true, homepage: true, publish: true });
  const [result, setResult] = useState<{ categories: number; products: number; shipping: number; skipped: string[] } | null>(null);
  const apply = useAdminMutation<void, NonNullable<typeof result>>(() => ({ path: '/admin/setup/kits', method: 'POST', body: { kit, ...opts } }), {
    invalidate: ['setup', 'setup-kits', '/admin/categories', '/admin/products', '/admin/shipping-methods', 'settings'],
    onSuccess: (r) => setResult(r),
  });
  if (!data) return <PageLoader />;
  const chosen = data.kits.find((k) => k.id === kit);
  if (result) {
    return (
      <div className="wiz-done">
        <span className="wiz-done-icon"><Icon name="check" size={28} strokeWidth={2.5} /></span>
        <h3>Your store is filled in</h3>
        <p className="muted">Added {result.categories} categories, {result.products} sample products and {result.shipping} delivery options. Everything can be edited or deleted later.</p>
        {result.skipped.length > 0 && <Alert kind="warning">{result.skipped[0]}</Alert>}
        <Button iconRight="arrowRight" onClick={onDone}>Next: branding</Button>
      </div>
    );
  }
  return (
    <div className="stack">
      <p className="muted">Pick the closest match. We fill in categories, a few sample products, delivery charges and your home page text, so you only change what is different. You can skip this and start empty.</p>
      <div className="wiz-kits" role="radiogroup" aria-label="Type of business">
        {data.kits.map((k) => (
          <button key={k.id} type="button" role="radio" aria-checked={kit === k.id} className="wiz-kit" onClick={() => { setKit(k.id); requestAnimationFrame(() => document.getElementById('wiz-apply')?.scrollIntoView({ behavior: 'smooth', block: 'center' })); }}>
            <span className="wiz-kit-icon"><Icon name={KIT_ICONS[k.id] ?? 'bag'} size={20} /></span>
            <strong>{k.label}</strong>
            <span className="small muted">{k.description}</span>
          </button>
        ))}
      </div>
      {chosen && (
        <div className="wiz-preview">
          <div>
            <p className="label-sm">Categories</p>
            <p className="small">{chosen.categories.join(', ')}</p>
          </div>
          <div>
            <p className="label-sm">Sample products</p>
            <p className="small">{chosen.products.join(', ')}</p>
          </div>
          <div>
            <p className="label-sm">Delivery</p>
            <p className="small">{chosen.shipping.join(', ')}</p>
          </div>
          <div className="wiz-opts">
            <Checkbox label="Categories" checked={opts.categories} onChange={(e) => setOpts({ ...opts, categories: e.target.checked })} />
            <Checkbox label="Sample products" checked={opts.products} onChange={(e) => setOpts({ ...opts, products: e.target.checked })} />
            <Checkbox label="Delivery charges" checked={opts.shipping} onChange={(e) => setOpts({ ...opts, shipping: e.target.checked })} />
            <Checkbox label="Home page text" checked={opts.homepage} onChange={(e) => setOpts({ ...opts, homepage: e.target.checked })} />
            {opts.products && <Checkbox label="Show sample products in the store straight away" checked={opts.publish} onChange={(e) => setOpts({ ...opts, publish: e.target.checked })} />}
          </div>
        </div>
      )}
      <div className="wiz-actions">
        <Button variant="ghost" onClick={onDone}>Skip, start empty</Button>
        <Button id="wiz-apply" icon="sparkle" disabled={!kit} loading={apply.isPending} onClick={() => apply.mutate()}>{chosen ? `Fill in my ${chosen.label.toLowerCase()} store` : 'Choose a type above'}</Button>
      </div>
    </div>
  );
}

function BrandStep({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data } = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api<Record<string, { value: Record<string, any>; isPublic: boolean }>>('/admin/settings') });
  const [values, setValues] = useState<Record<string, any> | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (data && !values) setValues({ ...(data.store?.value ?? {}) });
  }, [data, values]);
  if (!values) return <PageLoader />;
  const save = async () => {
    setSaving(true);
    try {
      await api('/admin/settings/store', { method: 'PUT', body: { value: values, isPublic: true } });
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      queryClient.invalidateQueries({ queryKey: ['store'] });
      toast('Branding saved');
      onDone();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="stack">
      <FormFields
        values={values}
        onChange={(name, v) => setValues({ ...values, [name]: v })}
        fields={[
          { name: 'name', label: 'Store name', required: true, hint: 'Shown in the header, browser tab and emails.' },
          { name: 'tagline', label: 'Tagline', placeholder: 'Fresh groceries, delivered.' },
          { name: 'logoUrl', label: 'Logo', type: 'image', span: true, hint: 'A wide PNG with a transparent background looks best. Leave empty to show your store name.' },
        ]}
      />
      <div>
        <p className="field-label">Main colour</p>
        <div className="color-presets" role="group" aria-label="Colour">
          {PALETTES.map((p) => (
            <button key={p.name} type="button" className="color-preset" aria-pressed={String(values.primaryColor ?? '').toLowerCase() === p.primary} onClick={() => setValues({ ...values, primaryColor: p.primary })}>
              <i style={{ background: `linear-gradient(120deg, ${p.primary}, ${p.accent})` }} />{p.name}
            </button>
          ))}
        </div>
      </div>
      <div className="wiz-actions">
        <Button variant="ghost" onClick={onDone}>Skip for now</Button>
        <Button iconRight="arrowRight" loading={saving} onClick={save}>Save and continue</Button>
      </div>
    </div>
  );
}

function CategoriesStep({ onDone }: { onDone: () => void }) {
  const { data } = useQuery({ queryKey: ['admin', '/admin/categories', 'wizard'], queryFn: () => api<{ items: { id: string; name: string; parent_id: string | null }[]; total: number }>('/admin/categories', { query: { pageSize: 100 } }) });
  const items = data?.items ?? [];
  return (
    <div className="stack">
      <p className="muted">Categories are the shelves of your store, like Rice, Oil or Tea. Shoppers use them to browse and filter. Add the main ones now; you can always add more.</p>
      {items.length > 0 ? (
        <div className="wiz-chips">
          {items.map((c) => (
            <span key={c.id} className="wiz-chip" data-child={c.parent_id ? 'true' : undefined}>{c.name}</span>
          ))}
        </div>
      ) : (
        <Alert kind="info">No categories yet. Use Add many to type them all at once.</Alert>
      )}
      <div className="wiz-actions">
        <BulkCategories />
        <ButtonLink to="/admin/categories" variant="ghost">Edit categories</ButtonLink>
        <Button iconRight="arrowRight" onClick={onDone}>{items.length ? 'Continue' : 'Skip for now'}</Button>
      </div>
    </div>
  );
}

function ProductsStep({ onDone }: { onDone: () => void }) {
  const { data } = useQuery({ queryKey: ['admin', '/admin/products', 'wizard'], queryFn: () => api<{ total: number }>('/admin/products', { query: { pageSize: 1 } }) });
  const kits = useQuery({ queryKey: ['admin', 'setup-kits'], queryFn: () => api<{ samples: number }>('/admin/setup/kits') });
  const remove = useAdminMutation<void, { removed: number }>(() => ({ path: '/admin/setup/samples', method: 'DELETE' }), { success: (r) => `Removed ${r.removed} sample products`, invalidate: ['setup-kits', '/admin/products', 'setup'] });
  const samples = kits.data?.samples ?? 0;
  return (
    <div className="stack">
      <p className="muted">You have <strong>{data?.total ?? 0}</strong> products{samples ? `, including ${samples} samples` : ''}. Choose the quickest way to add yours:</p>
      <div className="wiz-ways">
        <Link to="/admin/products?quick=1" className="wiz-way" data-best="true">
          <span className="wiz-kit-icon"><Icon name="sparkle" size={20} /></span>
          <strong>Quick add <span className="badge badge-success">Fastest</span></strong>
          <span className="small muted">Name, price, stock and a picture link. Press Enter and the next one starts straight away.</span>
        </Link>
        <Link to="/admin/products/new" className="wiz-way">
          <span className="wiz-kit-icon"><Icon name="plus" size={20} /></span>
          <strong>Full details</strong>
          <span className="small muted">Sizes, colours, SEO and more. <em>Save and add another</em> keeps the category, brand and tags.</span>
        </Link>
        <Link to="/admin/products?import=1" className="wiz-way">
          <span className="wiz-kit-icon"><Icon name="upload" size={20} /></span>
          <strong>Import a spreadsheet</strong>
          <span className="small muted">Download our template, fill it in Excel or Google Sheets and upload hundreds of products at once.</span>
        </Link>
        <Link to="/admin/products" className="wiz-way">
          <span className="wiz-kit-icon"><Icon name="clipboard" size={20} /></span>
          <strong>Copy a similar product</strong>
          <span className="small muted">Open any product and press <em>Duplicate</em>, then change only the name, price or photo.</span>
        </Link>
      </div>
      {samples > 0 && (
        <Alert kind="info">
          Sample products are there to show how your store looks. Edit them into your own products, or <button type="button" className="link-btn" onClick={() => remove.mutate()}>remove all {samples} samples</button>.
        </Alert>
      )}
      <div className="wiz-actions">
        <Button iconRight="arrowRight" onClick={onDone}>Continue</Button>
      </div>
    </div>
  );
}

function DeliveryStep({ onDone }: { onDone: () => void }) {
  const { data } = useQuery({ queryKey: ['admin', '/admin/shipping-methods', 'wizard'], queryFn: () => api<{ items: { id: string; name: string; rate: number; free_over: number | null; min_days: number; max_days: number; is_active: boolean }[] }>('/admin/shipping-methods', { query: { pageSize: 50 } }) });
  const [rate, setRate] = useState('');
  const [freeOver, setFreeOver] = useState('');
  const standard = data?.items.find((m) => m.name.toLowerCase().includes('standard')) ?? data?.items[0];
  useEffect(() => {
    if (standard) {
      setRate(String(Number(standard.rate)));
      setFreeOver(standard.free_over === null ? '' : String(Number(standard.free_over)));
    }
  }, [standard?.id]);
  const save = useAdminMutation<void>(() => ({ path: `/admin/shipping-methods/${standard!.id}`, method: 'PATCH', body: { rate: Number(rate) || 0, freeOver: freeOver ? Number(freeOver) : null } }), { success: 'Delivery charges saved', invalidate: ['/admin/shipping-methods', 'setup'], onSuccess: onDone });
  return (
    <div className="stack">
      <p className="muted">What do you charge for delivery? Most Pakistani stores charge Rs 200 to 300 and deliver free above a certain amount to get bigger orders.</p>
      {standard && (
        <div className="wiz-delivery">
          <TextField label={`${standard.name}: charge (Rs)`} type="number" min={0} value={rate} onChange={(e) => setRate(e.target.value)} tip={false} />
          <TextField label="Free delivery above (Rs)" type="number" min={0} placeholder="Leave empty for never free" value={freeOver} onChange={(e) => setFreeOver(e.target.value)} tip={false} />
        </div>
      )}
      {data && data.items.length > 1 && (
        <ul className="wiz-list small">
          {data.items.map((m) => (
            <li key={m.id}><Icon name="truck" size={14} /> {m.name}: {Number(m.rate) ? money(m.rate) : 'Free'}{m.free_over ? `, free over ${money(m.free_over)}` : ''} · {m.min_days}–{m.max_days} days{m.is_active ? '' : ' (off)'}</li>
          ))}
        </ul>
      )}
      <div className="wiz-actions">
        <ButtonLink to="/admin/shipping" variant="ghost">More delivery options</ButtonLink>
        <Button iconRight="arrowRight" loading={save.isPending} disabled={!standard} onClick={() => save.mutate()}>Save and continue</Button>
      </div>
    </div>
  );
}

function LiveStep({ slug, planDone }: { slug: string; planDone: boolean }) {
  const toast = useToast();
  const url = storefrontUrl(slug);
  return (
    <div className="stack">
      {planDone ? (
        <Alert kind="success">Your store is open. Shoppers can visit it and place orders.</Alert>
      ) : (
        <Alert kind="warning">Your store is not open yet. Pay for your plan and upload the receipt; we open it as soon as we verify the payment.</Alert>
      )}
      <div className="wiz-share">
        <span className="small muted">Your store link</span>
        <a href={url} target="_blank" rel="noreferrer"><strong>{url.replace(/^https?:\/\//, '')}</strong></a>
        <div className="cluster">
          <Button variant="outline" icon="clipboard" onClick={() => navigator.clipboard.writeText(url).then(() => toast('Link copied'))}>Copy link</Button>
          <a className="btn btn-outline" href={`https://wa.me/?text=${encodeURIComponent(`Visit my online store: ${url}`)}`} target="_blank" rel="noreferrer"><Icon name="message" size={16} />Share on WhatsApp</a>
          <a className="btn btn-outline" href={url} target="_blank" rel="noreferrer"><Icon name="external" size={16} />View store</a>
        </div>
      </div>
      <div className="wiz-actions">
        {!planDone && <ButtonLink to="/admin/billing" iconRight="arrowRight">Pay for your plan</ButtonLink>}
        <ButtonLink to="/admin" variant={planDone ? 'primary' : 'ghost'}>Go to dashboard</ButtonLink>
      </div>
    </div>
  );
}

export function SetupWizard() {
  const { isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const { data } = useQuery({ queryKey: ['admin', 'setup'], queryFn: () => api<SetupState>('/admin/setup') });
  const step = Math.min(STEPS.length - 1, Math.max(0, Number(params.get('step') ?? 0)));
  const go = (n: number) => {
    setParams({ step: String(n) }, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const next = () => go(step + 1);
  if (!data) return <PageLoader />;
  const done = (id: string) => data.steps.find((s) => s.id === id)?.done ?? false;
  const stepDone: Record<string, boolean> = { brand: done('branding'), categories: done('category'), products: done('product'), delivery: done('shipping'), live: done('plan') };
  const current = STEPS[step];
  return (
    <>
      <AdminPageHead title="Guided setup" description="Six short steps. Each one saves as you go, so you can stop and come back any time." />
      {!isAdmin && <Alert kind="info">Only the owner or a manager can change settings. You can still follow the steps.</Alert>}
      <ol className="wiz-steps">
        {STEPS.map((s, i) => (
          <li key={s.id} data-state={i === step ? 'current' : stepDone[s.id] || i < step ? 'done' : undefined}>
            <button type="button" onClick={() => go(i)}>
              <span className="wiz-step-dot">{stepDone[s.id] && i !== step ? <Icon name="check" size={12} strokeWidth={3} /> : i + 1}</span>
              <span className="wiz-step-label">{s.short}</span>
            </button>
          </li>
        ))}
      </ol>
      <section className="card wiz-card" key={current.id}>
        <header className="wiz-head">
          <span className="wiz-head-icon"><Icon name={current.icon} size={22} /></span>
          <div>
            <span className="eyebrow">Step {step + 1} of {STEPS.length}</span>
            <h2>{current.title}</h2>
          </div>
          {step > 0 && <Button variant="ghost" size="sm" icon="chevronLeft" onClick={() => go(step - 1)}>Back</Button>}
        </header>
        {current.id === 'kit' && <KitStep onDone={next} />}
        {current.id === 'brand' && <BrandStep onDone={next} />}
        {current.id === 'categories' && <CategoriesStep onDone={next} />}
        {current.id === 'products' && <ProductsStep onDone={next} />}
        {current.id === 'delivery' && <DeliveryStep onDone={next} />}
        {current.id === 'live' && <LiveStep slug={data.slug} planDone={done('plan')} />}
      </section>
    </>
  );
}
