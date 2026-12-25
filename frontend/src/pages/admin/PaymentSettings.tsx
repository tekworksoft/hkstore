import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Checkbox, SelectField, TextField } from '@/components/ui/Field';
import { Alert, PageLoader, useToast } from '@/components/ui/Feedback';
import { api } from '@/lib/api';
import { PaymentAccount } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { AdminPageHead } from './shared';

interface PaymentSettingsValue {
  cod?: boolean;
  accounts?: PaymentAccount[];
}

const TYPES = [
  { value: 'jazzcash', label: 'JazzCash' },
  { value: 'easypaisa', label: 'Easypaisa' },
  { value: 'bank', label: 'Bank account' },
];

const blank = (type: PaymentAccount['type'] = 'jazzcash'): PaymentAccount => ({ id: Math.random().toString(36).slice(2, 10), type, accountName: '', accountNumber: '', title: '', bank: '', iban: '' });

export function PaymentSettings() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api<Record<string, { value: PaymentSettingsValue }>>('/admin/settings') });
  const [cod, setCod] = useState(true);
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const value = data?.payments?.value;
    setCod(value?.cod !== false);
    setAccounts(value?.accounts ?? []);
  }, [data]);

  const update = (id: string, patch: Partial<PaymentAccount>) => setAccounts((list) => list.map((a) => (a.id === id ? { ...a, ...patch } : a)));

  const save = async () => {
    setError(null);
    const cleaned = accounts.map((a) => ({ ...a, accountNumber: a.accountNumber?.trim(), iban: a.iban?.trim(), accountName: a.accountName?.trim(), bank: a.bank?.trim(), title: a.title?.trim() || TYPES.find((t) => t.value === a.type)?.label }));
    if (cleaned.some((a) => !a.accountName || (!a.accountNumber && !a.iban))) return setError('Each account needs a name and an account number or IBAN.');
    if (!cod && !cleaned.length) return setError('Turn on cash on delivery or add at least one account, so customers can pay.');
    setBusy(true);
    try {
      await api('/admin/settings/payments', { method: 'PUT', body: { value: { cod, accounts: cleaned }, isPublic: true } });
      queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
      queryClient.invalidateQueries({ queryKey: ['checkout-options'] });
      toast('Payment methods saved');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (isPending) return <PageLoader />;
  return (
    <>
      <AdminPageHead
        title="Payment methods"
        description="How customers pay you. Money goes straight to your own accounts. Customers who pay by transfer upload a receipt, and you approve it on the order."
        actions={isAdmin && <Button onClick={save} loading={busy}>Save</Button>}
      />
      <div className="stack" style={{ maxWidth: 860 }}>
        {error && <Alert kind="danger">{error}</Alert>}
        <section className="card pm-card">
          <div className="pm-row">
            <span className="pm-icon" data-type="cod">COD</span>
            <div><strong>Cash on delivery</strong><p className="small muted">Customers pay the courier in cash when the order arrives.</p></div>
            <Checkbox label={cod ? 'On' : 'Off'} checked={cod} disabled={!isAdmin} onChange={(e) => setCod(e.target.checked)} />
          </div>
        </section>
        {accounts.map((a) => (
          <section key={a.id} className="card pm-card">
            <div className="pm-row">
              <span className="pm-icon" data-type={a.type}>{a.type === 'bank' ? 'BANK' : a.type === 'jazzcash' ? 'JC' : 'EP'}</span>
              <div><strong>{TYPES.find((t) => t.value === a.type)?.label}</strong><p className="small muted">{a.accountName || 'New account'}{a.accountNumber ? ` · ${a.accountNumber}` : ''}</p></div>
              {isAdmin && <Button variant="ghost" size="sm" icon="trash" onClick={() => setAccounts((list) => list.filter((x) => x.id !== a.id))}>Remove</Button>}
            </div>
            <div className="form-grid">
              <SelectField label="Type" value={a.type} disabled={!isAdmin} options={TYPES} onChange={(e) => update(a.id, { type: e.target.value as PaymentAccount['type'] })} />
              <TextField label="Account name" required value={a.accountName ?? ''} disabled={!isAdmin} placeholder="Ali Khan" onChange={(e) => update(a.id, { accountName: e.target.value })} />
              <TextField label={a.type === 'bank' ? 'Account number' : 'Mobile number'} value={a.accountNumber ?? ''} disabled={!isAdmin} placeholder={a.type === 'bank' ? '0123 4567 8901' : '0300 1234567'} inputMode="numeric" onChange={(e) => update(a.id, { accountNumber: e.target.value })} />
              {a.type === 'bank' && <TextField label="Bank name" value={a.bank ?? ''} disabled={!isAdmin} placeholder="Meezan Bank" onChange={(e) => update(a.id, { bank: e.target.value })} />}
              {a.type === 'bank' && <TextField label="IBAN (optional)" value={a.iban ?? ''} disabled={!isAdmin} placeholder="PK36 MEZN 0001 2345 6789 0123" onChange={(e) => update(a.id, { iban: e.target.value })} />}
            </div>
          </section>
        ))}
        {isAdmin && (
          <div className="cluster">
            <Button variant="outline" icon="plus" onClick={() => setAccounts((l) => [...l, blank('jazzcash')])}>Add JazzCash</Button>
            <Button variant="outline" icon="plus" onClick={() => setAccounts((l) => [...l, blank('easypaisa')])}>Add Easypaisa</Button>
            <Button variant="outline" icon="plus" onClick={() => setAccounts((l) => [...l, blank('bank')])}>Add bank account</Button>
          </div>
        )}
        <p className="tiny muted">Account details are shown to customers who choose that payment method, so they know where to send the money.</p>
      </div>
    </>
  );
}
