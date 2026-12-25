import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { PageLoader, StatusBadge } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { date } from '@/lib/format';
import { storefrontUrl } from '@/lib/tenant';
import { ServiceCards, ServiceCatalogue, ServicePackage, ServiceRequestModal } from '@/pages/shared/Services';
import { useStore } from '@/providers/StoreProvider';
import { AdminPageHead } from './shared';

interface Overview extends ServiceCatalogue {
  requests: { id: string; package_name: string; price: string; status: string; created_at: string; updated_at: string }[];
}

const STATUS_TEXT: Record<string, string> = {
  new: 'Received. We will contact you within one working day.',
  contacted: 'We have contacted you.',
  in_progress: 'Our team is working on your store.',
  active: 'Active. We are managing your store.',
  done: 'Finished.',
  cancelled: 'Cancelled.',
};

export function Services() {
  const { store } = useStore();
  const { data, isPending, refetch } = useQuery({ queryKey: ['admin', 'services'], queryFn: () => api<Overview>('/admin/services') });
  const [pkg, setPkg] = useState<ServicePackage | null>(null);
  if (isPending || !data) return <PageLoader />;
  return (
    <>
      <AdminPageHead title="Done-for-you help" description="Busy? Our team can set up and run your store for you. You send products and photos on WhatsApp, we do the rest." />
      {data.requests.length > 0 && (
        <div className="card svc-requests">
          <h2 className="card-title">Your requests</h2>
          {data.requests.map((r) => (
            <div key={r.id} className="svc-request">
              <span className="svc-request-icon"><Icon name="sparkle" size={16} /></span>
              <div>
                <strong>{r.package_name}</strong> <span className="tiny muted">· {r.price} · requested {date(r.created_at)}</span>
                <p className="small muted">{STATUS_TEXT[r.status] ?? r.status}</p>
              </div>
              <StatusBadge status={r.status === 'new' ? 'pending' : r.status === 'active' || r.status === 'done' ? 'active' : r.status === 'cancelled' ? 'cancelled' : 'processing'} label={undefined} />
            </div>
          ))}
        </div>
      )}
      <div className="svc-how">
        {[
          { icon: 'message' as const, title: 'Send a request', body: 'Pick a service below. No payment yet.' },
          { icon: 'phone' as const, title: 'We call you', body: 'We agree what you need and the price.' },
          { icon: 'box' as const, title: 'Share your products', body: 'Send photos, prices and details on WhatsApp.' },
          { icon: 'check' as const, title: 'We do the work', body: 'Your store is updated and you get a report.' },
        ].map((s, i) => (
          <div key={s.title} className="svc-how-step" style={{ '--i': i } as React.CSSProperties}>
            <span><Icon name={s.icon} size={18} /></span>
            <strong>{i + 1}. {s.title}</strong>
            <p className="small muted">{s.body}</p>
          </div>
        ))}
      </div>
      <ServiceCards packages={data.packages} onChoose={setPkg} />
      <p className="small muted" style={{ marginTop: 16 }}>Our team uses the platform's support access to work on your store. You can see every change in the Audit log.</p>
      <ServiceRequestModal pkg={pkg} onClose={() => { setPkg(null); refetch(); }} endpoint="/admin/services" storeLink={store ? storefrontUrl(store.slug) : undefined} />
    </>
  );
}
