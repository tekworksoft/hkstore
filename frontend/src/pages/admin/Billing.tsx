import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { SelectField, TextField } from '@/components/ui/Field';
import { Alert, PageLoader, StatusBadge, useToast } from '@/components/ui/Feedback';
import { Icon, IconName } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { date, dateTime, isYearly, money, period, planBaseName, yearlySaving } from '@/lib/format';
import { PaymentMethod, Plan, StoreStatus } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { AdminPageHead } from './shared';

interface BillingData {
  store: { id: string; slug: string; name: string; status: StoreStatus; current_period_end: string | null; suspended_reason: string | null; plan_id: string | null; plan_name: string | null; plan_price: number | null; plan_currency: string | null; is_trial?: boolean; max_products: number | null; max_staff: number | null; custom_domain_allowed: boolean; product_count: number; staff_count: number };
  payments: { id: string; amount: number; currency: string; method: string; reference: string | null; status: string; review_note: string | null; created_at: string; period_end: string | null; plan_name: string | null; has_receipt: boolean }[];
  plans: Plan[];
  paymentMethods: { instructions?: string; methods: PaymentMethod[] };
}

const STATUS_COPY: Record<StoreStatus, { kind: 'info' | 'warning' | 'success' | 'danger'; title: string; body: string }> = {
  pending_payment: { kind: 'warning', title: 'Your store is waiting for payment', body: 'Send the plan amount to one of the accounts below and upload your receipt. Shoppers can visit your store once the payment is approved.' },
  pending_review: { kind: 'info', title: 'We are checking your payment', body: 'Thanks! Your receipt is with our team. You will get an email as soon as your store is open, usually within a few hours.' },
  active: { kind: 'success', title: 'Your store is open', body: 'Renew before your plan ends to keep your store online without interruption.' },
  suspended: { kind: 'danger', title: 'Your store is closed', body: 'Pay for a plan below to reopen it. Your products, orders and settings are kept safe.' },
  cancelled: { kind: 'danger', title: 'Your store is cancelled', body: 'Contact support if you want to reopen it.' },
};

function Copy({ value }: { value: string }) {
  const toast = useToast();
  return (
    <button type="button" className="icon-btn" style={{ width: 32, height: 32 }} aria-label={`Copy ${value}`} onClick={() => navigator.clipboard?.writeText(value).then(() => toast('Copied'))}>
      <Icon name="clipboard" size={16} />
    </button>
  );
}

export function Billing() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery({ queryKey: ['admin', 'billing'], queryFn: () => api<BillingData>('/admin/billing') });
  const [planId, setPlanId] = useState('');
  const [yearly, setYearly] = useState(false);
  const [method, setMethod] = useState('');
  const [reference, setReference] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (data && !planId) {
      const current = data.plans.find((p) => p.id === data.store.plan_id);
      setPlanId(current?.id ?? data.plans[0]?.id ?? '');
      if (current) setYearly(isYearly(current));
    }
    if (data && !method) setMethod(data.paymentMethods.methods[0]?.id ?? '');
  }, [data, planId, method]);
  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const plan = useMemo(() => data?.plans.find((p) => p.id === planId), [data, planId]);
  const chosen = data?.paymentMethods.methods.find((m) => m.id === method);
  const waiting = data?.payments.some((p) => p.status === 'submitted');

  const submit = useMutation({
    mutationFn: () => {
      const form = new FormData();
      form.set('planId', planId);
      form.set('method', method);
      form.set('amount', String(plan?.price ?? 0));
      if (reference) form.set('reference', reference);
      if (file) form.set('file', file);
      return api('/admin/billing/payments', { method: 'POST', body: form });
    },
    onSuccess: () => {
      toast('Receipt submitted. We will email you once it is verified.');
      setFile(null);
      setReference('');
      queryClient.invalidateQueries({ queryKey: ['admin', 'billing'] });
      queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  const openReceipt = async (id: string) => {
    const res = await api<Response>(`/platform/payments/${id}/receipt`, { raw: true });
    window.open(URL.createObjectURL(await res.blob()), '_blank', 'noopener');
  };

  if (isPending || !data) return <PageLoader />;
  const copy = STATUS_COPY[data.store.status];
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!file) return toast('Attach a photo or screenshot of your receipt.', 'error');
    submit.mutate();
  };

  return (
    <>
      <AdminPageHead title="Plan and billing" description="Pay for your plan with bank transfer, Easypaisa or JazzCash. We verify each payment by hand." />
      <div className="billing-status" data-kind={copy.kind}>
        <div className="stack" style={{ '--stack-gap': '4px' } as React.CSSProperties}>
          <strong>{copy.title}</strong>
          <span className="small">{data.store.suspended_reason && data.store.status === 'suspended' ? data.store.suspended_reason : data.store.is_trial && data.store.status === 'active' ? 'You are on the free trial. Choose a paid plan below before it ends to keep your store open.' : copy.body}</span>
        </div>
        <div className="billing-status-meta small">
          <span>Plan: <strong>{data.store.plan_name ?? '—'}</strong></span>
          {data.store.current_period_end && <span>{data.store.status === 'active' ? (data.store.is_trial ? 'Trial ends' : 'Renews') : 'Ended'}: <strong>{date(data.store.current_period_end)}</strong></span>}
        </div>
      </div>

      <PlanUsage store={data.store} />

      {isAdmin && !waiting && (
        <form className="billing-grid" onSubmit={onSubmit}>
          <div className="card stack">
            <h2 className="card-title" style={{ margin: 0 }}>1. Choose your plan</h2>
            <div className="billing-plans" role="radiogroup" aria-label="Plan">
              {data.plans.some(isYearly) && (
                <div className="billing-toggle" role="group" aria-label="Billing period" style={{ justifySelf: 'start', margin: 0 }}>
                  <button type="button" aria-pressed={!yearly} onClick={() => { setYearly(false); const m = data.plans.find((x) => !isYearly(x) && planBaseName(x.name) === planBaseName(data.plans.find((y) => y.id === planId)?.name ?? '')); if (m) setPlanId(m.id); }}>Monthly</button>
                  <button type="button" aria-pressed={yearly} onClick={() => { setYearly(true); const m = data.plans.find((x) => isYearly(x) && planBaseName(x.name) === planBaseName(data.plans.find((y) => y.id === planId)?.name ?? '')); if (m) setPlanId(m.id); }}>Yearly <span>2 months free</span></button>
                </div>
              )}
              {data.plans.filter((p) => !data.plans.some(isYearly) || isYearly(p) === yearly).map((p) => (
                <label key={p.id} className="billing-plan" data-selected={p.id === planId}>
                  <input type="radio" name="plan" value={p.id} checked={p.id === planId} onChange={() => setPlanId(p.id)} />
                  <span className="stack" style={{ '--stack-gap': '2px' } as React.CSSProperties}>
                    <strong>{planBaseName(p.name)}{yearlySaving(p, data.plans) && <span className="billing-save"> · save {money(yearlySaving(p, data.plans)!.saving, p.currency)}</span>}</strong>
                    <span className="tiny muted">per {period(p.duration_days)} · {p.max_products ? `${p.max_products.toLocaleString()} products` : 'Unlimited products'} · {p.max_staff === null || p.max_staff === undefined ? 'unlimited team' : p.max_staff === 0 ? 'no team' : `${p.max_staff} team`} · {p.custom_domain ? 'own domain' : 'free address only'}</span>
                  </span>
                  <strong className="billing-plan-price">{money(p.price, p.currency)}</strong>
                </label>
              ))}
            </div>

            <h2 className="card-title" style={{ margin: 0 }}>2. Send the payment</h2>
            {data.paymentMethods.instructions && <p className="small muted">{data.paymentMethods.instructions}</p>}
            <div className="tabs" role="tablist" aria-label="Payment method">
              {data.paymentMethods.methods.map((m) => (
                <button type="button" key={m.id} role="tab" className="tab" aria-selected={m.id === method} onClick={() => setMethod(m.id)}>{m.title}</button>
              ))}
            </div>
            {chosen && (
              <div className="pay-method">
                <div className="stack" style={{ '--stack-gap': '10px' } as React.CSSProperties}>
                  <div className="pay-amount">Send <strong>{plan ? money(plan.price, plan.currency) : '—'}</strong></div>
                  {chosen.bank && <div className="pay-row"><span>Bank</span><strong>{chosen.bank}</strong></div>}
                  {chosen.accountName && <div className="pay-row"><span>Account title</span><strong>{chosen.accountName}</strong></div>}
                  {chosen.accountNumber && <div className="pay-row"><span>{chosen.type === 'bank' ? 'Account number' : 'Mobile account'}</span><strong className="mono">{chosen.accountNumber}</strong><Copy value={chosen.accountNumber} /></div>}
                  {chosen.iban && <div className="pay-row"><span>IBAN</span><strong className="mono">{chosen.iban}</strong><Copy value={chosen.iban} /></div>}
                  {chosen.note && <p className="tiny muted">{chosen.note}</p>}
                  <p className="tiny muted">Write your store address <strong>{data.store.slug}</strong> in the payment note if your app allows it.</p>
                </div>
                {chosen.qrUrl ? (
                  <figure className="pay-qr">
                    <img src={chosen.qrUrl} alt={`${chosen.title} QR code`} />
                    <figcaption className="tiny muted">Scan to pay</figcaption>
                  </figure>
                ) : null}
              </div>
            )}
          </div>

          <div className="card stack">
            <h2 className="card-title" style={{ margin: 0 }}>3. Upload your receipt</h2>
            <label className="receipt-drop" data-has={Boolean(file)}>
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              {preview ? <img src={preview} alt="Receipt preview" /> : (
                <span className="stack" style={{ '--stack-gap': '6px', alignItems: 'center' } as React.CSSProperties}>
                  <Icon name="upload" size={28} />
                  <strong>Add a screenshot or photo</strong>
                  <span className="tiny muted">JPG, PNG or WebP, up to 8 MB</span>
                </span>
              )}
            </label>
            {file && <Button variant="ghost" size="sm" icon="trash" onClick={() => setFile(null)} style={{ alignSelf: 'flex-start' }}>Remove</Button>}
            <TextField label="Transaction ID (optional)" placeholder="e.g. TID 0123456789" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={120} />
            <SelectField label="Paid with" value={method} onChange={(e) => setMethod(e.target.value)} options={data.paymentMethods.methods.map((m) => ({ value: m.id, label: m.title }))} />
            <Button type="submit" variant="accent" block loading={submit.isPending} disabled={!plan || !method}>Submit for verification</Button>
            <p className="tiny muted">We only use your receipt to confirm the payment. It is visible to you and the platform team.</p>
          </div>
        </form>
      )}
      {!isAdmin && <Alert kind="info">Only the store owner can manage billing.</Alert>}
      {waiting && <Alert kind="info">Your latest receipt is waiting for review. You can submit another payment once it has been checked.</Alert>}

      <h2 className="h4" style={{ marginTop: 'var(--space-6)' }}>Payment history</h2>
      <DataTable
        rows={data.payments}
        rowKey={(p) => p.id}
        columns={[
          { key: 'created_at', header: 'Submitted', render: (p) => <span className="small nowrap">{dateTime(p.created_at)}</span> },
          { key: 'plan_name', header: 'Plan', primary: true, render: (p) => <strong>{p.plan_name}</strong> },
          { key: 'amount', header: 'Amount', align: 'right', render: (p) => money(p.amount, p.currency) },
          { key: 'method', header: 'Method' },
          { key: 'status', header: 'Status', render: (p) => <span className="stack" style={{ '--stack-gap': '2px' } as React.CSSProperties}><StatusBadge status={p.status} />{p.review_note && <span className="tiny muted">{p.review_note}</span>}</span> },
          { key: 'receipt', header: '', align: 'right', render: (p) => p.has_receipt && <Button size="sm" variant="ghost" icon="eye" onClick={() => openReceipt(p.id)}>Receipt</Button> },
        ]}
        empty={<p className="muted small" style={{ padding: 16 }}>No payments yet.</p>}
      />
    </>
  );
}

function UsageMeter({ label, used, limit, icon }: { label: string; used: number; limit: number | null; icon: IconName }) {
  const pct = limit === null ? 8 : limit === 0 ? 100 : Math.min(100, (used / limit) * 100);
  const tone = limit !== null && used >= limit ? 'full' : pct >= 80 ? 'near' : 'ok';
  return (
    <div className="usage" data-tone={tone}>
      <span className="usage-icon"><Icon name={icon} size={16} /></span>
      <div className="usage-body">
        <span className="usage-label">{label}</span>
        <strong>{used.toLocaleString()} <small>/ {limit === null ? 'unlimited' : limit.toLocaleString()}</small></strong>
        <div className="meter"><i style={{ width: `${pct}%` }} /></div>
      </div>
    </div>
  );
}

function PlanUsage({ store }: { store: BillingData['store'] }) {
  if (!store.plan_id) return null;
  return (
    <div className="usage-grid">
      <UsageMeter label="Products" icon="tag" used={store.product_count} limit={store.max_products} />
      <UsageMeter label="Team members" icon="users" used={store.staff_count} limit={store.max_staff} />
      <div className="usage" data-tone={store.custom_domain_allowed ? 'ok' : 'near'}>
        <span className="usage-icon"><Icon name="globe" size={16} /></span>
        <div className="usage-body">
          <span className="usage-label">Own domain</span>
          <strong>{store.custom_domain_allowed ? 'Included' : 'Not included'}</strong>
          <span className="tiny muted">{store.custom_domain_allowed ? 'Connect it under Domain.' : 'Upgrade to Business to use yourname.pk.'}</span>
        </div>
      </div>
    </div>
  );
}

interface DomainData {
  custom_domain: string | null;
  domain_status: string;
  domain_checked_at: string | null;
  slug: string;
  allowed: boolean;
  defaultUrl: string;
  target: string;
  instructions: { type: string; name: string; value: string; note: string }[] | null;
  automaticSsl: boolean;
  dnsOk?: boolean;
}

export function Domain() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery({ queryKey: ['admin', 'domain'], queryFn: () => api<DomainData>('/admin/domain') });
  const [domain, setDomain] = useState('');
  const set = (next: DomainData) => queryClient.setQueryData(['admin', 'domain'], next);
  const save = useMutation({ mutationFn: () => api<DomainData>('/admin/domain', { method: 'PUT', body: { domain } }), onSuccess: (d) => { set(d); toast('Domain saved. Add the DNS record below.'); }, onError: (e: Error) => toast(e.message, 'error') });
  const check = useMutation({ mutationFn: () => api<DomainData>('/admin/domain/check', { method: 'POST' }), onSuccess: (d) => { set(d); toast(d.dnsOk ? 'DNS is pointing to your store' : 'We cannot see the DNS record yet', d.dnsOk ? 'success' : 'error'); } });
  const remove = useMutation({ mutationFn: () => api<DomainData>('/admin/domain', { method: 'DELETE' }), onSuccess: (d) => { set(d); toast('Domain removed'); } });
  if (isPending || !data) return <PageLoader />;
  return (
    <>
      <AdminPageHead title="Domain" description="Your store always has a free address. You can also connect a domain you own." />
      <div className="card stack">
        <span className="eyebrow">Free address</span>
        <a href={data.defaultUrl} target="_blank" rel="noreferrer" className="h4">{data.defaultUrl.replace(/^https?:\/\//, '')}</a>
      </div>
      <div className="card stack" style={{ marginTop: 'var(--space-5)' }}>
        <div className="spread">
          <span className="eyebrow">Custom domain</span>
          {data.custom_domain && <StatusBadge status={data.domain_status} />}
        </div>
        {!data.allowed && <Alert kind="info">Your plan does not include a custom domain. Upgrade in Plan and billing to connect one.</Alert>}
        {data.custom_domain ? (
          <>
            <h2 className="h3">{data.custom_domain}</h2>
            {data.domain_status === 'active' ? (
              <Alert kind="success">Your domain is live. Shoppers can visit <a href={`https://${data.custom_domain}`} target="_blank" rel="noreferrer">{data.custom_domain}</a>.</Alert>
            ) : (
              <>
                <p className="small">Sign in to the company where you bought the domain (for example GoDaddy, Namecheap or Cloudflare), open its DNS settings and add this record:</p>
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>Type</th><th>Name / Host</th><th>Value / Points to</th><th /></tr></thead>
                    <tbody>
                      {data.instructions?.map((r) => (
                        <tr key={r.name}><td><strong>{r.type}</strong></td><td className="mono">{r.name}</td><td className="mono">{r.value}</td><td><Copy value={r.value} /></td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="tiny muted">DNS changes can take from a few minutes up to 24 hours. {data.domain_status === 'verified' && !data.automaticSsl ? 'Your DNS is correct. The platform team will finish setting up a secure (https) certificate for your domain.' : ''}</p>
              </>
            )}
            {isAdmin && (
              <div className="cluster">
                <Button icon="refresh" onClick={() => check.mutate()} loading={check.isPending}>Check DNS</Button>
                <Button variant="ghost" icon="trash" onClick={() => remove.mutate()} loading={remove.isPending}>Remove domain</Button>
              </div>
            )}
            {data.domain_checked_at && <span className="tiny muted">Last checked {dateTime(data.domain_checked_at)}</span>}
          </>
        ) : isAdmin && data.allowed ? (
          <form className="cluster" style={{ alignItems: 'end' }} onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
            <TextField label="Your domain" placeholder="mystore.com" value={domain} onChange={(e) => setDomain(e.target.value)} required style={{ minWidth: 260 }} />
            <Button type="submit" loading={save.isPending}>Connect domain</Button>
          </form>
        ) : null}
      </div>
    </>
  );
}
