import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { LayoutList, PreviewStage, useUnsavedWarning } from '@/components/admin/LayoutEditor';
import { Button } from '@/components/ui/Button';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { Alert, PageLoader, useToast } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { HEADING_FONTS } from '@/lib/brand';
import { HOME_SECTIONS, LayoutItem, resolveLayout, visibleSections } from '@/lib/homeLayout';
import { useActiveStore } from '@/lib/tenant';
import { StoreSettings } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { AdminPageHead } from './shared';

type Home = StoreSettings['homepage'];
type StoreValue = StoreSettings['store'];

const COLOURS = ['#0f766e', '#be123c', '#7c3aed', '#1d4ed8', '#c2410c', '#15803d', '#0f172a', '#db2777'];

export function DesignEditor() {
  const slug = useActiveStore();
  const { isAdmin } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, error } = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api<Record<string, { value: any; is_public?: boolean }>>('/admin/settings') });
  const [home, setHome] = useState<Home | null>(null);
  const [store, setStore] = useState<StoreValue | null>(null);
  const [layout, setLayout] = useState<LayoutItem[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [panel, setPanel] = useState<'hero' | 'brand' | 'values'>('hero');
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    if (!data || home) return;
    const h = (data.homepage?.value ?? {}) as Partial<Home>;
    setHome({ heroEyebrow: '', heroTitle: '', heroSubtitle: '', heroCtaLabel: 'Shop now', heroCtaLink: '/shop', sections: [], values: [], ...h });
    setStore((data.store?.value ?? {}) as StoreValue);
    setLayout(resolveLayout(h));
  }, [data, home]);

  const draft = useMemo(() => (home && store ? { homepage: { ...home, layout, sections: visibleSections(layout).filter((k) => !['categories', 'marquee', 'promo'].includes(k)) }, store } : null), [home, store, layout]);

  useUnsavedWarning(dirty);

  const editHome = (patch: Partial<Home>) => { setHome((h) => (h ? { ...h, ...patch } : h)); setDirty(true); };
  const editStore = (patch: Partial<StoreValue>) => { setStore((s) => (s ? { ...s, ...patch } : s)); setDirty(true); };
  const editLayout = (next: LayoutItem[]) => { setLayout(next); setDirty(true); };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      await api('/admin/settings/homepage', { method: 'PUT', body: { value: draft.homepage, isPublic: true } });
      await api('/admin/settings/store', { method: 'PUT', body: { value: draft.store, isPublic: true } });
      queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
      queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
      setDirty(false);
      toast('Design published. Your store shows it now.');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!home || !store) return error ? <Alert kind="danger">{(error as Error).message}</Alert> : <PageLoader />;
  const previewUrl = slug ? `${window.location.origin}/s/${slug}/?preview=1` : null;

  return (
    <>
      <AdminPageHead
        title="Store design"
        description="Arrange your home page and see the changes live before you publish."
        actions={
          <>
            {dirty && <span className="badge badge-warning">Unpublished changes</span>}
            {previewUrl && <a className="btn btn-outline" href={previewUrl.replace('?preview=1', '')} target="_blank" rel="noreferrer"><Icon name="external" size={16} />View store</a>}
            {isAdmin && <Button onClick={save} loading={saving} disabled={!dirty}>Publish</Button>}
          </>
        }
      />
      <div className="design">
        <LayoutList
          layout={layout}
          meta={HOME_SECTIONS}
          onChange={editLayout}
          selected={selected}
          onSelect={(key) => { setSelected(key); if (key === 'hero') setPanel('hero'); if (key === 'values') setPanel('values'); }}
          top={{ label: 'Hero banner', description: 'Always at the top' }}
          note="Product sections fill themselves from your catalogue. Sections with nothing to show stay hidden on your store."
        />

        <PreviewStage url={previewUrl} payload={draft} title="Store preview" />

        <aside className="design-settings" aria-label="Settings">
          <div className="tabs" role="tablist">
            {(['hero', 'brand', 'values'] as const).map((p) => <button key={p} role="tab" type="button" className="tab" aria-selected={panel === p} onClick={() => setPanel(p)}>{p === 'hero' ? 'Hero' : p === 'brand' ? 'Brand' : 'Promises'}</button>)}
          </div>
          <fieldset className="stack design-fields" disabled={!isAdmin}>
            {panel === 'hero' && (
              <>
                <TextField label="Small text above the title" maxLength={60} value={home.heroEyebrow ?? ''} onChange={(e) => editHome({ heroEyebrow: e.target.value })} placeholder="New Eid collection" />
                <TextArea label="Title" rows={2} maxLength={120} value={home.heroTitle ?? ''} onChange={(e) => editHome({ heroTitle: e.target.value })} hint="The last word is shown in italics." />
                <TextArea label="Subtitle" rows={3} maxLength={240} value={home.heroSubtitle ?? ''} onChange={(e) => editHome({ heroSubtitle: e.target.value })} />
                <div className="form-grid">
                  <TextField label="Button text" maxLength={30} value={home.heroCtaLabel ?? ''} onChange={(e) => editHome({ heroCtaLabel: e.target.value })} />
                  <TextField label="Button link" maxLength={200} value={home.heroCtaLink ?? ''} onChange={(e) => editHome({ heroCtaLink: e.target.value })} placeholder="/shop" />
                </div>
              </>
            )}
            {panel === 'brand' && (
              <>
                <div className="field">
                  <span className="field-label">Brand colour</span>
                  <div className="swatches">
                    {COLOURS.map((c) => <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`Use ${c}`} aria-pressed={store.primaryColor?.toLowerCase() === c} onClick={() => editStore({ primaryColor: c })} />)}
                    <label className="swatch swatch-custom" aria-label="Pick any colour"><input type="color" value={store.primaryColor || '#0f766e'} onChange={(e) => editStore({ primaryColor: e.target.value })} /><Icon name="plus" size={14} /></label>
                  </div>
                  <span className="field-hint">Used for buttons, links and highlights.</span>
                </div>
                <SelectField label="Heading font" value={store.headingFont || HEADING_FONTS[0]!.name} options={HEADING_FONTS.map((f) => ({ value: f.name, label: f.name }))} onChange={(e) => editStore({ headingFont: e.target.value })} />
                <div className="font-sample" style={{ fontFamily: HEADING_FONTS.find((f) => f.name === (store.headingFont || HEADING_FONTS[0]!.name))?.stack }}>{store.name || 'Your store'}</div>
                <TextField label="Tagline" maxLength={120} value={store.tagline ?? ''} onChange={(e) => editStore({ tagline: e.target.value })} hint="Shown in the moving tagline strip and the footer." />
              </>
            )}
            {panel === 'values' && (
              <>
                <p className="small muted" style={{ margin: 0 }}>Short promises like cash on delivery or easy exchange. The first three also show under the hero.</p>
                {(home.values ?? []).map((v, i) => (
                  <div key={i} className="design-value">
                    <TextField label="Promise" maxLength={40} value={v.title} onChange={(e) => editHome({ values: home.values.map((x, idx) => (idx === i ? { ...x, title: e.target.value } : x)) })} />
                    <TextArea label="Details" rows={2} maxLength={200} value={v.body} onChange={(e) => editHome({ values: home.values.map((x, idx) => (idx === i ? { ...x, body: e.target.value } : x)) })} />
                    <Button variant="ghost" size="sm" icon="trash" onClick={() => editHome({ values: home.values.filter((_, idx) => idx !== i) })}>Remove</Button>
                  </div>
                ))}
                {(home.values?.length ?? 0) < 6 && <div><Button variant="outline" size="sm" icon="plus" onClick={() => editHome({ values: [...(home.values ?? []), { title: '', body: '' }] })}>Add promise</Button></div>}
              </>
            )}
          </fieldset>
          {!isAdmin && <p className="tiny muted">Only the store owner can publish design changes.</p>}
        </aside>
      </div>
    </>
  );
}
