import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Checkbox, TextField } from '@/components/ui/Field';
import { Alert, EmptyState, PageLoader, StatusBadge, useToast } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { ConfirmDialog, Drawer, Modal } from '@/components/ui/Overlay';
import { api, apiUrl as API_URL } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { AdminPageHead } from './shared';

const SCOPES = [
  { value: 'read_products', label: 'Read products and stock' },
  { value: 'write_inventory', label: 'Change stock levels' },
  { value: 'read_orders', label: 'Read orders and customer addresses' },
  { value: 'write_orders', label: 'Mark orders as shipped' },
];

const EVENTS = [
  { value: 'order.created', label: 'New order placed' },
  { value: 'order.paid', label: 'Order paid' },
  { value: 'order.shipped', label: 'Order shipped' },
  { value: 'order.cancelled', label: 'Order cancelled' },
];

interface ApiKey { id: string; name: string; prefix: string; scopes: string[]; created_at: string; last_used_at: string | null }
interface Endpoint { id: string; url: string; events: string[]; is_active: boolean; created_at: string; secret_hint: string; failed_count: number; last_delivered_at: string | null }
interface Delivery { id: string; event: string; status: string; attempts: number; last_status: number | null; last_error: string | null; created_at: string; delivered_at: string | null }

function Secret({ label, value, note }: { label: string; value: string; note: string }) {
  const toast = useToast();
  return (
    <div className="stack" style={{ '--stack-gap': '8px' } as React.CSSProperties}>
      <Alert kind="warning"><strong>Copy it now.</strong> {note}</Alert>
      <div className="secret-box">
        <code className="mono">{value}</code>
        <Button size="sm" variant="outline" icon="clipboard" onClick={() => navigator.clipboard.writeText(value).then(() => toast(`${label} copied`), () => toast('Could not copy', 'error'))}>Copy</Button>
      </div>
    </div>
  );
}

function Choices({ options, value, onChange }: { options: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="stack" style={{ '--stack-gap': '6px' } as React.CSSProperties}>
      {options.map((o) => (
        <Checkbox key={o.value} label={<><strong className="small">{o.label}</strong> <span className="tiny muted mono">{o.value}</span></>} checked={value.includes(o.value)} onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value))} />
      ))}
    </div>
  );
}

function Keys() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery({ queryKey: ['admin', 'developers', 'keys'], queryFn: () => api<ApiKey[]>('/admin/developers/keys') });
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<string[]>(['read_products', 'read_orders']);
  const [created, setCreated] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<ApiKey & { key: string }>('/admin/developers/keys', { method: 'POST', body: { name, scopes } });
      setCreated(res.key);
      queryClient.invalidateQueries({ queryKey: ['admin', 'developers', 'keys'] });
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const close = () => { setCreating(false); setCreated(null); setName(''); };
  const revoke = async () => {
    if (!revoking) return;
    try {
      await api(`/admin/developers/keys/${revoking.id}`, { method: 'DELETE' });
      queryClient.invalidateQueries({ queryKey: ['admin', 'developers', 'keys'] });
      toast('Key revoked. Apps using it stop working now.');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
    setRevoking(null);
  };

  return (
    <section className="card stack">
      <div className="spread"><div><h2 className="card-title" style={{ margin: 0 }}>API keys</h2><p className="small muted" style={{ margin: '4px 0 0' }}>Let your own apps, a warehouse tool or an accountant read your products and orders.</p></div><Button icon="plus" onClick={() => setCreating(true)}>New key</Button></div>
      {isPending ? <PageLoader /> : data?.length ? (
        <div className="dev-list">
          {data.map((k) => (
            <div key={k.id} className="dev-row">
              <span className="dev-icon"><Icon name="lock" size={16} /></span>
              <div className="dev-main">
                <strong>{k.name}</strong>
                <span className="tiny muted"><span className="mono">{k.prefix}…</span> · created {dateTime(k.created_at)} · {k.last_used_at ? `last used ${dateTime(k.last_used_at)}` : 'never used'}</span>
                <span className="cluster" style={{ '--cluster-gap': '4px' } as React.CSSProperties}>{k.scopes.map((s) => <span key={s} className="badge mono">{s}</span>)}</span>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setRevoking(k)}>Revoke</Button>
            </div>
          ))}
        </div>
      ) : <EmptyState icon="lock" title="No API keys">Create a key when an app asks for one.</EmptyState>}
      <Modal open={creating} onClose={close} title={created ? 'Your new API key' : 'New API key'} width={520}
        footer={created ? <Button onClick={close}>Done</Button> : <><Button variant="outline" onClick={close}>Cancel</Button><Button type="submit" form="key-form" loading={busy} disabled={!name.trim() || !scopes.length}>Create key</Button></>}>
        {created ? <Secret label="Key" value={created} note="We only show this key once. Keep it secret, like a password." /> : (
          <form id="key-form" className="stack" onSubmit={create}>
            <TextField label="What is it for?" placeholder="Warehouse app" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            <div><span className="field-label">What can it do?</span><Choices options={SCOPES} value={scopes} onChange={setScopes} /></div>
            <p className="tiny muted" style={{ margin: 0 }}>Give each app only what it needs. You can revoke a key at any time.</p>
          </form>
        )}
      </Modal>
      <ConfirmDialog open={Boolean(revoking)} onClose={() => setRevoking(null)} onConfirm={revoke} danger title={`Revoke ${revoking?.name}?`} message="Any app using this key stops working straight away." confirmLabel="Revoke key" />
    </section>
  );
}

function Deliveries({ endpoint, onClose }: { endpoint: Endpoint | null; onClose: () => void }) {
  const toast = useToast();
  const { data, isPending, refetch } = useQuery({ queryKey: ['admin', 'developers', 'deliveries', endpoint?.id], queryFn: () => api<Delivery[]>(`/admin/developers/webhooks/${endpoint!.id}/deliveries`), enabled: Boolean(endpoint) });
  const retry = async (id: string) => {
    try {
      const res = await api<Delivery>(`/admin/developers/deliveries/${id}/retry`, { method: 'POST' });
      toast(res.status === 'delivered' ? 'Delivered' : 'Still failing. We will keep trying.', res.status === 'delivered' ? 'success' : 'error');
      refetch();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };
  return (
    <Drawer open={Boolean(endpoint)} onClose={onClose} title="Recent deliveries" width={520}>
      {isPending ? <PageLoader /> : data?.length ? (
        <div className="dev-list">
          {data.map((d) => (
            <div key={d.id} className="dev-row">
              <div className="dev-main">
                <span className="cluster" style={{ '--cluster-gap': '6px' } as React.CSSProperties}><strong className="mono small">{d.event}</strong><StatusBadge status={d.status} /></span>
                <span className="tiny muted">{dateTime(d.created_at)} · {d.attempts} attempt{d.attempts === 1 ? '' : 's'}{d.last_status ? ` · answered ${d.last_status}` : ''}</span>
                {d.last_error && d.status !== 'delivered' && <span className="tiny" style={{ color: '#b45309' }}>{d.last_error}</span>}
              </div>
              {d.status === 'failed' && d.event !== 'ping' && <Button size="sm" variant="outline" icon="refresh" onClick={() => retry(d.id)}>Retry</Button>}
            </div>
          ))}
        </div>
      ) : <p className="small muted">Nothing sent yet.</p>}
    </Drawer>
  );
}

function Webhooks() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery({ queryKey: ['admin', 'developers', 'webhooks'], queryFn: () => api<Endpoint[]>('/admin/developers/webhooks') });
  const [creating, setCreating] = useState(false);
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState<string[]>(['order.created', 'order.paid']);
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Endpoint | null>(null);
  const [removing, setRemoving] = useState<Endpoint | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'developers'] });

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('create');
    setError(null);
    try {
      const res = await api<Endpoint & { secret: string }>('/admin/developers/webhooks', { method: 'POST', body: { url: url.trim(), events } });
      setSecret(res.secret);
      refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const close = () => { setCreating(false); setSecret(null); setUrl(''); setError(null); };
  const test = async (endpoint: Endpoint) => {
    setBusy(endpoint.id);
    try {
      const res = await api<Delivery>(`/admin/developers/webhooks/${endpoint.id}/test`, { method: 'POST' });
      toast(res.status === 'delivered' ? `Test sent. Your server answered ${res.last_status}.` : `Test failed: ${res.last_error ?? 'no answer'}`, res.status === 'delivered' ? 'success' : 'error');
      refresh();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };
  const toggle = async (endpoint: Endpoint) => {
    try {
      await api(`/admin/developers/webhooks/${endpoint.id}`, { method: 'PATCH', body: { isActive: !endpoint.is_active } });
      refresh();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };
  const remove = async () => {
    if (!removing) return;
    try {
      await api(`/admin/developers/webhooks/${removing.id}`, { method: 'DELETE' });
      refresh();
      toast('Webhook removed');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
    setRemoving(null);
  };

  return (
    <section className="card stack">
      <div className="spread"><div><h2 className="card-title" style={{ margin: 0 }}>Webhooks</h2><p className="small muted" style={{ margin: '4px 0 0' }}>We send a message to your server the moment an order is placed, paid, shipped or cancelled.</p></div><Button icon="plus" onClick={() => setCreating(true)}>Add webhook</Button></div>
      {isPending ? <PageLoader /> : data?.length ? (
        <div className="dev-list">
          {data.map((w) => (
            <div key={w.id} className="dev-row" data-off={!w.is_active || undefined}>
              <span className="dev-icon"><Icon name="globe" size={16} /></span>
              <div className="dev-main">
                <strong className="mono small dev-url">{w.url}</strong>
                <span className="cluster" style={{ '--cluster-gap': '4px' } as React.CSSProperties}>{w.events.map((e) => <span key={e} className="badge mono">{e}</span>)}{!w.is_active && <span className="badge">paused</span>}{w.failed_count > 0 && <span className="badge badge-warning">{w.failed_count} failed</span>}</span>
                <span className="tiny muted">Signing secret {w.secret_hint} · {w.last_delivered_at ? `last delivered ${dateTime(w.last_delivered_at)}` : 'nothing delivered yet'}</span>
              </div>
              <span className="cluster" style={{ '--cluster-gap': '4px' } as React.CSSProperties}>
                <Button size="sm" variant="outline" loading={busy === w.id} onClick={() => test(w)}>Send test</Button>
                <Button size="sm" variant="ghost" onClick={() => setViewing(w)}>Deliveries</Button>
                <Button size="sm" variant="ghost" onClick={() => toggle(w)}>{w.is_active ? 'Pause' : 'Resume'}</Button>
                <Button size="sm" variant="ghost" icon="trash" aria-label="Remove webhook" onClick={() => setRemoving(w)} />
              </span>
            </div>
          ))}
        </div>
      ) : <EmptyState icon="globe" title="No webhooks">Add one to connect a courier, an accounting tool or Google Sheets through a service like Make or Zapier.</EmptyState>}
      <Modal open={creating} onClose={close} title={secret ? 'Webhook added' : 'Add webhook'} width={540}
        footer={secret ? <Button onClick={close}>Done</Button> : <><Button variant="outline" onClick={close}>Cancel</Button><Button type="submit" form="hook-form" loading={busy === 'create'} disabled={!url.trim() || !events.length}>Add webhook</Button></>}>
        {secret ? <Secret label="Signing secret" value={secret} note="Use it on your server to check that messages really come from StoreKholo. We only show it once." /> : (
          <form id="hook-form" className="stack" onSubmit={create}>
            {error && <Alert kind="danger">{error}</Alert>}
            <TextField label="Your server address" placeholder="https://example.com/storekholo" type="url" maxLength={500} value={url} onChange={(e) => setUrl(e.target.value)} autoFocus />
            <div><span className="field-label">Send me</span><Choices options={EVENTS} value={events} onChange={setEvents} /></div>
          </form>
        )}
      </Modal>
      <Deliveries endpoint={viewing} onClose={() => setViewing(null)} />
      <ConfirmDialog open={Boolean(removing)} onClose={() => setRemoving(null)} onConfirm={remove} danger title="Remove this webhook?" message="We stop sending messages to this address." confirmLabel="Remove" />
    </section>
  );
}

function Docs() {
  const base = API_URL.replace(/\/$/, '');
  return (
    <section className="card stack">
      <h2 className="card-title" style={{ margin: 0 }}>Quick start</h2>
      <p className="small muted" style={{ margin: 0 }}>Send your key in the <span className="mono">X-Api-Key</span> header. Lists return <span className="mono">items</span> with <span className="mono">page</span> and <span className="mono">pageSize</span> (up to 100). Each key can make 120 requests a minute.</p>
      <pre className="code-block">{`curl ${base}/v1/orders?status=confirmed \\
  -H "X-Api-Key: skh_live_..."`}</pre>
      <div className="dev-endpoints">
        {[
          ['GET', '/v1/products', 'read_products'],
          ['GET', '/v1/products/{id}', 'read_products'],
          ['PATCH', '/v1/variants/{id}/stock', 'write_inventory'],
          ['GET', '/v1/orders', 'read_orders'],
          ['GET', '/v1/orders/{id}', 'read_orders'],
          ['POST', '/v1/orders/{id}/fulfil', 'write_orders'],
        ].map(([m, p, s]) => <div key={p + m} className="dev-endpoint"><span className="badge mono">{m}</span><span className="mono small">{p}</span><span className="tiny muted mono">{s}</span></div>)}
      </div>
      <h3 className="h4" style={{ margin: '8px 0 0' }}>Check that a webhook is really from us</h3>
      <p className="small muted" style={{ margin: 0 }}>Each message has <span className="mono">X-StoreKholo-Timestamp</span> and <span className="mono">X-StoreKholo-Signature</span>. Rebuild the signature from the timestamp and the raw body with your signing secret and compare. Reject messages older than 5 minutes. Answer with any 2xx status within 8 seconds; otherwise we retry up to 6 times over about 20 hours.</p>
      <pre className="code-block">{`const crypto = require('crypto');
const expected = 'sha256=' + crypto.createHmac('sha256', SIGNING_SECRET)
  .update(timestamp + '.' + rawBody).digest('hex');
const ok = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));`}</pre>
    </section>
  );
}

export function Developers() {
  return (
    <>
      <AdminPageHead title="Developers" description="Connect other apps to your store with API keys and webhooks. Only the store owner can see this page." />
      <div className="stack" style={{ maxWidth: 980, '--stack-gap': 'var(--space-5)' } as React.CSSProperties}>
        <Keys />
        <Webhooks />
        <Docs />
      </div>
    </>
  );
}
