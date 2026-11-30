import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { Seo } from '@/components/Seo';
import { OrderDetails } from '@/components/store/OrderDetails';
import { Button, ButtonLink } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { Alert, ErrorState, PageLoader } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { OrderView } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';

function useOrderByToken(token: string | null, poll: boolean) {
  return useQuery({
    queryKey: ['order', token],
    queryFn: () => api<OrderView>(`/orders/by-token/${token}`),
    enabled: Boolean(token),
    refetchInterval: (q) => (poll && q.state.data?.payment_status === 'pending' && q.state.data.payment_provider !== 'manual' ? 3000 : false),
  });
}

function ResultHero({ order, cancelled }: { order: OrderView; cancelled: boolean }) {
  const retry = useMutation({
    mutationFn: () => api<{ payment: { redirectUrl: string | null } }>(`/checkout/orders/${order.access_token}/retry-payment`, { method: 'POST' }),
    onSuccess: (r) => r.payment.redirectUrl && window.location.assign(r.payment.redirectUrl),
  });
  const failed = order.payment_status === 'failed' || order.status === 'cancelled';
  const awaitingRedirectPayment = order.payment_status === 'pending' && order.payment_provider !== 'manual';
  const kind = failed ? 'fail' : awaitingRedirectPayment ? 'warn' : '';
  const title = failed ? 'Payment was not completed' : awaitingRedirectPayment ? (cancelled ? 'Payment not finished' : 'Confirming your payment…') : 'Thank you for your order';
  const message = failed
    ? 'No charge was made and the items were returned to stock. You are welcome to place the order again.'
    : awaitingRedirectPayment
      ? cancelled ? 'Your order is reserved for a short time. Complete payment to confirm it.' : 'This usually takes a few seconds. You can safely leave this page; we will email you.'
      : `A confirmation has been sent to ${order.email}.`;
  return (
    <div className="result-hero">
      <div className={`result-icon ${kind}`}>
        <Icon name={failed ? 'close' : awaitingRedirectPayment ? 'card' : 'check'} size={32} />
      </div>
      <h1 className="h1">{title}</h1>
      <p className="muted" style={{ maxWidth: '52ch' }}>{message}</p>
      <div className="cluster" style={{ justifyContent: 'center' }}>
        {awaitingRedirectPayment && cancelled && <Button variant="accent" onClick={() => retry.mutate()} loading={retry.isPending}>Complete payment</Button>}
        {failed ? <ButtonLink to="/shop">Back to shop</ButtonLink> : <ButtonLink to="/shop" variant="outline">Continue shopping</ButtonLink>}
      </div>
      {retry.error && <Alert kind="danger">{retry.error.message}</Alert>}
    </div>
  );
}

export function CheckoutComplete() {
  const [params] = useSearchParams();
  const token = params.get('order');
  const cancelled = params.get('cancelled') === '1';
  const queryClient = useQueryClient();
  const { data, isPending, error } = useOrderByToken(token, true);
  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: ['cart'] });
  }, [queryClient]);
  if (!token) return <div className="container section"><ErrorState error={new Error('Missing order reference.')} /></div>;
  if (isPending) return <PageLoader />;
  if (error) return <div className="container section"><ErrorState error={error} /></div>;
  return (
    <div className="container">
      <Seo title="Order confirmation" noindex />
      <ResultHero order={data} cancelled={cancelled} />
      <OrderDetails order={data} />
    </div>
  );
}

export function OrderByToken() {
  const { token } = useParams();
  const { data, isPending, error } = useOrderByToken(token ?? null, false);
  if (isPending) return <PageLoader />;
  if (error) return <div className="container section"><ErrorState error={error} /></div>;
  return (
    <div className="container">
      <Seo title={`Order #${data.number}`} noindex />
      <header className="page-head"><h1 className="h1">Order #{data.number}</h1></header>
      <OrderDetails order={data} />
    </div>
  );
}

export function TrackOrder() {
  const { session } = useAuth();
  const [form, setForm] = useState({ number: '', email: '' });
  const track = useMutation({ mutationFn: () => api<OrderView>('/orders/track', { method: 'POST', body: { number: Number(form.number.replace(/\D/g, '')), email: form.email.trim() } }) });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    track.mutate();
  };
  return (
    <div className="container">
      <Seo title="Track your order" description="Check the status of your order with your order number and email." />
      <header className="page-head">
        <span className="eyebrow">Order status</span>
        <h1 className="h1">Track your order</h1>
        <p className="muted">Enter the order number from your confirmation email and the email you used at checkout.{session && ' Signed-in customers can also see every order in their account.'}</p>
      </header>
      <form className="card form-grid" onSubmit={submit} style={{ maxWidth: 720, alignItems: 'end' }}>
        <TextField label="Order number" inputMode="numeric" placeholder="100042" required value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} />
        <TextField label="Email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Button type="submit" loading={track.isPending} icon="search">Find order</Button>
      </form>
      {track.error && <div style={{ marginTop: 16, maxWidth: 720 }}><Alert kind="danger">{track.error.message === 'Order not found' ? 'We could not find an order with those details. Check the number and email and try again.' : track.error.message}</Alert></div>}
      {track.data && <div style={{ marginTop: 32 }}><OrderDetails order={track.data} /></div>}
    </div>
  );
}
