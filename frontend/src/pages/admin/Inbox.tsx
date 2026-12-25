import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Checkbox, TextArea, TextField } from '@/components/ui/Field';
import { Alert, EmptyState, PageLoader, Skeleton, StatusBadge, useToast } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { Avatar } from '@/components/ui/Menu';
import { Modal } from '@/components/ui/Overlay';
import { api } from '@/lib/api';
import { customerTier, whatsappLink } from '@/lib/contact';
import { date, dateTime, humanize, money, number } from '@/lib/format';
import { storefrontUrl, useActiveStore } from '@/lib/tenant';
import { useAuth } from '@/providers/AuthProvider';
import { DEFAULT_QUICK_REPLIES, fillReply, QuickReply } from '@/lib/quickReplies';
import { AdminPageHead, SearchInput, useAdminList, useAdminMutation, useListParams } from './shared';

const relTime = (iso?: string | null) => {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  return days < 7 ? `${days}d` : date(iso);
};

function useQuickReplies() {
  const { data } = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api<Record<string, { value: any }>>('/admin/settings') });
  const saved = data?.quick_replies?.value?.items as QuickReply[] | undefined;
  return { replies: saved && saved.length ? saved : DEFAULT_QUICK_REPLIES, loaded: Boolean(data) };
}

export function Support() {
  const { id } = useParams();
  const navigate = useNavigate();
  const list = useListParams({ status: 'open' });
  const { data, isPending } = useAdminList<any>('/admin/support', { ...list.query, pageSize: '50' });
  const status = list.get('status') || 'open';
  return (
    <>
      <AdminPageHead title="Messages" description="Questions from your contact form and customer accounts. Customers get your replies by email." />
      <div className="inbox" data-open={id ? 'thread' : 'list'}>
        <aside className="inbox-list" aria-label="Conversations">
          <div className="inbox-list-head">
            <div className="seg" role="tablist" aria-label="Status">
              {['open', 'pending', 'closed'].map((s) => (
                <button key={s} role="tab" type="button" aria-pressed={status === s} aria-selected={status === s} onClick={() => list.set({ status: s })}>{s === 'pending' ? 'Waiting' : humanize(s)}</button>
              ))}
            </div>
            <SearchInput value={list.get('q')} onChange={(q) => list.set({ q })} placeholder="Search name, email or subject" />
          </div>
          <div className="inbox-items">
            {isPending ? Array.from({ length: 5 }, (_, i) => <div key={i} className="inbox-item"><Skeleton width={38} height={38} radius={19} /><div style={{ flex: 1 }}><Skeleton width="60%" height={12} /><Skeleton width="90%" height={10} style={{ marginTop: 6 }} /></div></div>)
              : data?.items.length ? data.items.map((t: any) => (
                <button key={t.id} type="button" className="inbox-item" aria-current={t.id === id ? 'true' : undefined} onClick={() => navigate(`/admin/support/${t.id}?status=${status}`)}>
                  <Avatar name={t.name || t.email} size={38} />
                  <span className="inbox-item-body">
                    <span className="inbox-item-top"><strong>{t.name || t.email}</strong><span className="tiny muted">{relTime(t.last_message_at ?? t.updated_at)}</span></span>
                    <span className="small inbox-subject">{t.subject}</span>
                    <span className="tiny muted inbox-preview">{t.last_from_staff ? 'You: ' : ''}{t.last_message}</span>
                  </span>
                  {!t.last_from_staff && t.status !== 'closed' && <span className="inbox-dot" aria-label="Needs a reply" />}
                </button>
              )) : <EmptyState icon="message" title={status === 'open' ? 'Inbox zero' : 'Nothing here'}>{status === 'open' ? 'No customer is waiting for a reply.' : 'No conversations in this list.'}</EmptyState>}
          </div>
        </aside>
        {id ? <Thread id={id} status={status} /> : (
          <section className="inbox-thread inbox-placeholder">
            <Icon name="message" size={36} />
            <strong>Choose a conversation</strong>
            <span className="small muted">Replies are sent to the customer by email.</span>
          </section>
        )}
      </div>
    </>
  );
}

function Thread({ id, status }: { id: string; status: string }) {
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();
  const { replies } = useQuickReplies();
  const ticket = useQuery({ queryKey: ['admin', 'ticket', id], queryFn: () => api<any>(`/admin/support/${id}`) });
  const [reply, setReply] = useState('');
  const [close, setClose] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [managing, setManaging] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const send = useAdminMutation(() => ({ path: `/admin/support/${id}/reply`, method: 'POST', body: { message: reply.trim(), close } }), { success: 'Reply sent', invalidate: ['/admin/support', 'ticket'], onSuccess: () => { setReply(''); setClose(false); } });
  const setStatus = useAdminMutation<string>((s) => ({ path: `/admin/support/${id}`, method: 'PATCH', body: { status: s } }), { success: 'Status updated', invalidate: ['/admin/support', 'ticket'] });

  useEffect(() => {
    setReply('');
    setClose(false);
  }, [id]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [ticket.data?.messages?.length]);

  const insert = (text: string) => {
    setReply((r) => (r.trim() ? `${r.trimEnd()}\n\n${text}` : text));
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  if (ticket.isPending) return <section className="inbox-thread"><PageLoader /></section>;
  if (ticket.error || !ticket.data) return <section className="inbox-thread"><Alert kind="danger">{(ticket.error as Error)?.message ?? 'Conversation not found'}</Alert></section>;
  const t = ticket.data;
  const tier = t.customer ? customerTier(t.customer.order_count, Number(t.customer.total_spent)) : null;
  const wa = whatsappLink(t.customer?.phone, fillReply('Salam {name}, ', t.name));

  return (
    <>
      <section className="inbox-thread" aria-label={`Conversation with ${t.name}`}>
        <header className="inbox-thread-head">
          <button type="button" className="icon-btn inbox-back" onClick={() => navigate(`/admin/support?status=${status}`)} aria-label="Back to conversations"><Icon name="chevronLeft" /></button>
          <Avatar name={t.name || t.email} size={36} />
          <div className="inbox-thread-title">
            <strong>{t.name}</strong>
            <span className="tiny muted">{t.subject}{t.order_number ? ` · Order #${t.order_number}` : ''}</span>
          </div>
          <select className="select select-sm" style={{ width: 'auto' }} value={t.status} onChange={(e) => setStatus.mutate(e.target.value)} aria-label="Conversation status">
            {['open', 'pending', 'closed'].map((s) => <option key={s} value={s}>{s === 'pending' ? 'Waiting for customer' : humanize(s)}</option>)}
          </select>
        </header>
        <div className="inbox-messages">
          {t.messages.map((m: any, i: number) => {
            const day = date(m.created_at);
            const showDay = i === 0 || date(t.messages[i - 1].created_at) !== day;
            return (
              <div key={m.id} className="inbox-msg-wrap">
                {showDay && <div className="inbox-day"><span>{day}</span></div>}
                <div className={`bubble${m.is_staff ? ' me' : ''}`}>
                  <p>{m.body}</p>
                  <span className="bubble-meta">{m.is_staff ? `${m.author_name || 'Team'} · ` : ''}{new Date(m.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>
        <form className="inbox-composer" onSubmit={(e) => { e.preventDefault(); if (reply.trim()) send.mutate(undefined); }}>
          <div className="quick-replies" aria-label="Quick replies">
            {replies.map((q) => <button key={q.id} type="button" className="chip" onClick={() => insert(fillReply(q.body, t.name))} title={q.body}>{q.title}</button>)}
            {isAdmin && <button type="button" className="chip chip-ghost" onClick={() => setManaging(true)}><Icon name="edit" size={12} />Edit</button>}
          </div>
          <TextArea
            ref={inputRef}
            label="Reply"
            hideLabel
            rows={3}
            value={reply}
            maxLength={5000}
            placeholder={`Write to ${t.name?.split(' ')[0] || 'the customer'}…`}
            onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && reply.trim()) send.mutate(undefined); }}
          />
          <div className="inbox-composer-foot">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSharing(true)}><Icon name="tag" size={14} />Share a product</button>
            <Checkbox label="Close after sending" checked={close} onChange={(e) => setClose(e.target.checked)} />
            <Button type="submit" loading={send.isPending} disabled={!reply.trim()} iconRight="arrowRight">Send</Button>
          </div>
        </form>
      </section>
      <aside className="inbox-info" aria-label="Customer">
        <div className="inbox-info-head">
          <Avatar name={t.name || t.email} size={56} />
          <strong>{t.name}</strong>
          <a className="small" href={`mailto:${t.email}`}>{t.email}</a>
          {t.customer?.phone && <span className="small muted">{t.customer.phone}</span>}
          {tier && tier.key !== 'none' && <span className={`tier tier-${tier.key}`}>{tier.label}</span>}
        </div>
        <div className="cust-actions" style={{ justifyContent: 'center' }}>
          {wa && <a className="btn btn-outline btn-sm" href={wa} target="_blank" rel="noreferrer"><Icon name="message" size={14} />WhatsApp</a>}
          {t.customer?.phone && <a className="btn btn-outline btn-sm" href={`tel:${String(t.customer.phone).replace(/[^\d+]/g, '')}`}><Icon name="phone" size={14} />Call</a>}
        </div>
        {t.customer && (
          <div className="cust-stats">
            <div><span className="tiny muted">Orders</span><strong>{number(t.customer.order_count)}</strong></div>
            <div><span className="tiny muted">Spent</span><strong>{money(t.customer.total_spent)}</strong></div>
            <div><span className="tiny muted">City</span><strong className="small">{t.customer.city ?? '—'}</strong></div>
          </div>
        )}
        <div>
          <h3 className="eyebrow" style={{ margin: '0 0 8px' }}>Recent orders</h3>
          {t.orders?.length ? (
            <div className="cust-orders">
              {t.orders.map((o: any) => (
                <Link key={o.id} to={`/admin/orders/${o.id}`} className="cust-order">
                  <strong>#{o.number}</strong>
                  <span className="tiny muted">{date(o.placed_at)}</span>
                  <StatusBadge status={o.status} />
                  <strong className="small tabular">{money(o.total, o.currency)}</strong>
                </Link>
              ))}
            </div>
          ) : <p className="small muted">No orders with this email yet.</p>}
        </div>
        <p className="tiny muted">Started {dateTime(t.created_at)}</p>
      </aside>
      {sharing && <ProductPicker onClose={() => setSharing(false)} onPick={(text) => { insert(text); setSharing(false); }} />}
      {managing && <QuickReplyEditor replies={replies} onClose={() => setManaging(false)} onSaved={() => { queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] }); toast('Quick replies saved'); setManaging(false); }} />}
    </>
  );
}

function ProductPicker({ onClose, onPick }: { onClose: () => void; onPick: (text: string) => void }) {
  const [q, setQ] = useState('');
  const slug = useActiveStore();
  const { data, isFetching } = useQuery({
    queryKey: ['admin', '/admin/products', 'picker', q],
    queryFn: () => api<{ items: any[] }>('/admin/products', { query: { q: q || undefined, pageSize: 8, status: 'active' } }),
  });
  const base = slug ? storefrontUrl(slug) : '';
  return (
    <Modal open onClose={onClose} title="Share a product" width={520}>
      <TextField label="Search products" hideLabel placeholder="Search by name or SKU" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <div className="picker-list">
        {data?.items.map((p) => (
          <button key={p.id} type="button" className="picker-item" onClick={() => onPick(`${p.title} · ${money(p.price)}\n${base}/products/${p.slug}`)}>
            {p.image ? <img src={p.image} alt="" /> : <span className="picker-ph">{String(p.title).slice(0, 1)}</span>}
            <span><strong className="small">{p.title}</strong><br /><span className="tiny muted">{money(p.price)}{p.stock !== undefined ? ` · ${p.stock} in stock` : ''}</span></span>
          </button>
        ))}
        {!isFetching && !data?.items.length && <p className="small muted">No active products match.</p>}
      </div>
    </Modal>
  );
}

function QuickReplyEditor({ replies, onClose, onSaved }: { replies: QuickReply[]; onClose: () => void; onSaved: () => void }) {
  const [items, setItems] = useState<QuickReply[]>(replies);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = useMemo(() => items.every((i) => i.title.trim() && i.body.trim()), [items]);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/admin/settings/quick_replies', { method: 'PUT', body: { value: { items: items.map((i) => ({ ...i, title: i.title.trim(), body: i.body.trim() })) }, isPublic: false } });
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Quick replies"
      width={620}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy} disabled={!valid}>Save</Button></>}
    >
      <p className="small muted" style={{ marginTop: 0 }}>Type <span className="mono">{'{name}'}</span> to insert the customer's first name.</p>
      {error && <Alert kind="danger">{error}</Alert>}
      <div className="stack">
        {items.map((item, i) => (
          <div key={item.id} className="qr-row">
            <TextField label="Button label" maxLength={40} value={item.title} onChange={(e) => setItems(items.map((x, idx) => (idx === i ? { ...x, title: e.target.value } : x)))} />
            <TextArea label="Message" rows={2} maxLength={1000} value={item.body} onChange={(e) => setItems(items.map((x, idx) => (idx === i ? { ...x, body: e.target.value } : x)))} />
            <Button variant="ghost" size="sm" icon="trash" onClick={() => setItems(items.filter((_, idx) => idx !== i))}>Remove</Button>
          </div>
        ))}
        {items.length < 12 && <div><Button variant="outline" icon="plus" onClick={() => setItems([...items, { id: Math.random().toString(36).slice(2, 10), title: '', body: '' }])}>Add quick reply</Button></div>}
      </div>
    </Modal>
  );
}
