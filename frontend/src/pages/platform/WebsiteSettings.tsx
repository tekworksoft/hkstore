import { PALETTES } from '@/lib/palettes';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Checkbox, SelectField, TextArea, TextField } from '@/components/ui/Field';
import { PageLoader, useToast } from '@/components/ui/Feedback';
import { FormFields } from '@/components/ui/FormFields';
import { Icon, IconName } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { LANDING_DEFAULTS, LandingItem, PlatformSettings, withLandingDefaults } from '@/providers/PlatformBrand';
import { AdminPageHead } from '@/pages/admin/shared';

const ICONS: IconName[] = ['tag', 'box', 'sparkle', 'globe', 'users', 'chart', 'truck', 'shield', 'card', 'heart', 'star', 'bag', 'mail', 'phone', 'settings', 'layers', 'image', 'percent', 'check', 'home'];

const PRESETS = PALETTES;

type Value = ReturnType<typeof withLandingDefaults>;

function Section({ title, description, children, toggle }: { title: string; description?: string; children: React.ReactNode; toggle?: React.ReactNode }) {
  return (
    <section className="card stack">
      <div className="spread">
        <div>
          <h2 className="card-title" style={{ margin: 0 }}>{title}</h2>
          {description && <p className="small muted" style={{ margin: '4px 0 0' }}>{description}</p>}
        </div>
        {toggle}
      </div>
      {children}
    </section>
  );
}

function ItemsEditor({ items, onChange, withIcon, defaults, noun }: { items: LandingItem[]; onChange: (items: LandingItem[]) => void; withIcon?: boolean; defaults: LandingItem[]; noun: string }) {
  const update = (i: number, patch: Partial<LandingItem>) => onChange(items.map((item, idx) => (idx === i ? { ...item, ...patch } : item)));
  const move = (i: number, by: number) => {
    const next = [...items];
    const [item] = next.splice(i, 1);
    next.splice(Math.max(0, Math.min(next.length, i + by)), 0, item);
    onChange(next);
  };
  return (
    <div className="landing-items">
      {items.map((item, i) => (
        <div className="landing-item" data-noicon={!withIcon} key={i}>
          {withIcon && (
            <SelectField label="Icon" value={item.icon ?? 'check'} options={ICONS.map((icon) => ({ value: icon, label: icon }))} onChange={(e) => update(i, { icon: e.target.value as IconName })} />
          )}
          <TextField label="Title" value={item.title} onChange={(e) => update(i, { title: e.target.value })} />
          <TextField label="Text" value={item.body} onChange={(e) => update(i, { body: e.target.value })} />
          <div className="cluster" style={{ '--cluster-gap': '4px', flexWrap: 'nowrap' } as React.CSSProperties}>
            <button type="button" className="icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><Icon name="chevronDown" style={{ transform: 'rotate(180deg)' }} /></button>
            <button type="button" className="icon-btn" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}><Icon name="chevronDown" /></button>
            <button type="button" className="icon-btn" aria-label={`Remove ${noun}`} onClick={() => onChange(items.filter((_, idx) => idx !== i))}><Icon name="trash" /></button>
          </div>
        </div>
      ))}
      <div className="cluster">
        <Button size="sm" variant="outline" icon="plus" onClick={() => onChange([...items, withIcon ? { icon: 'check', title: '', body: '' } : { title: '', body: '' }])}>Add {noun}</Button>
        <Button size="sm" variant="ghost" icon="refresh" onClick={() => onChange(defaults)}>Reset to default</Button>
      </div>
    </div>
  );
}

export function WebsiteSettingsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data, isPending } = useQuery({ queryKey: ['platform', 'settings', 'platform'], queryFn: () => api<PlatformSettings>('/platform/admin/settings/platform') });
  const [value, setValue] = useState<Value | null>(null);
  const [stored, setStored] = useState<PlatformSettings>({});
  useEffect(() => {
    if (data) {
      setStored(data);
      setValue(withLandingDefaults(data));
    }
  }, [data]);
  const save = useMutation({
    mutationFn: () => api('/platform/admin/settings/platform', { method: 'PUT', body: { value: { ...stored, ...value } } }),
    onSuccess: () => {
      toast('Website saved. Refresh the landing page to see it.');
      queryClient.invalidateQueries({ queryKey: ['platform'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  if (isPending || !value) return <PageLoader />;
  const set = (patch: Partial<Value>) => setValue({ ...value, ...patch });
  const field = (name: keyof Value, label: string, extra: Partial<React.ComponentProps<typeof TextField>> = {}) => (
    <TextField label={label} value={String(value[name] ?? '')} onChange={(e) => set({ [name]: e.target.value } as Partial<Value>)} {...extra} />
  );
  const show = (name: keyof Value, label = 'Show on the landing page') => (
    <Checkbox label={label} checked={value[name] !== false} onChange={(e) => set({ [name]: e.target.checked } as Partial<Value>)} />
  );
  const actions = (
    <div className="cluster">
      <Button variant="outline" icon="external" onClick={() => window.open('/', '_blank', 'noopener')}>View landing page</Button>
      <Button onClick={() => save.mutate()} loading={save.isPending}>Save</Button>
    </div>
  );

  return (
    <>
      <AdminPageHead title="Website and colours" description="Your platform name, logo, colour scheme and every section of the landing page. Store owners change their own store's look from their dashboard." actions={actions} />
      <div className="stack" style={{ '--stack-gap': 'var(--space-5)', marginTop: 'var(--space-4)' } as React.CSSProperties}>
        <Section title="Brand" description="Shown in the header, footer, browser tab and emails.">
          <FormFields
            values={value as unknown as Record<string, unknown>}
            onChange={(name, v) => set({ [name]: v } as Partial<Value>)}
            fields={[
              { name: 'name', label: 'Platform name', required: true },
              { name: 'tagline', label: 'Tagline' },
              { name: 'logoUrl', label: 'Logo', type: 'image', uploadPath: '/platform/admin/media', hint: 'Leave empty to use the shop icon with your name.' },
              { name: 'faviconUrl', label: 'Browser icon (favicon)', type: 'image', uploadPath: '/platform/admin/media', hint: 'A square image, at least 64 × 64.' },
              { name: 'supportEmail', label: 'Support email' },
              { name: 'phone', label: 'Phone' },
              { name: 'whatsapp', label: 'WhatsApp number', placeholder: '+92 300 0000000' },
            ]}
          />
        </Section>

        <Section title="Colour scheme" description="Used for buttons, links, highlights and gradients on the platform site, dashboards and super admin. Each store keeps its own colour.">
          <div className="color-presets" role="group" aria-label="Colour presets">
            {PRESETS.map((p) => (
              <button key={p.name} type="button" className="color-preset" aria-pressed={value.primaryColor?.toLowerCase() === p.primary && value.accentColor?.toLowerCase() === p.accent} onClick={() => set({ primaryColor: p.primary, accentColor: p.accent })}>
                <i style={{ background: `linear-gradient(120deg, ${p.primary}, ${p.accent})` }} />{p.name}
              </button>
            ))}
          </div>
          <FormFields
            values={value as unknown as Record<string, unknown>}
            onChange={(name, v) => set({ [name]: v } as Partial<Value>)}
            fields={[
              { name: 'primaryColor', label: 'Main colour', type: 'color' },
              { name: 'accentColor', label: 'Second colour', type: 'color', hint: 'Used at the end of gradients.' },
            ]}
          />
          <div className="cluster">
            <span className="pf-grad" style={{ background: `linear-gradient(120deg, ${value.primaryColor}, ${value.accentColor})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', fontWeight: 800, fontSize: '1.5rem' }}>{value.heroHighlight || 'Preview'}</span>
            <span className="btn btn-sm" style={{ background: value.primaryColor, color: '#fff' }}>Button</span>
            <span className="btn btn-sm" style={{ background: `linear-gradient(120deg, ${value.primaryColor}, ${value.accentColor})`, color: '#fff' }}>Gradient</span>
          </div>
        </Section>

        <Section title="Announcement bar" description="A thin bar above the header. Leave empty to hide it.">
          {field('announcement', 'Announcement', { placeholder: 'Eid offer: first month 50% off' })}
        </Section>

        <Section title="Hero" description="The first thing visitors see." toggle={<Checkbox label="Show store preview picture" checked={value.showMockup !== false} onChange={(e) => set({ showMockup: e.target.checked })} />}>
          {field('heroBadge', 'Small label above the title')}
          <div className="website-grid">
            {field('heroTitle', 'Title')}
            {field('heroHighlight', 'Highlighted words (in colour)')}
          </div>
          <TextArea label="Text" rows={3} value={value.heroText} onChange={(e) => set({ heroText: e.target.value })} />
          {field('heroCta', 'Button text')}
        </Section>

        <Section title="Features" toggle={show('showFeatures')}>
          <div className="website-grid">
            {field('featuresEyebrow', 'Small label')}
            {field('featuresTitle', 'Title')}
          </div>
          <ItemsEditor withIcon noun="feature" items={value.features} defaults={LANDING_DEFAULTS.features} onChange={(features) => set({ features })} />
        </Section>

        <Section title="How it works" toggle={show('showSteps')}>
          <div className="website-grid">
            {field('stepsEyebrow', 'Small label')}
            {field('stepsTitle', 'Title')}
          </div>
          <ItemsEditor noun="step" items={value.steps} defaults={LANDING_DEFAULTS.steps} onChange={(steps) => set({ steps })} />
        </Section>

        <Section title="Pricing" description="Plans come from the Plans page." toggle={show('showPricing')}>
          <div className="website-grid">
            {field('pricingEyebrow', 'Small label')}
            {field('pricingTitle', 'Title')}
          </div>
          {field('pricingText', 'Text under the title (optional)')}
        </Section>

        <Section title="Closing call to action" toggle={show('showCta')}>
          <div className="website-grid">
            {field('ctaTitle', 'Title')}
            {field('ctaButton', 'Button text')}
          </div>
          {field('ctaText', 'Text')}
        </Section>

        <Section title="Sign-in and sign-up screens" description="The coloured panel next to the sign-in, sign-up and password forms. Colours come from the colour scheme above.">
          <div className="website-grid">
            {field('authEyebrow', 'Small label', { placeholder: value.name, hint: 'Leave empty to show the platform name.' })}
            {field('authTitle', 'Headline')}
            {field('authHighlight', 'Highlighted words', { hint: 'Shown on a new line in gold.' })}
          </div>
          <TextArea label="Benefit lines" rows={4} hint="One per line, up to 5." value={(value.authPoints ?? []).join('\n')} onChange={(e) => set({ authPoints: e.target.value.split('\n').slice(0, 5) })} />
          {show('showAuthMock', 'Show the sample order cards')}
          <div className="auth-preview" style={{ background: `radial-gradient(60% 60% at 100% 0%, ${value.accentColor}b3 0%, transparent 70%), linear-gradient(150deg, ${value.primaryColor}, #1b1240)` }}>
            <span>{value.authEyebrow || value.name}</span>
            <strong>{value.authTitle} <em>{value.authHighlight}</em></strong>
            <ul>{(value.authPoints ?? []).filter((t) => t.trim()).slice(0, 5).map((t) => <li key={t}>✓ {t}</li>)}</ul>
          </div>
        </Section>

        <Section title="Footer and social links" description="Shown at the bottom of every page of the platform site. Leave a link empty to hide its icon.">
          {field('footerText', 'Footer text')}
          <div className="website-grid">
            {field('facebookUrl', 'Facebook page link', { placeholder: 'https://facebook.com/…' })}
            {field('instagramUrl', 'Instagram link', { placeholder: 'https://instagram.com/…' })}
            {field('tiktokUrl', 'TikTok link', { placeholder: 'https://tiktok.com/@…' })}
            {field('youtubeUrl', 'YouTube link', { placeholder: 'https://youtube.com/@…' })}
          </div>
        </Section>

        <Section title="Terms and privacy" description="Shown at /terms and /privacy and linked from sign-up. Start a heading with ## and leave an empty line between paragraphs. Have these reviewed by a lawyer before launch.">
          <TextArea label="Terms of service" rows={10} value={String(value.termsText ?? '')} onChange={(e) => set({ termsText: e.target.value })} />
          <TextArea label="Privacy policy" rows={10} value={String(value.privacyText ?? '')} onChange={(e) => set({ privacyText: e.target.value })} />
        </Section>

        <div className="cluster" style={{ justifyContent: 'flex-end' }}>{actions}</div>
      </div>
    </>
  );
}
