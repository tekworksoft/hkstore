import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { Checkbox, TextField } from '@/components/ui/Field';
import { Alert, EmptyState, PageLoader, StatusBadge, useToast } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { dateTime, number } from '@/lib/format';
import { Page } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { FilterSelect, SearchInput, useListParams } from '@/pages/admin/shared';

export interface EmailTemplate {
  key: string;
  name: string;
  subject: string;
  html: string;
  is_active: boolean;
  updated_at?: string;
}

export interface EmailStatus {
  workerEnabled: boolean;
  provider: 'brevo' | 'log-only';
  senderEmail: string;
  senderName: string;
  dailyLimit: number;
  platformRecipients: string[] | string;
  queued: number;
  failed: number;
  dead: number;
  sent_today: number;
  last_error: string | null;
  last_sent: string | null;
  problems: string[];
}

export const EMAIL_GROUPS: { id: string; title: string; description: string; match: (key: string) => boolean }[] = [
  { id: 'customer', title: 'Customer emails', description: 'Sent to shoppers when they order, pay, get a shipment or a refund.', match: (k) => !k.startsWith('platform_') && !k.startsWith('admin_') && k !== 'low_stock' && k !== 'team_added' },
  { id: 'owner', title: 'Store owner alerts', description: 'Sent to the store owner about new orders, messages and low stock.', match: (k) => k.startsWith('admin_') || k === 'low_stock' || k === 'team_added' },
  { id: 'platform', title: 'Platform emails', description: 'Sent by the platform to store owners and the platform team about stores, plans and payments.', match: (k) => k.startsWith('platform_') },
];

const OUTBOX_STATUSES = [
  { value: 'queued', label: 'Waiting to send' },
  { value: 'sent', label: 'Sent' },
  { value: 'failed', label: 'Failed, retrying' },
  { value: 'dead', label: 'Failed, stopped' },
];

export function variablesOf(template: Pick<EmailTemplate, 'subject' | 'html'>) {
  const found = new Map<string, boolean>();
  for (const m of `${template.subject} ${template.html}`.matchAll(/\{\{(\{)?\s*([\w.]+)\s*\}?\}\}/g)) found.set(m[2], Boolean(m[1]));
  for (const k of ['storeName', 'siteUrl']) if (!found.has(k)) found.set(k, false);
  return [...found.entries()].map(([name, raw]) => ({ name, raw }));
}

function deliveryLabel(r: any) {
  if (r.status === 'sent' && r.provider_message_id === 'log-only') return 'logged';
  if (r.status === 'failed' && r.gave_up) return 'stopped';
  return r.status;
}

export function EmailLog({ endpoint, retryBase, showStore }: { endpoint: string; retryBase: string; showStore?: boolean }) {
  const list = useListParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const params = { pageSize: '25', ...Object.fromEntries(Object.entries(list.query).filter(([k]) => ['page', 'pageSize', 'q', 'status', 'sort', 'direction', 'template'].includes(k))) };
  const { data, isPending, isFetching } = useQuery({
    queryKey: ['email-log', endpoint, params],
    queryFn: () => api<Page<any>>(endpoint, { query: params }),
    placeholderData: keepPreviousData,
    refetchInterval: 10_000,
  });
  const retry = useMutation({
    mutationFn: (id: string) => api(`${retryBase}/${id}/retry`, { method: 'POST' }),
    onSuccess: () => {
      toast('Queued to send again');
      queryClient.invalidateQueries({ queryKey: ['email-log'] });
      queryClient.invalidateQueries({ queryKey: ['email-status'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  return (
    <>
      <div className="admin-toolbar">
        <SearchInput value={list.get('q')} onChange={(q) => list.set({ q })} placeholder={showStore ? 'Recipient, email type or store' : 'Recipient or email type'} />
        <FilterSelect label="Status" value={list.get('status')} options={OUTBOX_STATUSES} onChange={(status) => list.set({ status })} />
        <span className={`live-dot${isFetching ? ' is-busy' : ''}`} title="Refreshes every 10 seconds">Live</span>
      </div>
      <DataTable
        id={`email-log${showStore ? '-platform' : ''}`}
        exportName="email-log"
        pageInfo={data}
        list={list}
        rows={data?.items}
        loading={isPending}
        rowKey={(r) => r.id}
        columns={[
          { key: 'created_at', header: 'Queued', sortKey: 'created', render: (r) => <span className="small nowrap">{dateTime(r.created_at)}</span> },
          { key: 'to_email', header: 'Recipient', primary: true, sortKey: 'to', render: (r) => <span><strong>{r.to_email}</strong>{r.to_name && <><br /><span className="tiny muted">{r.to_name}</span></>}</span> },
          { key: 'template_key', header: 'Email', sortKey: 'template', render: (r) => <span><span className="small">{r.template_name ?? r.template_key}</span><br /><span className="mono tiny muted">{r.template_key}</span></span> },
          ...(showStore ? [{ key: 'store_name', header: 'Store', render: (r: any) => <span className="small">{r.store_name ?? 'Platform'}</span> }] : []),
          { key: 'status', header: 'Status', sortKey: 'status', render: (r) => <StatusBadge status={deliveryLabel(r)} /> },
          { key: 'sent_at', header: 'Sent', sortKey: 'sent', hideOnMobile: true, render: (r) => <span className="small nowrap">{r.sent_at ? dateTime(r.sent_at) : '—'}</span> },
          { key: 'last_error', header: 'Problem', hidden: !showStore, render: (r) => <span className="tiny muted">{r.last_error ?? '—'}</span> },
          {
            key: 'actions',
            header: '',
            align: 'right',
            render: (r) => (r.status === 'failed' ? <Button size="sm" variant="outline" icon="refresh" loading={retry.isPending && retry.variables === r.id} onClick={() => retry.mutate(r.id)}>Retry</Button> : null),
          },
        ]}
        empty={<EmptyState icon="mail" title="No emails yet">Emails appear here as soon as something happens, for example when an order is placed.</EmptyState>}
      />
    </>
  );
}

export function DeliveryStatusPanel() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { profile } = useAuth();
  const [to, setTo] = useState('');
  const { data, isPending } = useQuery({ queryKey: ['email-status'], queryFn: () => api<EmailStatus>('/platform/admin/email/status'), refetchInterval: 15_000 });
  const test = useMutation({
    mutationFn: () => api<{ delivery: string }>('/platform/admin/email/test', { method: 'POST', body: { to: to || profile?.email } }),
    onSuccess: (r) => toast(r.delivery === 'brevo' ? 'Test email sent. Check your inbox (and spam folder).' : 'Brevo is not set up yet, so the test was only written to the server log.', r.delivery === 'brevo' ? 'success' : 'error'),
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const process = useMutation({
    mutationFn: () => api<{ processed: number }>('/platform/admin/email/process', { method: 'POST' }),
    onSuccess: (r) => {
      toast(r.processed ? `Sent ${r.processed} waiting email${r.processed === 1 ? '' : 's'}` : 'Nothing was waiting to send');
      queryClient.invalidateQueries({ queryKey: ['email-log'] });
      queryClient.invalidateQueries({ queryKey: ['email-status'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  if (isPending || !data) return <PageLoader />;
  const healthy = data.problems.length === 0;
  const recipients = Array.isArray(data.platformRecipients) ? data.platformRecipients.join(', ') : 'every super admin';
  return (
    <div className="stack" style={{ '--stack-gap': '16px' } as React.CSSProperties}>
      <div className={`email-health ${healthy ? 'is-ok' : 'is-warn'}`}>
        <span className="email-health-icon"><Icon name={healthy ? 'check' : 'alert'} size={22} /></span>
        <div>
          <strong>{healthy ? 'Emails are being delivered' : 'Emails need your attention'}</strong>
          <p className="small muted">{healthy ? `Sending as ${data.senderName} <${data.senderEmail}> through Brevo.` : 'Fix the items below, then restart the API. Emails already waiting will be sent automatically.'}</p>
        </div>
      </div>
      {!healthy && (
        <ol className="email-problems">
          {data.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ol>
      )}
      <div className="stat-tiles">
        <div className="stat-tile"><span>Sent in the last 24 hours</span><strong>{number(data.sent_today)}<small> / {number(data.dailyLimit)}</small></strong><div className="meter"><i style={{ width: `${Math.min(100, (data.sent_today / Math.max(1, data.dailyLimit)) * 100)}%` }} /></div></div>
        <div className="stat-tile"><span>Waiting to send</span><strong>{number(data.queued)}</strong></div>
        <div className="stat-tile"><span>Failed, retrying</span><strong>{number(data.failed)}</strong></div>
        <div className={`stat-tile${data.dead ? ' is-danger' : ''}`}><span>Failed, stopped</span><strong>{number(data.dead)}</strong></div>
      </div>
      <div className="email-setup card">
        <div className="email-setup-grid">
          <div>
            <p className="label-sm">Sender</p>
            <p><strong>{data.senderName}</strong> &lt;{data.senderEmail}&gt;</p>
            <p className="label-sm">Platform alerts go to</p>
            <p>{recipients}</p>
            <p className="label-sm">Last email sent</p>
            <p>{data.last_sent ? dateTime(data.last_sent) : 'Not yet'}</p>
          </div>
          <div className="stack" style={{ '--stack-gap': '10px' } as React.CSSProperties}>
            <TextField label="Send a test email to" type="email" placeholder={profile?.email ?? 'you@example.com'} value={to} onChange={(e) => setTo(e.target.value)} />
            <div className="cluster">
              <Button icon="mail" onClick={() => test.mutate()} loading={test.isPending}>Send test</Button>
              <Button variant="outline" icon="refresh" onClick={() => process.mutate()} loading={process.isPending}>Send waiting emails now</Button>
            </div>
          </div>
        </div>
        <details className="email-howto">
          <summary>How to set up email delivery</summary>
          <ol>
            <li>Create a free account at Brevo and verify your sending domain (for example <code>mail.storekholo.pk</code>) or a sender address.</li>
            <li>In Brevo open <em>SMTP &amp; API → API keys</em> and create an API key. It starts with <code>xkeysib-</code>. The SMTP password does not work here.</li>
            <li>On the API server set <code>BREVO_API_KEY</code>, <code>BREVO_SENDER_EMAIL</code> (a verified address), <code>BREVO_SENDER_NAME</code> and optionally <code>ADMIN_NOTIFICATION_EMAIL</code>. Leave <code>EMAIL_WORKER_ENABLED</code> unset or set it to <code>true</code>.</li>
            <li>Restart the API and press <em>Send test</em> above.</li>
          </ol>
        </details>
      </div>
    </div>
  );
}

function useDebounced<T>(value: T, ms = 400) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function EmailPreviewFrame({ html, subject, from }: { html?: string; subject?: string; from?: string }) {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  return (
    <div className="mail-preview">
      <div className="mail-preview-bar">
        <div className="mail-preview-meta">
          <span className="mail-avatar">{(from ?? 'S').charAt(0).toUpperCase()}</span>
          <div>
            <strong className="small">{from ?? 'Your store'}</strong>
            <p className="tiny muted mail-subject">{subject ?? '…'}</p>
          </div>
        </div>
        <div className="segmented" role="group" aria-label="Preview size">
          <button type="button" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}>Desktop</button>
          <button type="button" aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')}>Phone</button>
        </div>
      </div>
      <div className="mail-preview-stage">
        {html ? <iframe className={`mail-frame is-${device}`} title="Email preview" sandbox="" srcDoc={html} /> : <PageLoader />}
      </div>
    </div>
  );
}

export function TemplateStudio({ base, editable }: { base: string; editable: boolean }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { profile } = useAuth();
  const { data, isPending } = useQuery({ queryKey: ['email-templates', base], queryFn: () => api<EmailTemplate[]>(base) });
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<EmailTemplate | null>(null);
  const [filter, setFilter] = useState('');
  const [testTo, setTestTo] = useState('');
  const [showCode, setShowCode] = useState(editable);
  const htmlRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!activeKey && data?.length) setActiveKey(data[0].key);
  }, [data, activeKey]);
  useEffect(() => {
    const t = data?.find((x) => x.key === activeKey);
    if (t) setDraft({ ...t });
  }, [activeKey, data]);

  const saved = data?.find((x) => x.key === activeKey);
  const dirty = Boolean(draft && saved && (draft.subject !== saved.subject || draft.html !== saved.html || draft.is_active !== saved.is_active));
  const debounced = useDebounced(draft ? { key: draft.key, subject: draft.subject, html: draft.html } : null);

  const preview = useQuery({
    queryKey: ['email-preview', base, debounced],
    enabled: Boolean(debounced),
    queryFn: () =>
      editable
        ? api<{ subject: string; html: string }>(`${base}/${debounced!.key}/preview`, { method: 'POST', body: { subject: debounced!.subject, html: debounced!.html } })
        : api<{ subject: string; html: string }>(`${base}/${debounced!.key}/preview`),
    placeholderData: keepPreviousData,
  });

  const save = useMutation({
    mutationFn: () => api(`${base}/${draft!.key}`, { method: 'PUT', body: { subject: draft!.subject, html: draft!.html, isActive: draft!.is_active } }),
    onSuccess: () => {
      toast('Template saved');
      queryClient.invalidateQueries({ queryKey: ['email-templates', base] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const test = useMutation({
    mutationFn: () => api<{ delivery: string }>(`${base}/${draft!.key}/test`, { method: 'POST', body: { to: testTo || profile?.email, ...(editable ? { subject: draft!.subject, html: draft!.html } : {}) } }),
    onSuccess: (r) => toast(r.delivery === 'brevo' ? 'Test email sent' : 'Email delivery is not set up yet, so the test was only logged', r.delivery === 'brevo' ? 'success' : 'error'),
    onError: (e: Error) => toast(e.message, 'error'),
  });

  const insert = (token: string) => {
    if (!draft) return;
    const el = htmlRef.current;
    if (!el) return setDraft({ ...draft, html: draft.html + token });
    const start = el.selectionStart ?? draft.html.length;
    const end = el.selectionEnd ?? start;
    const html = draft.html.slice(0, start) + token + draft.html.slice(end);
    setDraft({ ...draft, html });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const groups = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    const rows = (data ?? []).filter((t) => !needle || `${t.name} ${t.key} ${t.subject}`.toLowerCase().includes(needle));
    return EMAIL_GROUPS.map((g) => ({ ...g, items: rows.filter((t) => g.match(t.key)) })).filter((g) => g.items.length);
  }, [data, filter]);

  if (isPending) return <PageLoader />;
  if (!data?.length) return <EmptyState icon="mail" title="No email templates" />;

  return (
    <div className="studio">
      <aside className="studio-list">
        <div className="dt-search">
          <Icon name="search" size={16} />
          <input className="input input-sm" type="search" placeholder="Find an email" aria-label="Find an email" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>
        {groups.map((g) => (
          <div key={g.id} className="studio-group">
            <p className="studio-group-title" title={g.description}>{g.title}</p>
            {g.items.map((t) => (
              <button key={t.key} type="button" className="studio-item" aria-current={t.key === activeKey ? 'true' : undefined} onClick={() => (dirty && !confirm('Discard unsaved changes?') ? null : setActiveKey(t.key))}>
                <span className={`studio-dot${t.is_active ? '' : ' is-off'}`} />
                <span className="studio-item-text">
                  <strong>{t.name.replace(/^(Platform|Store owner): /, '')}</strong>
                  <span className="tiny muted">{t.subject}</span>
                </span>
              </button>
            ))}
          </div>
        ))}
      </aside>

      {draft && (
        <section className="studio-main" key={draft.key}>
          <header className="studio-head">
            <div>
              <h2>{draft.name}</h2>
              <p className="small muted">{EMAIL_GROUPS.find((g) => g.match(draft.key))?.description}</p>
            </div>
            <div className="cluster">
              {editable && <Checkbox label="Send this email" checked={draft.is_active} onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })} />}
              {editable && (
                <>
                  <Button variant="ghost" disabled={!dirty} onClick={() => saved && setDraft({ ...saved })}>Undo changes</Button>
                  <Button icon="check" disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>Save</Button>
                </>
              )}
            </div>
          </header>

          <div className={`studio-body${showCode ? '' : ' is-preview-only'}`}>
            {showCode && (
              <div className="studio-editor">
                <TextField label="Subject line" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} disabled={!editable} hint="Shown in the inbox. Keep it under 60 characters." />
                <div className="field">
                  <span className="field-label">Insert a detail</span>
                  <div className="chips">
                    {variablesOf(draft).map((v) => (
                      <button key={v.name} type="button" className="chip" disabled={!editable} onClick={() => insert(v.raw ? `{{{${v.name}}}}` : `{{${v.name}}}`)} title={v.raw ? 'Inserts a ready-made block (table or address)' : 'Inserts the value, for example the order number'}>
                        {v.raw ? <Icon name="grid" size={12} /> : <Icon name="plus" size={12} />}
                        {v.name}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="field">
                  <span className="field-label">Email body (HTML)</span>
                  <textarea ref={htmlRef} className="input code-editor" spellCheck={false} value={draft.html} onChange={(e) => setDraft({ ...draft, html: e.target.value })} disabled={!editable} rows={18} />
                  <span className="field-hint">Ready-made pieces: <code>.pill</code>, <code>h1</code>, <code>.lead</code>, <code>.panel</code>, <code>.btn</code> inside <code>.btn-wrap</code>, <code>ul.check</code>, <code>blockquote</code>. The logo, colours and footer are added automatically.</span>
                </label>
              </div>
            )}
            <div className="studio-preview">
              <EmailPreviewFrame html={preview.data?.html} subject={preview.data?.subject} from={draft.name.startsWith('Platform') ? undefined : 'Sample Store'} />
              {preview.isError && <Alert kind="danger">{(preview.error as Error).message}</Alert>}
            </div>
          </div>

          <footer className="studio-foot">
            {editable && (
              <button type="button" className="link-btn small" onClick={() => setShowCode(!showCode)}>
                {showCode ? 'Hide the editor' : 'Show the editor'}
              </button>
            )}
            <div className="cluster studio-test">
              <TextField label="Send a test to" type="email" placeholder={profile?.email ?? 'you@example.com'} value={testTo} onChange={(e) => setTestTo(e.target.value)} />
              <Button variant="outline" icon="mail" onClick={() => test.mutate()} loading={test.isPending}>Send test</Button>
            </div>
          </footer>
        </section>
      )}
    </div>
  );
}

export function EmailDeliveryBanner() {
  const { data } = useQuery({ queryKey: ['email-status', 'store'], queryFn: () => api<{ sending: boolean; problems: string[] }>('/admin/email-status'), staleTime: 60_000 });
  if (!data || data.sending) return null;
  return <Alert kind="warning">{data.problems[0]}</Alert>;
}
