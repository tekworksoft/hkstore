import { Carousel } from '../../components/ui/Carousel';
import { useQuery } from '@tanstack/react-query';
import { FormEvent, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextArea, TextField } from '@/components/ui/Field';
import { Alert } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Overlay';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { useAuth } from '@/providers/AuthProvider';

export interface ServicePackage {
  id: string;
  name: string;
  price: number;
  period: string;
  description?: string;
  features?: string[];
  popular?: boolean;
  hidden?: boolean;
}

export interface ServiceCatalogue {
  show: boolean;
  title: string;
  text: string;
  packages: ServicePackage[];
}

export function useServiceCatalogue() {
  return useQuery({ queryKey: ['platform', 'services'], queryFn: () => api<ServiceCatalogue>('/platform/services'), staleTime: 5 * 60_000 });
}

export function ServiceCards({ packages, onChoose }: { packages: ServicePackage[]; onChoose: (p: ServicePackage) => void }) {
  return (
    <Carousel className="svc-grid" label="Services">
      {packages.map((p, i) => (
        <div key={p.id} className="svc-card" data-popular={p.popular || undefined} style={{ '--i': i } as React.CSSProperties}>
          {p.popular && <span className="svc-flag">Most chosen</span>}
          <h3>{p.name}</h3>
          {p.description && <p className="small muted">{p.description}</p>}
          <div className="svc-price">
            {money(p.price, 'PKR')}
            <small>{p.period}</small>
          </div>
          <ul>
            {(p.features ?? []).map((f) => (
              <li key={f}><Icon name="check" size={15} />{f}</li>
            ))}
          </ul>
          <Button block variant={p.popular ? 'accent' : 'outline'} onClick={() => onChoose(p)}>Request this</Button>
        </div>
      ))}
    </Carousel>
  );
}

export function ServiceRequestModal({ pkg, onClose, endpoint = '/platform/service-requests', storeLink }: { pkg: ServicePackage | null; onClose: () => void; endpoint?: string; storeLink?: string }) {
  const { profile } = useAuth();
  const [form, setForm] = useState({ contactName: '', phone: '', email: '', storeLink: '', message: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (pkg) {
      setForm((f) => ({ ...f, contactName: f.contactName || profile?.full_name || '', email: f.email || profile?.email || '', storeLink: f.storeLink || storeLink || '' }));
      setDone(false);
      setError(null);
    }
  }, [pkg]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.contactName.trim().length < 2) return setError('Please type your name.');
    if (form.phone.replace(/\D/g, '').length < 10) return setError('Please type a phone or WhatsApp number, for example 0300 1234567.');
    setBusy(true);
    try {
      await api(endpoint, { method: 'POST', body: { packageId: pkg!.id, ...form, email: form.email || undefined, storeLink: form.storeLink || undefined, message: form.message || undefined } });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={Boolean(pkg)} onClose={onClose} title={pkg ? `Request: ${pkg.name}` : ''} width={560}>
      {done ? (
        <div className="svc-done">
          <span className="svc-done-icon"><Icon name="check" size={28} strokeWidth={2.5} /></span>
          <h3>Request sent</h3>
          <p className="muted">Our team will call or WhatsApp you on <strong>{form.phone}</strong> within one working day. Keep your product photos, prices and logo ready.</p>
          <Button onClick={onClose}>Close</Button>
        </div>
      ) : (
        <form className="stack" onSubmit={submit} noValidate>
          {pkg && (
            <div className="svc-summary">
              <strong>{pkg.name}</strong>
              <span>{money(pkg.price, 'PKR')} {pkg.period}</span>
            </div>
          )}
          {error && <Alert kind="danger">{error}</Alert>}
          <div className="svc-form-grid">
            <TextField label="Your name" value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} autoComplete="name" tip={false} />
            <TextField label="Phone or WhatsApp" type="tel" placeholder="0300 1234567" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} autoComplete="tel" tip={false} />
            <TextField label="Email (optional)" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" tip={false} />
            <TextField label="Your store or Instagram link (optional)" value={form.storeLink} onChange={(e) => setForm({ ...form, storeLink: e.target.value })} tip={false} />
          </div>
          <TextArea label="What do you sell? Anything we should know?" rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="For example: I sell ladies suits, about 80 products, photos are on my Instagram." tip={false} />
          <Button type="submit" size="lg" block loading={busy} icon="message">Send request</Button>
          <p className="tiny muted" style={{ textAlign: 'center', margin: 0 }}>No payment now. We confirm the details and price with you first.</p>
        </form>
      )}
    </Modal>
  );
}
