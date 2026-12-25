import { useMutation, useQuery } from '@tanstack/react-query';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Seo } from '@/components/Seo';
import { AddressFields, emptyAddress } from '@/components/store/AddressFields';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ProductImage } from '@/components/ui/Display';
import { Checkbox, Radio, TextArea, TextField } from '@/components/ui/Field';
import { Alert, EmptyState, PageLoader } from '@/components/ui/Feedback';
import { track } from '@/lib/analytics';
import { api, ApiError, cartToken } from '@/lib/api';
import { money, toCamel } from '@/lib/format';
import { Address, Cart } from '@/lib/types';
import { useCheckoutOptions } from '@/hooks/useCheckoutOptions';
import { useAuth } from '@/providers/AuthProvider';
import { useCart } from '@/providers/CartProvider';
import { useStore } from '@/providers/StoreProvider';
import { DiscountForm, OrderSummary } from './Cart';

interface PlaceOrderResult {
  order: { id: string; number: number; accessToken: string };
  payment: { provider: string; status: string; redirectUrl: string | null };
}

function validate(email: string, address: Address) {
  const errors: Record<string, string> = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Enter a valid email address.';
  if (address.fullName.trim().length < 2) errors.fullName = 'Enter the recipient’s full name.';
  if (address.line1.trim().length < 3) errors.line1 = 'Enter a street address.';
  if (!address.city.trim()) errors.city = 'Enter a city.';
  if (address.phone && !/^[+\d\s().-]{6,24}$/.test(address.phone)) errors.phone = 'Enter a valid phone number.';
  return errors;
}

export default function Checkout() {
  const { settings } = useStore();
  const { session, profile } = useAuth();
  const { cart, loading } = useCart();
  const navigate = useNavigate();
  const options = useCheckoutOptions();
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState<Address>(emptyAddress(settings.store.country));
  const [shippingMethodId, setShippingMethodId] = useState<string>('');
  const [paymentProvider, setPaymentProvider] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [notes, setNotes] = useState('');
  const [saveAddress, setSaveAddress] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const saved = useQuery({
    queryKey: ['account', 'addresses'],
    queryFn: () => api<Record<string, unknown>[]>('/account/addresses'),
    enabled: Boolean(session),
  });

  useEffect(() => track('checkout_start'), []);
  useEffect(() => {
    if (profile?.email) setEmail(profile.email);
  }, [profile?.email]);
  useEffect(() => {
    const preferred = saved.data?.find((a) => a.is_default) ?? saved.data?.[0];
    if (preferred && !address.line1) setAddress({ ...emptyAddress(), ...(toCamel(preferred) as unknown as Address) });
  }, [saved.data]);
  useEffect(() => {
    if (options.data && !paymentProvider) setPaymentProvider(options.data.paymentProviders[0]?.id ?? '');
    if (options.data?.paymentMethods?.length && !paymentMethod) setPaymentMethod(options.data.paymentMethods[0]!.id);
  }, [options.data, paymentProvider, paymentMethod]);

  const quoteKey = useMemo(() => ({ country: address.country, region: address.region, shippingMethodId, items: cart?.itemCount, sub: cart?.subtotal, code: cart?.discount?.code }), [address.country, address.region, shippingMethodId, cart?.itemCount, cart?.subtotal, cart?.discount?.code]);
  const quote = useQuery({
    queryKey: ['checkout-quote', quoteKey],
    queryFn: () => api<Cart>('/checkout/quote', { method: 'POST', body: { country: address.country, region: address.region || undefined, shippingMethodId: shippingMethodId || undefined } }),
    enabled: Boolean(cart?.lines.length),
    placeholderData: (prev) => prev,
  });

  useEffect(() => {
    const opts = quote.data?.shippingOptions ?? [];
    if (opts.length && !opts.some((o) => o.id === shippingMethodId)) setShippingMethodId(opts[0].id);
  }, [quote.data, shippingMethodId]);

  const place = useMutation({
    mutationFn: () =>
      api<PlaceOrderResult>('/checkout/orders', {
        method: 'POST',
        body: {
          email,
          shippingAddress: { ...address, line2: address.line2 || undefined, region: address.region || undefined, postalCode: address.postalCode || undefined, phone: address.phone || undefined },
          shippingMethodId,
          paymentProvider,
          paymentMethod: paymentProvider === 'manual' && paymentMethod ? paymentMethod : undefined,
          notes: notes || undefined,
          saveAddress: Boolean(session) && saveAddress,
          expectedTotal: quote.data?.total,
        },
      }),
    onSuccess: (result) => {
      if (!session) cartToken.set(null);
      if (result.payment.redirectUrl) window.location.assign(result.payment.redirectUrl);
      else navigate(`/checkout/complete?order=${result.order.accessToken}`, { replace: true });
    },
    onError: (error) => {
      const details = error instanceof ApiError && Array.isArray(error.details) ? ` ${error.details.join('; ')}` : '';
      setServerError(`${error.message}${details}`);
      quote.refetch();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
  });

  if (loading || options.isPending) return <PageLoader />;
  if (!cart?.lines.length) {
    return (
      <div className="container section">
        <EmptyState icon="bag" title="Your bag is empty" action={<ButtonLink to="/shop">Continue shopping</ButtonLink>}>Add something to your bag to check out.</EmptyState>
      </div>
    );
  }
  if (!session && options.data?.guestCheckout === false) {
    return (
      <div className="container section">
        <EmptyState icon="user" title="Sign in to check out" action={<ButtonLink to="/login?next=/checkout">Sign in</ButtonLink>}>Guest checkout is currently unavailable.</EmptyState>
      </div>
    );
  }

  const summary = quote.data ?? cart;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);
    const found = validate(email, address);
    setErrors(found);
    if (Object.keys(found).length) {
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    place.mutate();
  };
  const provider = options.data?.paymentProviders.find((p) => p.id === paymentProvider);

  return (
    <div className="container">
      <Seo title="Checkout" noindex />
      <header className="page-head">
        <span className="eyebrow">Secure checkout</span>
        <h1 className="h1">Checkout</h1>
      </header>
      <form className="checkout" onSubmit={submit} noValidate>
        <div className="stack" style={{ '--stack-gap': 'var(--space-6)' } as React.CSSProperties}>
          {serverError && <Alert kind="danger">{serverError}</Alert>}
          <section className="checkout-section">
            <div className="spread">
              <h2><span className="section-index">01</span>Contact</h2>
              {!session && <span className="small">Have an account? <Link to="/login?next=/checkout">Sign in</Link></span>}
            </div>
            <TextField label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} disabled={Boolean(session)} hint="Order confirmation and tracking updates are sent here." />
          </section>

          <section className="checkout-section">
            <h2><span className="section-index">02</span>Shipping address</h2>
            {saved.data && saved.data.length > 1 && (
              <div className="cluster">
                {saved.data.map((a) => (
                  <button type="button" key={String(a.id)} className="chip" aria-pressed={address.line1 === a.line1 && address.city === a.city} onClick={() => setAddress({ ...emptyAddress(), ...(toCamel(a) as unknown as Address) })}>
                    {String(a.label || a.line1)}
                  </button>
                ))}
              </div>
            )}
            <AddressFields value={address} onChange={setAddress} errors={errors} />
            {session && <Checkbox label="Save this address to my account" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} />}
          </section>

          <section className="checkout-section">
            <h2><span className="section-index">03</span>Delivery</h2>
            {quote.data?.shippingOptions.length === 0 && <Alert kind="warning">We do not currently ship to this destination.</Alert>}
            <div className="stack" style={{ '--stack-gap': '10px' } as React.CSSProperties} role="radiogroup" aria-label="Shipping method">
              {(quote.data?.shippingOptions ?? []).map((o) => (
                <label key={o.id} className="option-card">
                  <Radio name="shipping" label={<><strong>{o.name}</strong><br /><span className="muted small">{o.description} · {o.minDays}–{o.maxDays} business days</span></>} checked={shippingMethodId === o.id} onChange={() => setShippingMethodId(o.id)} />
                  <span className="tabular" style={{ fontWeight: 600 }}>{o.cost ? money(o.cost) : 'Free'}</span>
                </label>
              ))}
            </div>
          </section>

          <section className="checkout-section">
            <h2><span className="section-index">04</span>Payment</h2>
            <div className="stack" style={{ '--stack-gap': '10px' } as React.CSSProperties} role="radiogroup" aria-label="Payment method">
              {options.data?.paymentProviders.flatMap((p) => p.id === 'manual' && options.data?.paymentMethods?.length ? options.data.paymentMethods.map((m) => (
                <label key={`manual-${m.id}`} className="option-card">
                  <Radio
                    name="payment"
                    label={<><strong>{m.label}</strong><br /><span className="muted small">{m.transfer ? `After you order, we show the ${m.id === 'bank' ? 'bank' : m.label} account details. Send the money there, then upload the receipt.` : 'Pay in cash when your order arrives.'}</span></>}
                    checked={paymentProvider === 'manual' && paymentMethod === m.id}
                    onChange={() => { setPaymentProvider('manual'); setPaymentMethod(m.id); }}
                  />
                </label>
              )) : [(
                <label key={p.id} className="option-card">
                  <Radio name="payment" label={<><strong>{p.label}</strong><br /><span className="muted small">{p.redirects ? 'You will be redirected to our payment partner to pay securely.' : 'No payment is taken online. We will confirm your order and payment details by email.'}</span></>} checked={paymentProvider === p.id} onChange={() => setPaymentProvider(p.id)} />
                </label>
              )])}
            </div>
            <TextArea label="Order notes (optional)" rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </section>

          <Button type="submit" variant="accent" size="lg" block loading={place.isPending} disabled={!shippingMethodId || !paymentProvider || (summary?.issues.length ?? 0) > 0}>
            {provider?.redirects ? 'Continue to payment' : 'Place order'} · {money(summary.total)}
          </Button>
          <p className="tiny muted" style={{ textAlign: 'center' }}>
            By placing your order you agree to our <Link to="/policies/terms">terms</Link> and <Link to="/policies/privacy">privacy policy</Link>. {options.data?.paymentProviders.some((p) => p.redirects) && <>Card details are entered on our payment partner’s secure page and never stored by {settings.store.name}.</>}
          </p>
        </div>

        <aside className="card stack checkout-aside" aria-label="Order summary">
          <h2 className="h4">Order summary</h2>
          <div className="stack" style={{ '--stack-gap': '12px' } as React.CSSProperties}>
            {cart.lines.map((l) => (
              <div key={l.variantId} className="cluster" style={{ flexWrap: 'nowrap' }}>
                <div style={{ width: 52, borderRadius: 8, overflow: 'hidden', flex: 'none', position: 'relative' }}>
                  <ProductImage image={l.image ? { url: l.image, alt: l.title } : null} seed={l.slug} title={l.title} sizes="52px" className="mini" />
                  <span className="badge badge-ink" style={{ position: 'absolute', top: -2, right: -2, padding: '0 6px' }}>{l.quantity}</span>
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="small truncate" style={{ fontWeight: 600 }}>{l.title}</div>
                  {l.variantTitle !== 'Default' && <div className="tiny muted">{l.variantTitle}</div>}
                </div>
                <span className="small tabular">{money(l.lineTotal)}</span>
              </div>
            ))}
          </div>
          <DiscountForm />
          <OrderSummary cart={summary} shippingKnown={Boolean(summary.shippingMethod)} />
        </aside>
      </form>
    </div>
  );
}
