import { useQueryClient } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { OrderView, PaymentAccount } from '@/lib/types';
import { Button } from '../ui/Button';
import { TextField } from '../ui/Field';
import { Alert, useToast } from '../ui/Feedback';
import { Icon } from '../ui/Icon';

function CopyValue({ label, value }: { label: string; value: string }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value.replace(/\s/g, ''));
      toast(`${label} copied`);
    } catch {
      toast('Could not copy. Select it and copy by hand.', 'error');
    }
  };
  return (
    <div className="pay-row">
      <span className="muted small">{label}</span>
      <strong className="mono">{value}</strong>
      <button type="button" className="btn btn-ghost btn-sm" onClick={copy} aria-label={`Copy ${label}`}><Icon name="clipboard" size={14} />Copy</button>
    </div>
  );
}

function AccountCard({ account }: { account: PaymentAccount }) {
  return (
    <div className="pay-account">
      <div className="pay-account-head" data-type={account.type}>{account.title || account.bank || account.type}</div>
      {account.accountName && <div className="pay-row"><span className="muted small">Account name</span><strong>{account.accountName}</strong></div>}
      {account.bank && account.title !== account.bank && <div className="pay-row"><span className="muted small">Bank</span><strong>{account.bank}</strong></div>}
      {account.accountNumber && <CopyValue label={account.type === 'bank' ? 'Account number' : 'Mobile number'} value={account.accountNumber} />}
      {account.iban && <CopyValue label="IBAN" value={account.iban} />}
    </div>
  );
}

export function PaymentPanel({ order }: { order: OrderView }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const transfer = Boolean(order.paymentMethodLabel);
  if (!transfer || order.status === 'cancelled') return null;

  if (order.payment_status === 'paid' || order.receipt_status === 'approved') {
    return <Alert kind="success"><strong>Payment received.</strong> Thank you, the store has confirmed your {order.paymentMethodLabel} payment.</Alert>;
  }

  const upload = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return setError('Choose a screenshot or photo of your receipt.');
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set('file', file);
      if (reference.trim()) form.set('reference', reference.trim());
      const updated = await api<OrderView>(`/orders/by-token/${order.access_token}/receipt`, { method: 'POST', body: form });
      queryClient.setQueryData(['order', order.access_token], updated);
      queryClient.invalidateQueries({ queryKey: ['account'] });
      setFile(null);
      setReference('');
      toast('Receipt sent. The store will check it soon.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submitted = order.receipt_status === 'submitted';
  return (
    <section className="card pay-panel">
      <div className="pay-amount">
        <span className="eyebrow">Pay by {order.paymentMethodLabel}</span>
        <strong>{money(order.total, order.currency)}</strong>
        <span className="small muted">Send exactly this amount, then upload the receipt below.</span>
      </div>
      {order.receipt_status === 'rejected' && order.receipt_note && <Alert kind="warning"><strong>The store could not match your receipt.</strong> {order.receipt_note} Please upload a new one.</Alert>}
      {submitted && <Alert kind="info"><strong>Receipt received.</strong> The store is checking your payment{order.receipt_reference ? ` (reference ${order.receipt_reference})` : ''}. We will email you when it is confirmed.</Alert>}
      <div className="pay-accounts">{(order.paymentAccounts ?? []).map((a) => <AccountCard key={a.id} account={a} />)}</div>
      <form className="pay-upload" onSubmit={upload}>
        <h3 className="h4">{submitted ? 'Sent the wrong picture? Upload again' : 'Upload your receipt'}</h3>
        <label className="pay-drop" data-has-file={file ? 'true' : undefined}>
          <Icon name={file ? 'check' : 'upload'} size={22} />
          <span>{file ? file.name : 'Tap to choose a screenshot or photo'}</span>
          <span className="tiny muted">JPG, PNG or WebP, up to 8 MB</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <TextField label="Transaction ID (optional)" placeholder="For example 7731004592" maxLength={80} value={reference} onChange={(e) => setReference(e.target.value)} />
        {error && <Alert kind="danger">{error}</Alert>}
        <Button type="submit" variant="accent" loading={busy} disabled={!file}>Send receipt</Button>
      </form>
    </section>
  );
}
