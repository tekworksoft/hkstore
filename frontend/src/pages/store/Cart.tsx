import { useState } from 'react';
import { Seo } from '@/components/Seo';
import { CartLineItem, FreeShippingMeter } from '@/components/store/CartDrawer';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Alert, EmptyState, PageLoader } from '@/components/ui/Feedback';
import { money } from '@/lib/format';
import { Cart as CartType } from '@/lib/types';
import { useCart } from '@/providers/CartProvider';

export function DiscountForm() {
  const { cart, applyDiscount, removeDiscount, pending } = useCart();
  const [code, setCode] = useState('');
  const submit = async () => {
    if (!code.trim()) return;
    await applyDiscount(code.trim()).then(() => setCode('')).catch(() => undefined);
  };
  if (cart?.discount?.valid) {
    return (
      <div className="spread small">
        <span className="badge badge-success">{cart.discount.code.toUpperCase()}</span>
        <span className="muted">{cart.discount.message}</span>
        <button className="link-btn small" onClick={() => removeDiscount()} disabled={pending}>Remove</button>
      </div>
    );
  }
  return (
    <div className="cluster" style={{ flexWrap: 'nowrap' }} role="group" aria-label="Discount code">
      <input
        className="input input-sm"
        placeholder="Discount code"
        aria-label="Discount code"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submit();
          }
        }}
        autoCapitalize="characters"
        enterKeyHint="done"
      />
      <Button variant="outline" size="sm" loading={pending} onClick={submit}>Apply</Button>
    </div>
  );
}

export function OrderSummary({ cart, shippingKnown }: { cart: CartType; shippingKnown?: boolean }) {
  return (
    <div className="summary">
      <div className="summary-row"><span>Subtotal · {cart.itemCount} {cart.itemCount === 1 ? 'item' : 'items'}</span><span className="tabular">{money(cart.subtotal)}</span></div>
      {cart.groupDiscount > 0 && <div className="summary-row"><span>Member discount</span><span className="tabular discount">−{money(cart.groupDiscount)}</span></div>}
      {cart.codeDiscount > 0 && <div className="summary-row"><span>Discount</span><span className="tabular discount">−{money(cart.codeDiscount)}</span></div>}
      <div className="summary-row"><span>Shipping</span><span className="tabular">{shippingKnown ? (cart.shippingTotal ? money(cart.shippingTotal) : 'Free') : 'Calculated at checkout'}</span></div>
      {shippingKnown && <div className="summary-row"><span>Tax</span><span className="tabular">{money(cart.taxTotal)}</span></div>}
      <div className="summary-row total"><span>Total</span><span className="tabular">{money(shippingKnown ? cart.total : cart.subtotal - cart.discountTotal)}</span></div>
    </div>
  );
}

export default function CartPage() {
  const { cart, loading } = useCart();
  if (loading) return <PageLoader />;
  const lines = cart?.lines ?? [];
  return (
    <div className="container">
      <Seo title="Your bag" noindex />
      <header className="page-head">
        <h1 className="h1">Your bag</h1>
      </header>
      {lines.length === 0 ? (
        <EmptyState icon="bag" title="Your bag is empty" action={<ButtonLink to="/shop">Continue shopping</ButtonLink>}>
          Browse the collection and add something worth keeping.
        </EmptyState>
      ) : (
        <div className="cart-page">
          <section aria-label="Items">
            {cart!.issues.length > 0 && <Alert kind="warning">Some items need attention before checkout: {cart!.issues.join('; ')}.</Alert>}
            {lines.map((line) => <CartLineItem key={line.variantId} line={line} />)}
          </section>
          <aside className="card stack checkout-aside" aria-label="Summary">
            <FreeShippingMeter subtotal={cart!.subtotal - cart!.discountTotal} />
            <DiscountForm />
            <OrderSummary cart={cart!} />
            <ButtonLink to="/checkout" variant="accent" size="lg" block iconRight="arrowRight" aria-disabled={cart!.issues.length > 0} onClick={(e) => cart!.issues.length && e.preventDefault()}>
              Checkout
            </ButtonLink>
            <ButtonLink to="/shop" variant="ghost" block>Continue shopping</ButtonLink>
          </aside>
        </div>
      )}
    </div>
  );
}
