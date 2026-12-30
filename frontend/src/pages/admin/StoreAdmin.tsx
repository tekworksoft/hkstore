import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { TextArea, TextField } from '@/components/ui/Field';
import { Alert, EmptyState, PageLoader, useToast } from '@/components/ui/Feedback';
import { FieldDef, FormFields, FormValues } from '@/components/ui/FormFields';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Overlay';
import { api } from '@/lib/api';
import { dateTime, humanize } from '@/lib/format';
import { useAuth } from '@/providers/AuthProvider';
import { activeStore, useActiveStore } from '@/lib/tenant';
import { EmailDeliveryBanner, EmailLog, TemplateStudio } from '@/pages/shared/EmailCenter';
import { AdminPageHead, SearchInput, useAdminList, useAdminMutation, useListParams } from './shared';

type Row = Record<string, unknown>;

function ListEditor({ items, fields, onChange, addLabel }: { items: Row[]; fields: FieldDef[]; onChange: (items: Row[]) => void; addLabel: string }) {
  const update = (i: number, name: string, value: unknown) => onChange(items.map((item, idx) => (idx === i ? { ...item, [name]: value } : item)));
  const move = (i: number, dir: number) => {
    const next = [...items];
    const [item] = next.splice(i, 1);
    next.splice(i + dir, 0, item);
    onChange(next);
  };
  return (
    <div className="list-editor">
      {items.map((item, i) => (
        <div className="list-editor-item" key={i}>
          <FormFields fields={fields} values={item} onChange={(name, value) => update(i, name, value)} />
          <div className="list-editor-actions">
            <Button size="sm" variant="ghost" iconOnly icon="chevronLeft" style={{ transform: 'rotate(90deg)' }} aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} />
            <Button size="sm" variant="ghost" iconOnly icon="chevronRight" style={{ transform: 'rotate(90deg)' }} aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)} />
            <Button size="sm" variant="ghost" iconOnly icon="trash" aria-label="Remove" onClick={() => onChange(items.filter((_, idx) => idx !== i))} />
          </div>
        </div>
      ))}
      <Button variant="outline" size="sm" icon="plus" style={{ alignSelf: 'flex-start' }} onClick={() => onChange([...items, Object.fromEntries(fields.map((f) => [f.name, f.type === 'checkbox' ? false : '']))])}>{addLabel}</Button>
    </div>
  );
}

interface SectionDef {
  key: string;
  label: string;
  description: string;
  fields?: FieldDef[];
  lists?: { name: string; label: string; addLabel: string; fields: FieldDef[] }[];
  policies?: boolean;
  json?: { name: string; label: string; hint: string }[];
}

const SECTIONS: SectionDef[] = [
  {
    key: 'branding', label: 'Branding', description: 'Your logo, browser icon and main colour. Changes appear on your storefront within a minute.',
    fields: [
      { name: 'logoUrl', label: 'Logo', type: 'image', span: true, hint: 'A wide PNG or SVG with a transparent background works best. Shown in the header and footer.' },
      { name: 'faviconUrl', label: 'Browser icon (favicon)', type: 'image', span: true, hint: 'A square image, at least 64 × 64 pixels.' },
      { name: 'primaryColor', label: 'Main colour', type: 'color', hint: 'Used for buttons, links and highlights.' },
      { name: 'name', label: 'Site title', required: true, hint: 'Shown in the header when no logo is set, in emails and in the browser tab.' },
      { name: 'tagline', label: 'Tagline' },
    ],
  },
  {
    key: 'store', label: 'Store details', description: 'Name, contact details and currency shown across the storefront and emails.',
    fields: [
      { name: 'email', label: 'General email', type: 'email' },
      { name: 'supportEmail', label: 'Support email', type: 'email' },
      { name: 'phone', label: 'Phone' },
      { name: 'address', label: 'Business address', type: 'textarea' },
      { name: 'currency', label: 'Currency (ISO 4217)', hint: 'For example PKR or USD. Applies to new orders.' },
      { name: 'locale', label: 'Locale', placeholder: 'en-US' },
      { name: 'country', label: 'Default country (ISO)', placeholder: 'US' },
    ],
  },
  {
    key: 'homepage', label: 'Homepage', description: 'Hero copy, section order and the values strip.',
    fields: [
      { name: 'heroEyebrow', label: 'Hero eyebrow' },
      { name: 'heroTitle', label: 'Hero title', span: true, hint: 'The last word is set in italics.' },
      { name: 'heroSubtitle', label: 'Hero subtitle', type: 'textarea' },
      { name: 'heroCtaLabel', label: 'Button label' },
      { name: 'heroCtaLink', label: 'Button link' },
      { name: 'sections', label: 'Sections in order', type: 'tags', span: true, hint: 'Any of: featured, collections, new, bestsellers, values' },
    ],
    lists: [{ name: 'values', label: 'Values', addLabel: 'Add value', fields: [{ name: 'title', label: 'Title' }, { name: 'body', label: 'Text', type: 'textarea' }] }],
  },
  {
    key: 'navigation', label: 'Navigation', description: 'Header and footer menus.',
    lists: [{ name: 'main', label: 'Main menu', addLabel: 'Add link', fields: [{ name: 'label', label: 'Label' }, { name: 'href', label: 'Link', placeholder: '/category/apparel' }] }],
    json: [{ name: 'footer', label: 'Footer columns (JSON)', hint: 'An array of { "title": "...", "links": [{ "label": "...", "href": "..." }] }' }],
  },
  {
    key: 'seo', label: 'SEO', description: 'Default metadata for search engines and social sharing.',
    fields: [
      { name: 'title', label: 'Default title', span: true },
      { name: 'titleTemplate', label: 'Title template', hint: '%s is replaced by the page title.' },
      { name: 'ogImage', label: 'Social share image URL' },
      { name: 'description', label: 'Default description', type: 'textarea' },
    ],
  },
  {
    key: 'content', label: 'About & FAQ', description: 'Copy for the About and FAQ pages.',
    fields: [{ name: 'about', label: 'About page', type: 'textarea' }],
    lists: [{ name: 'faq', label: 'FAQ', addLabel: 'Add question', fields: [{ name: 'q', label: 'Question', span: true }, { name: 'a', label: 'Answer', type: 'textarea' }] }],
  },
  { key: 'policies', label: 'Policies', description: 'Privacy, terms, returns and shipping policies. Have these reviewed for your jurisdiction.', policies: true },
  {
    key: 'checkout', label: 'Checkout', description: 'Checkout behaviour and internal alert recipients. These settings are private.',
    fields: [
      { name: 'guestCheckout', label: 'Allow guest checkout', type: 'checkbox' },
      { name: 'abandonedCartReminders', label: 'Remind shoppers about items left in their bag', type: 'checkbox', hint: 'One email, 3 hours after a signed-in shopper leaves items in their bag. Only for shoppers who agreed to receive news from you.' },
      { name: 'lowStockAlertEmail', label: 'Operations alert email', type: 'email', hint: 'Used when ADMIN_NOTIFICATION_EMAIL is not set on the API.' },
    ],
  },
];

function SettingsSection({ section, initial, isPublic, canEdit, storeValue }: { section: SectionDef; initial: Row; isPublic: boolean; canEdit: boolean; storeValue: Row }) {
  const [values, setValues] = useState<Row>(initial);
  const [json, setJson] = useState<Record<string, string>>({});
  const [jsonError, setJsonError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  useEffect(() => {
    setValues(initial);
    setJson(Object.fromEntries((section.json ?? []).map((j) => [j.name, JSON.stringify(initial[j.name] ?? [], null, 2)])));
  }, [initial, section]);
  const target = section.key === 'branding' ? 'store' : section.key;
  const save = useAdminMutation<Row>((value) => ({ path: `/admin/settings/${target}`, method: 'PUT', body: { value: section.key === 'branding' ? { ...storeValue, ...value } : value, isPublic } }), {
    success: `${section.label} saved`,
    invalidate: ['settings'],
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
      queryClient.invalidateQueries({ queryKey: ['account'] });
    },
  });
  const submit = () => {
    setJsonError(null);
    const parsed: Row = { ...values };
    for (const j of section.json ?? []) {
      try {
        parsed[j.name] = JSON.parse(json[j.name] || '[]');
      } catch {
        setJsonError(`${j.label} is not valid JSON.`);
        return;
      }
    }
    save.mutate(parsed);
  };
  const policies = (section.policies ? (values as Record<string, { title: string; body: string }>) : {}) ?? {};
  return (
    <div className="stack">
      <p className="muted small">{section.description}</p>
      {section.fields && <div className="card"><FormFields fields={section.fields} values={values as FormValues} onChange={(n, v) => setValues({ ...values, [n]: v })} /></div>}
      {section.lists?.map((list) => (
        <div className="card stack" key={list.name}>
          <h2 className="card-title" style={{ margin: 0 }}>{list.label}</h2>
          <ListEditor items={(values[list.name] as Row[]) ?? []} fields={list.fields} addLabel={list.addLabel} onChange={(items) => setValues({ ...values, [list.name]: items })} />
        </div>
      ))}
      {section.json?.map((j) => (
        <div className="card" key={j.name}>
          <TextArea label={j.label} hint={j.hint} className="code" rows={12} value={json[j.name] ?? ''} onChange={(e) => setJson({ ...json, [j.name]: e.target.value })} spellCheck={false} style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }} />
        </div>
      ))}
      {section.policies && Object.entries(policies).map(([key, p]) => (
        <div className="card stack" key={key}>
          <span className="eyebrow">/policies/{key}</span>
          <TextField label="Title" value={p.title} onChange={(e) => setValues({ ...values, [key]: { ...p, title: e.target.value } })} />
          <TextArea label="Body" rows={8} value={p.body} onChange={(e) => setValues({ ...values, [key]: { ...p, body: e.target.value } })} />
        </div>
      ))}
      {jsonError && <Alert kind="danger">{jsonError}</Alert>}
      {canEdit ? (
        <div><Button onClick={submit} loading={save.isPending}>Save {section.label.toLowerCase()}</Button></div>
      ) : (
        <Alert kind="info">Only administrators can change store settings.</Alert>
      )}
    </div>
  );
}

export function Settings() {
  const [params, setParams] = useSearchParams();
  const { isAdmin } = useAuth();
  const active = params.get('tab') ?? 'branding';
  const { data, isPending } = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api<Record<string, { value: Row; isPublic: boolean }>>('/admin/settings') });
  const section = SECTIONS.find((s) => s.key === active) ?? SECTIONS[0];
  return (
    <>
      <AdminPageHead title="Settings" description="Store information, content, navigation and SEO. Changes publish to the storefront within a few minutes." />
      <div className="tabs" role="tablist">
        {SECTIONS.map((s) => <button key={s.key} role="tab" className="tab" aria-selected={s.key === section.key} onClick={() => setParams({ tab: s.key })}>{s.label}</button>)}
      </div>
      {isPending ? <PageLoader /> : (() => {
        const key = section.key === 'branding' ? 'store' : section.key;
        return <SettingsSection key={section.key} section={section} initial={data?.[key]?.value ?? {}} storeValue={data?.store?.value ?? {}} isPublic={data?.[key]?.isPublic ?? key !== 'checkout'} canEdit={isAdmin} />;
      })()}
      <DangerZone />
    </>
  );
}

function DangerZone() {
  const { profile, refreshProfile } = useAuth();
  const slug = useActiveStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const isOwner = profile?.stores.some((s) => s.slug === slug && s.is_owner);
  if (!isOwner || !slug) return null;
  const remove = async () => {
    setBusy(true);
    try {
      await api('/admin/store/delete', { method: 'POST', body: { confirm: typed } });
      activeStore.set(null);
      refreshProfile();
      toast('Store deleted');
      navigate('/stores', { replace: true });
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card danger-zone">
      <h2 className="h4">Danger zone</h2>
      <div className="danger-row">
        <div>
          <strong>Delete this store</strong>
          <p className="small muted">Deletes the store with all its products, orders and customers. This cannot be undone.</p>
        </div>
        <Button variant="danger" onClick={() => { setTyped(''); setOpen(true); }}>Delete store</Button>
      </div>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Delete this store?"
        width={460}
        footer={<><Button variant="outline" onClick={() => setOpen(false)}>Keep my store</Button><Button variant="danger" loading={busy} disabled={typed.trim().toLowerCase() !== slug.toLowerCase()} onClick={remove}>Delete forever</Button></>}
      >
        <div className="stack">
          <Alert kind="danger">Everything in this store is deleted for good: products, orders, customers and settings.</Alert>
          <TextField label={<>Type <strong className="mono">{slug}</strong> to confirm</>} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" data-autofocus />
        </div>
      </Modal>
    </section>
  );
}

export function EmailTemplates() {
  const [tab, setTab] = useState<'templates' | 'outbox'>('templates');
  return (
    <>
      <AdminPageHead title="Emails" description="Your customers get an email when they order, when you confirm or ship it, and when you refund. You get an email for every new order. Your logo, colours and store name are added automatically." />
      <EmailDeliveryBanner />
      <div className="tabs" role="tablist">
        <button role="tab" className="tab" aria-selected={tab === 'templates'} onClick={() => setTab('templates')}>Emails we send</button>
        <button role="tab" className="tab" aria-selected={tab === 'outbox'} onClick={() => setTab('outbox')}>Sent emails</button>
      </div>
      <div className="tab-panel" key={tab}>
        {tab === 'templates' ? <TemplateStudio base="/admin/email-templates" editable={false} /> : <EmailLog endpoint="/admin/email-outbox" retryBase="/admin/email-outbox" />}
      </div>
    </>
  );
}

export function AuditLog() {
  const list = useListParams();
  const { data, isPending } = useAdminList<any>('/admin/audit-logs', list.query, 50);
  const [open, setOpen] = useState<any>(null);
  return (
    <>
      <AdminPageHead title="Audit log" description="Every administrative change with who made it and from where." />
      <div className="admin-toolbar"><SearchInput value={list.get('q')} onChange={(q) => list.set({ q })} placeholder="Filter by entity, action or email" /></div>
      <DataTable
        pageInfo={data}
        list={list}
        rows={data?.items}
        loading={isPending}
        rowKey={(r) => String(r.id)}
        onRowClick={(r) => setOpen(r)}
        columns={[
          { key: 'created_at', header: 'When', render: (r) => <span className="small nowrap">{dateTime(r.created_at)}</span> },
          { key: 'actor_email', header: 'Who', primary: true, render: (r) => r.actor_email ?? 'System' },
          { key: 'action', header: 'Action', render: (r) => <span className="badge">{humanize(r.action)}</span> },
          { key: 'entity', header: 'Entity', render: (r) => <span className="small">{r.entity} <span className="mono tiny muted">{r.entity_id?.slice(0, 8)}</span></span> },
          { key: 'ip', header: 'IP', render: (r) => <span className="mono tiny">{r.ip ?? '—'}</span> },
        ]}
      />
      <Modal open={Boolean(open)} onClose={() => setOpen(null)} title="Audit entry" width={640}>
        <pre className="mono small" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', background: 'var(--paper-2)', padding: 16, borderRadius: 10 }}>{JSON.stringify(open, null, 2)}</pre>
      </Modal>
    </>
  );
}

export function Notifications() {
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery({ queryKey: ['admin', 'notifications', 'list'], queryFn: () => api<{ items: any[]; unread: number }>('/admin/notifications', { query: { pageSize: 100 } }) });
  const read = useAdminMutation(() => ({ path: '/admin/notifications/read', method: 'POST' }), { invalidate: ['notifications'], onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'notifications'] }) });
  if (isPending) return <PageLoader />;
  return (
    <>
      <AdminPageHead title="Notifications" actions={Boolean(data?.unread) && <Button variant="outline" onClick={() => read.mutate(undefined)}>Mark all read</Button>} />
      {data?.items.length ? (
        <div className="card" style={{ padding: 0 }}>
          {data.items.map((n) => (
            <Link key={n.id} to={n.link ? (n.link.startsWith('/') ? n.link.replace(/^\/admin\/?/, '/admin/') : `/admin/${n.link}`) : '#'} className="spread" style={{ padding: '14px 18px', borderBottom: '1px solid var(--line)', textDecoration: 'none' }}>
              <span className="cluster">
                <Icon name={n.type === 'low_stock' ? 'alert' : n.type === 'support' ? 'message' : 'box'} size={18} />
                <span style={{ fontWeight: n.read_at ? 400 : 700 }}>{n.title}</span>
                {n.body && <span className="small muted">{n.body}</span>}
              </span>
              <span className="tiny muted">{dateTime(n.created_at)}</span>
            </Link>
          ))}
        </div>
      ) : <EmptyState icon="bell" title="No notifications" />}
    </>
  );
}
