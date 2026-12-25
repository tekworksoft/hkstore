import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { Checkbox, TextArea, TextField } from '@/components/ui/Field';
import { EmptyState, PageLoader, Skeleton, useToast } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Overlay';
import { api } from '@/lib/api';
import { date, dateTime } from '@/lib/format';
import { Page } from '@/lib/types';
import { AdminPageHead, FilterSelect, SearchInput, useListParams } from '@/pages/admin/shared';
import { ServiceCatalogue, ServicePackage } from '@/pages/shared/Services';

const STATUSES = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'in_progress', label: 'Working on it' },
  { value: 'active', label: 'Active monthly' },
  { value: 'done', label: 'Done' },
  { value: 'cancelled', label: 'Cancelled' },
];

interface RequestRow {
  id: string;
  created_at: string;
  contact_name: string;
  phone: string;
  email: string | null;
  package_name: string;
  price: string;
  store_name: string | null;
  store_slug: string | null;
  store_link: string | null;
  message: string | null;
  status: string;
  notes: string | null;
}

function waLink(phone: string) {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `92${digits.slice(1)}`;
  return `https://wa.me/${digits}`;
}

const BOARD = [
  { status: 'new', label: 'New', hint: 'Reply within a day' },
  { status: 'contacted', label: 'Talking', hint: 'Agreeing on the work' },
  { status: 'in_progress', label: 'Working on it', hint: 'Setting up the store' },
  { status: 'active', label: 'Active monthly', hint: 'You run their store' },
  { status: 'done', label: 'Done', hint: 'Finished' },
];

function ServiceBoard({ rows, loading, onOpen, onMove }: { rows?: RequestRow[]; loading: boolean; onOpen: (r: RequestRow) => void; onMove: (id: string, status: string) => void }) {
  const [local, setLocal] = useState<Record<string, string>>({});
  const [over, setOver] = useState<string | null>(null);
  const statusOf = (r: RequestRow) => local[r.id] ?? r.status;
  const move = (id: string, status: string) => {
    setLocal((m) => ({ ...m, [id]: status }));
    onMove(id, status);
  };
  if (loading && !rows) return <div className="svc-board">{BOARD.map((c) => <div key={c.status} className="svc-col"><Skeleton height={120} radius={12} /></div>)}</div>;
  const cancelled = (rows ?? []).filter((r) => statusOf(r) === 'cancelled').length;
  return (
    <>
      <div className="svc-board">
        {BOARD.map((col) => {
          const cards = (rows ?? []).filter((r) => statusOf(r) === col.status);
          return (
            <section
              key={col.status}
              className="svc-col"
              data-over={over === col.status || undefined}
              aria-label={`${col.label}: ${cards.length}`}
              onDragOver={(e) => { e.preventDefault(); setOver(col.status); }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
              onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/plain'); if (id) move(id, col.status); }}
            >
              <header className={`svc-col-head is-${col.status}`}><strong>{col.label}</strong><span className="count-pill">{cards.length}</span></header>
              <p className="tiny muted svc-col-hint">{col.hint}</p>
              <div className="svc-cards">
                {cards.map((r) => (
                  <article key={r.id} className="svc-tile" draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', r.id); e.dataTransfer.effectAllowed = 'move'; }}>
                    <button type="button" className="svc-tile-main" onClick={() => onOpen(r)}>
                      <strong>{r.contact_name}</strong>
                      <span className="small">{r.package_name}</span>
                      <span className="tiny muted">{r.store_name ?? r.store_link ?? 'No store yet'} · {date(r.created_at)}</span>
                    </button>
                    <div className="svc-tile-foot">
                      <a className="btn btn-ghost btn-sm" href={waLink(r.phone)} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${r.contact_name}`}><Icon name="message" size={14} /></a>
                      <select className="select select-sm" value={statusOf(r)} aria-label={`Move ${r.contact_name}`} onChange={(e) => move(r.id, e.target.value)}>
                        {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </select>
                    </div>
                  </article>
                ))}
                {!cards.length && <p className="tiny muted svc-empty">Drop a request here</p>}
              </div>
            </section>
          );
        })}
      </div>
      {cancelled > 0 && <p className="tiny muted" style={{ marginTop: 8 }}>{cancelled} cancelled request{cancelled === 1 ? '' : 's'} hidden. Switch to List to see them.</p>}
    </>
  );
}

function Requests() {
  const list = useListParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [view, setView] = useState<'board' | 'list'>(() => (localStorage.getItem('hk.svcView') === 'list' ? 'list' : 'board'));
  const params = view === 'board' ? { pageSize: '100', q: list.query.q } : { pageSize: '25', ...list.query };
  const { data, isPending } = useQuery({ queryKey: ['platform', 'service-requests', params], queryFn: () => api<Page<RequestRow>>('/platform/admin/service-requests', { query: params }), placeholderData: keepPreviousData, refetchInterval: 30_000 });
  const [open, setOpen] = useState<RequestRow | null>(null);
  const [notes, setNotes] = useState('');
  const update = useMutation({
    mutationFn: (v: { id: string; status?: string; notes?: string }) => api(`/platform/admin/service-requests/${v.id}`, { method: 'PATCH', body: { status: v.status, notes: v.notes } }),
    onSuccess: () => {
      toast('Saved');
      queryClient.invalidateQueries({ queryKey: ['platform'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  return (
    <>
      <div className="admin-toolbar">
        <SearchInput value={list.get('q')} onChange={(q) => list.set({ q })} placeholder="Name, phone, email, service or store" />
        {view === 'list' && <FilterSelect label="Status" value={list.get('status')} options={STATUSES} onChange={(status) => list.set({ status })} />}
        <div className="seg" role="group" aria-label="View" style={{ marginLeft: 'auto' }}>
          {(['board', 'list'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => { setView(v); localStorage.setItem('hk.svcView', v); }}>{v === 'board' ? 'Board' : 'List'}</button>
          ))}
        </div>
      </div>
      {view === 'board' ? (
        <ServiceBoard rows={data?.items} loading={isPending} onOpen={(r) => { setOpen(r); setNotes(r.notes ?? ''); }} onMove={(id, status) => update.mutate({ id, status })} />
      ) : <DataTable
        id="service-requests"
        pageInfo={data}
        list={list}
        rows={data?.items}
        loading={isPending}
        rowKey={(r) => r.id}
        onRowClick={(r) => { setOpen(r); setNotes(r.notes ?? ''); }}
        columns={[
          { key: 'created_at', header: 'Received', render: (r) => <span className="small nowrap">{dateTime(r.created_at)}</span> },
          { key: 'contact_name', header: 'Customer', primary: true, render: (r) => <span><strong>{r.contact_name}</strong><br /><span className="tiny muted">{r.phone}{r.email ? ` · ${r.email}` : ''}</span></span> },
          { key: 'package_name', header: 'Service', render: (r) => <span><strong className="small">{r.package_name}</strong><br /><span className="tiny muted">{r.price}</span></span> },
          { key: 'store_name', header: 'Store', render: (r) => (r.store_slug ? <Link to={`/dashboard/${r.store_slug}/`} className="small">{r.store_name}</Link> : <span className="small muted">{r.store_link ?? 'No store yet'}</span>) },
          {
            key: 'status', header: 'Status',
            render: (r) => (
              <select className={`select select-sm svc-status is-${r.status}`} value={r.status} aria-label={`Status for ${r.contact_name}`} onChange={(e) => update.mutate({ id: r.id, status: e.target.value })}>
                {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            ),
          },
          { key: 'actions', header: '', align: 'right', render: (r) => <a className="btn btn-sm btn-outline" href={waLink(r.phone)} target="_blank" rel="noreferrer"><Icon name="message" size={14} />WhatsApp</a> },
        ]}
        empty={<EmptyState icon="inbox" title="No requests yet">When someone asks you to set up or run their store, it appears here and you get an email.</EmptyState>}
      />}
      <Modal open={Boolean(open)} onClose={() => setOpen(null)} title={open?.package_name ?? ''} width={560} footer={open && <Button onClick={() => update.mutate({ id: open.id, notes }, { onSuccess: () => setOpen(null) })} loading={update.isPending}>Save notes</Button>}>
        {open && (
          <div className="stack">
            <div className="svc-contact">
              <strong>{open.contact_name}</strong>
              <div className="cluster">
                <a className="btn btn-sm" href={waLink(open.phone)} target="_blank" rel="noreferrer"><Icon name="message" size={14} />WhatsApp {open.phone}</a>
                <a className="btn btn-sm btn-outline" href={`tel:${open.phone.replace(/\s/g, '')}`}><Icon name="phone" size={14} />Call</a>
                {open.email && <a className="btn btn-sm btn-outline" href={`mailto:${open.email}`}><Icon name="mail" size={14} />Email</a>}
                {open.store_slug && <Link className="btn btn-sm btn-outline" to={`/dashboard/${open.store_slug}/`}><Icon name="external" size={14} />Open their dashboard</Link>}
              </div>
            </div>
            <p className="small"><span className="label-sm">Price</span><br />{open.price}</p>
            {open.store_link && <p className="small"><span className="label-sm">Store</span><br />{open.store_link}</p>}
            <p className="small"><span className="label-sm">Message</span><br />{open.message ?? 'No message'}</p>
            <TextArea label="Your notes (only the platform team sees these)" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Called on Monday, sent invoice, waiting for photos…" tip={false} />
          </div>
        )}
      </Modal>
    </>
  );
}

const BLANK: ServicePackage = { id: '', name: 'New service', price: 0, period: 'one time', description: '', features: [], popular: false };

function Packages() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data } = useQuery({ queryKey: ['platform', 'services-settings'], queryFn: () => api<ServiceCatalogue>('/platform/admin/settings/services') });
  const [value, setValue] = useState<ServiceCatalogue | null>(null);
  useEffect(() => {
    if (data && !value) setValue({ show: data.show !== false, title: data.title ?? '', text: data.text ?? '', packages: data.packages ?? [] });
  }, [data, value]);
  const save = useMutation({
    mutationFn: () => api('/platform/admin/settings/services', { method: 'PUT', body: { value } }),
    onSuccess: () => {
      toast('Services saved');
      queryClient.invalidateQueries({ queryKey: ['platform'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  if (!value) return <PageLoader />;
  const setPkg = (i: number, patch: Partial<ServicePackage>) => setValue({ ...value, packages: value.packages.map((p, idx) => (idx === i ? { ...p, ...patch } : p)) });
  return (
    <div className="stack">
      <div className="card stack">
        <Checkbox label="Show the done-for-you section on the website and in owner dashboards" checked={value.show} onChange={(e) => setValue({ ...value, show: e.target.checked })} />
        <TextField label="Section title" value={value.title} onChange={(e) => setValue({ ...value, title: e.target.value })} tip={false} />
        <TextArea label="Section text" rows={2} value={value.text} onChange={(e) => setValue({ ...value, text: e.target.value })} tip={false} />
      </div>
      {value.packages.map((p, i) => (
        <div key={i} className="card svc-edit">
          <div className="svc-edit-grid">
            <TextField label="Name" value={p.name} onChange={(e) => setPkg(i, { name: e.target.value, id: p.id || e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') })} tip={false} />
            <TextField label="Price (Rs)" type="number" min={0} value={String(p.price)} onChange={(e) => setPkg(i, { price: Number(e.target.value) || 0 })} tip={false} />
            <TextField label="Billing" placeholder="one time, per month" value={p.period} onChange={(e) => setPkg(i, { period: e.target.value })} tip={false} />
          </div>
          <TextField label="Short description" value={p.description ?? ''} onChange={(e) => setPkg(i, { description: e.target.value })} tip={false} />
          <TextArea label="What is included (one per line)" rows={4} value={(p.features ?? []).join('\n')} onChange={(e) => setPkg(i, { features: e.target.value.split('\n') })} tip={false} />
          <div className="cluster" style={{ justifyContent: 'space-between' }}>
            <span className="cluster">
              <Checkbox label="Mark as most chosen" checked={Boolean(p.popular)} onChange={(e) => setPkg(i, { popular: e.target.checked })} />
              <Checkbox label="Hide" checked={Boolean(p.hidden)} onChange={(e) => setPkg(i, { hidden: e.target.checked })} />
            </span>
            <Button variant="ghost" size="sm" icon="trash" onClick={() => setValue({ ...value, packages: value.packages.filter((_, idx) => idx !== i) })}>Remove</Button>
          </div>
        </div>
      ))}
      <div className="cluster" style={{ justifyContent: 'space-between' }}>
        <Button variant="outline" icon="plus" onClick={() => setValue({ ...value, packages: [...value.packages, { ...BLANK, id: `service-${value.packages.length + 1}` }] })}>Add a service</Button>
        <Button icon="check" loading={save.isPending} onClick={() => save.mutate()}>Save services</Button>
      </div>
    </div>
  );
}

export function ServicesAdminPage() {
  const [tab, setTab] = useState<'requests' | 'packages'>('requests');
  return (
    <>
      <AdminPageHead title="Done-for-you services" description="Owners and visitors can ask your team to set up or run their store. Track every request here and set your prices." />
      <div className="tabs" role="tablist">
        <button role="tab" className="tab" aria-selected={tab === 'requests'} onClick={() => setTab('requests')}>Requests</button>
        <button role="tab" className="tab" aria-selected={tab === 'packages'} onClick={() => setTab('packages')}>Services and prices</button>
      </div>
      <div className="tab-panel" key={tab}>{tab === 'requests' ? <Requests /> : <Packages />}</div>
    </>
  );
}
