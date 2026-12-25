import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { useEffect, useMemo, useState } from 'react';
import { LayoutList, PreviewStage, useUnsavedWarning } from '@/components/admin/LayoutEditor';
import { Button } from '@/components/ui/Button';
import { Checkbox, TextArea, TextField } from '@/components/ui/Field';
import { PageLoader, useToast } from '@/components/ui/Feedback';
import { api } from '@/lib/api';
import { LANDING_SECTIONS, landingFlags, LayoutItem, resolveLanding } from '@/lib/homeLayout';
import { PlatformSettings, withLandingDefaults } from '@/providers/PlatformBrand';
import { AdminPageHead } from '@/pages/admin/shared';

type Draft = Record<string, any>;

const TEXT: Record<string, { name: string; label: string; long?: boolean; max: number }[]> = {
  hero: [
    { name: 'heroBadge', label: 'Small badge above the title', max: 80 },
    { name: 'heroTitle', label: 'Title', max: 80 },
    { name: 'heroHighlight', label: 'Highlighted words after the title', max: 60 },
    { name: 'heroText', label: 'Text under the title', long: true, max: 300 },
    { name: 'heroCta', label: 'Button text', max: 30 },
  ],
  features: [{ name: 'featuresEyebrow', label: 'Small heading', max: 60 }, { name: 'featuresTitle', label: 'Heading', max: 120 }],
  steps: [{ name: 'stepsEyebrow', label: 'Small heading', max: 60 }, { name: 'stepsTitle', label: 'Heading', max: 120 }],
  pricing: [{ name: 'pricingEyebrow', label: 'Small heading', max: 60 }, { name: 'pricingTitle', label: 'Heading', max: 120 }, { name: 'pricingText', label: 'Text', long: true, max: 300 }],
  cta: [{ name: 'ctaTitle', label: 'Heading', max: 120 }, { name: 'ctaText', label: 'Text', long: true, max: 300 }, { name: 'ctaButton', label: 'Button text', max: 30 }],
};

export function LandingEditorPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ['platform', 'settings', 'platform'], queryFn: () => api<PlatformSettings>('/platform/admin/settings/platform') });
  const [stored, setStored] = useState<PlatformSettings | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [layout, setLayout] = useState<LayoutItem[]>([]);
  const [selected, setSelected] = useState<string>('hero');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  useUnsavedWarning(dirty);

  useEffect(() => {
    if (!data || stored) return;
    setStored(data);
    setDraft(withLandingDefaults(data) as unknown as Draft);
    setLayout(resolveLanding(data as unknown as Record<string, unknown>));
  }, [data, stored]);

  const payload = useMemo(() => (stored ? { ...draft, landingLayout: layout, ...landingFlags(layout) } : null), [draft, layout, stored]);
  const set = (name: string, value: unknown) => { setDraft((d) => ({ ...d, [name]: value })); setDirty(true); };

  const save = async () => {
    if (!stored || !payload) return;
    setSaving(true);
    try {
      const value: Draft = { ...stored };
      for (const key of [...Object.values(TEXT).flat().map((f) => f.name), 'showMockup', 'primaryColor', 'accentColor']) value[key] = draft[key];
      Object.assign(value, { landingLayout: layout, ...landingFlags(layout) });
      await api('/platform/admin/settings/platform', { method: 'PUT', body: { value } });
      setStored(value as PlatformSettings);
      queryClient.invalidateQueries({ queryKey: ['platform'] });
      setDirty(false);
      toast('Landing page published');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!stored) return <PageLoader />;
  const fields = TEXT[selected];
  const meta = selected === 'hero' ? { label: 'Hero', description: '' } : LANDING_SECTIONS[selected];

  return (
    <>
      <AdminPageHead
        title="Landing page"
        description="Arrange the sections of your home page and edit the words. See it live before you publish."
        actions={
          <>
            {dirty && <span className="badge badge-warning">Unpublished changes</span>}
            <Button variant="outline" icon="external" onClick={() => window.open('/', '_blank', 'noopener')}>View site</Button>
            <Button onClick={save} loading={saving} disabled={!dirty}>Publish</Button>
          </>
        }
      />
      <div className="design">
        <LayoutList
          layout={layout}
          meta={LANDING_SECTIONS}
          onChange={(next) => { setLayout(next); setDirty(true); }}
          selected={selected}
          onSelect={setSelected}
          top={{ label: 'Hero', description: 'Title, text and the store name box' }}
          note={<>Lists like features, steps and testimonials are edited in <Link to="/platform/website">Website and colours</Link>.</>}
        />
        <PreviewStage url={`${window.location.origin}/?preview=1`} payload={payload} title="Landing page preview" />
        <aside className="design-settings" aria-label="Section settings">
          <h2 className="h4" style={{ margin: 0 }}>{meta?.label}</h2>
          {fields ? (
            <div className="stack">
              {fields.map((f) => (f.long
                ? <TextArea key={f.name} label={f.label} rows={3} maxLength={f.max} value={draft[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} />
                : <TextField key={f.name} label={f.label} maxLength={f.max} value={draft[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} />))}
              {selected === 'hero' && <Checkbox label="Show the store picture beside the title" checked={draft.showMockup !== false} onChange={(e) => set('showMockup', e.target.checked)} />}
            </div>
          ) : <p className="small muted">This section has no words to edit here. You can move it or hide it.</p>}
          {selected === 'hero' && (
            <div className="stack" style={{ marginTop: 8 }}>
              <h3 className="eyebrow" style={{ margin: 0 }}>Colours</h3>
              <div className="form-grid">
                <label className="field"><span className="field-label">Main colour</span><input className="input input-color" type="color" value={draft.primaryColor || '#0f766e'} onChange={(e) => set('primaryColor', e.target.value)} /></label>
                <label className="field"><span className="field-label">Second colour</span><input className="input input-color" type="color" value={draft.accentColor || '#ff3d8b'} onChange={(e) => set('accentColor', e.target.value)} /></label>
              </div>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
