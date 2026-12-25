import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState, PageLoader, StatusBadge, useToast } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { AdminPageHead } from '@/pages/admin/shared';

interface DomainRow {
  id: string;
  name: string;
  slug: string;
  custom_domain: string;
  domain_status: string;
  domain_checked_at: string | null;
  owner_email: string | null;
  plan_name: string | null;
}

interface Overview {
  domains: DomainRow[];
  setup: { rootDomain: string; freeAddress: string; target: string; automaticSsl: boolean };
}

const STATUS_LABEL: Record<string, string> = { pending: 'Waiting for DNS', verified: 'DNS found, securing', active: 'Live', failed: 'Problem', none: 'Not set' };

export function DomainsAdminPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data, isPending } = useQuery({ queryKey: ['platform', 'domains'], queryFn: () => api<Overview>('/platform/admin/domains') });
  const check = useMutation({
    mutationFn: (id: string) => api<{ dnsOk: boolean; domain_status: string }>(`/platform/admin/domains/${id}/check`, { method: 'POST' }),
    onSuccess: (r) => {
      toast(r.dnsOk ? (r.domain_status === 'active' ? 'Domain is live' : 'DNS is correct') : 'DNS is not pointing to the platform yet', r.dnsOk ? 'success' : 'error');
      queryClient.invalidateQueries({ queryKey: ['platform', 'domains'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const activate = useMutation({
    mutationFn: (id: string) => api(`/platform/admin/stores/${id}`, { method: 'PATCH', body: { domainStatus: 'active' } }),
    onSuccess: () => {
      toast('Marked as live. The owner has been emailed.');
      queryClient.invalidateQueries({ queryKey: ['platform'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  if (isPending || !data) return <PageLoader />;
  const { setup } = data;
  return (
    <>
      <AdminPageHead title="Domains" description="Every store gets a free address automatically. Stores on plans with their own domain can connect one, like akmart.pk." />
      <div className="dom-explain">
        <div className="card dom-step">
          <span className="dom-num">1</span>
          <strong>Free address, automatic</strong>
          <p className="small muted">Every new store opens at <span className="mono">{setup.freeAddress.replace(/^https?:\/\//, '')}</span>. {setup.freeAddress.includes('/s/') ? 'Nothing to do. Stores use a path address until the platform has its own domain; then set STORE_URL_TEMPLATE to https://{slug}.yourdomain and every link moves over.' : <>Nothing to do: the <span className="mono">*.{setup.rootDomain}</span> wildcard record covers all stores.</>}</p>
        </div>
        <div className="card dom-step">
          <span className="dom-num">2</span>
          <strong>Owner points their domain</strong>
          <p className="small muted">The owner buys a domain (or asks you to), then adds one record: <span className="mono">www → {setup.target}</span>. The Domain page in their dashboard shows exactly what to type.</p>
        </div>
        <div className="card dom-step">
          <span className="dom-num">3</span>
          <strong>{setup.automaticSsl ? 'Secured automatically' : 'You secure it'}</strong>
          <p className="small muted">{setup.automaticSsl ? 'When the record is found, Cloudflare issues the https certificate and the domain goes live by itself.' : 'Automatic https is not set up yet. When DNS is found, add the domain in Cloudflare (Custom Hostnames) and press Mark as live.'}</p>
        </div>
      </div>
      <div className={`dom-setup ${setup.automaticSsl ? 'is-ok' : 'is-warn'}`}>
        <Icon name={setup.automaticSsl ? 'check' : 'alert'} size={18} />
        <div>
          <strong>{setup.automaticSsl ? 'Automatic https is on' : 'One-time setup needed for automatic https'}</strong>
          <p className="small">
            {setup.automaticSsl
              ? `Custom domains connect through Cloudflare for SaaS. Records must point to ${setup.target}.`
              : `In Cloudflare, enable SSL for SaaS on ${setup.rootDomain}, set ${setup.target} as the fallback origin, then add CLOUDFLARE_API_TOKEN and CLOUDFLARE_ZONE_ID to the API settings. Full steps are in docs/DOMAINS.md.`}
          </p>
        </div>
      </div>
      <DataTable
        id="platform-domains"
        rows={data.domains}
        rowKey={(r) => r.id}
        columns={[
          { key: 'custom_domain', header: 'Domain', primary: true, render: (r) => <span><a href={`https://${r.custom_domain}`} target="_blank" rel="noreferrer"><strong>{r.custom_domain}</strong></a><br /><span className="tiny muted">{r.name} · {r.slug}.{setup.rootDomain}</span></span> },
          { key: 'owner_email', header: 'Owner', render: (r) => <span className="small">{r.owner_email ?? '—'}</span> },
          { key: 'domain_status', header: 'Status', render: (r) => <StatusBadge status={r.domain_status} label={undefined} />, exportValue: (r) => STATUS_LABEL[r.domain_status] ?? r.domain_status },
          { key: 'domain_checked_at', header: 'Last checked', render: (r) => <span className="small nowrap">{r.domain_checked_at ? dateTime(r.domain_checked_at) : 'Never'}</span> },
          {
            key: 'actions', header: '', align: 'right',
            render: (r) => (
              <span className="cluster" style={{ justifyContent: 'flex-end', '--cluster-gap': '6px' } as React.CSSProperties}>
                <Button size="sm" variant="outline" icon="refresh" loading={check.isPending && check.variables === r.id} onClick={() => check.mutate(r.id)}>Check</Button>
                {r.domain_status !== 'active' && <Button size="sm" variant="ghost" icon="check" onClick={() => activate.mutate(r.id)}>Mark as live</Button>}
                <Link to={`/platform/stores/${r.id}`} className="btn btn-sm btn-ghost">Store</Link>
              </span>
            ),
          },
        ]}
        empty={<EmptyState icon="globe" title="No custom domains yet">When an owner connects their own domain, it appears here with its status.</EmptyState>}
      />
    </>
  );
}
