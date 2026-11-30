import { Link, useNavigate } from 'react-router';
import { money } from '@/lib/format';
import { CartLine } from '@/lib/types';
import { useFreeShippingThreshold } from '@/hooks/useCheckoutOptions';
import { useCart } from '@/providers/CartProvider';
import { Button, ButtonLink } from '../ui/Button';
import { ProductImage, QuantityInput } from '../ui/Display';
import { EmptyState } from '../ui/Feedback';
import { Drawer } from '../ui/Overlay';

export function CartLineItem({ line, compact }: { line: CartLine; compact?: boolean }) {
  const { update, remove, pending } = useCart();
  return (
    <div className="cart-line">
      <Link to={`/products/${line.slug}`} className="cart-line-media" tabIndex={-1} aria-hidden="true">
        <ProductImage image={line.image ? { url: line.image, alt: line.title } : null} seed={line.slug} title={line.title} sizes="80px" />
      </Link>
      <div className="cart-line-body">
        <div className="cart-line-top">
          <div style={{ minWidth: 0 }}>
            <Link to={`/products/${line.slug}`} className="cart-line-title">
              {line.title}
            </Link>
            {line.variantTitle !== 'Default' && <div className="small muted">{line.variantTitle}</div>}
          </div>
          <span className="tabular" style={{ fontWeight: 600 }}>{money(line.lineTotal)}</span>
        </div>
        {line.issue && <span className="field-error">{line.issue.charAt(0).toUpperCase() + line.issue.slice(1)}</span>}
        <div className="cart-line-actions">
          <QuantityInput value={line.quantity} max={Math.max(line.quantity, Math.min(line.stock, 99))} onChange={(q) => update(line.variantId, q)} disabled={pending} label={`Quantity for ${line.title}`} />
          <button className="link-btn small muted" onClick={() => remove(line.variantId)} disabled={pending}>
            Remove
          </button>
        </div>
        {!compact && <span className="tiny muted mono">{line.sku}</span>}
      </div>
    </div>
  );
}

export function FreeShippingMeter({ subtotal }: { subtotal: number }) {
  const threshold = useFreeShippingThreshold();
  if (!threshold) return null;
  const remaining = Math.max(0, threshold - subtotal);
  const pct = Math.min(100, (subtotal / threshold) * 100);
  return (
    <div className="free-ship">
      <span>{remaining > 0 ? <>You are <strong>{money(remaining)}</strong> away from free standard shipping.</> : <>Your order ships free with standard delivery.</>}</span>
      <div className="free-ship-bar" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function CartDrawer() {
  const { cart, open, setOpen } = useCart();
  const navigate = useNavigate();
  const lines = cart?.lines ?? [];
  const close = () => setOpen(false);

  return (
    <Drawer
      open={open}
      onClose={close}
      title={`Your bag${cart?.itemCount ? ` (${cart.itemCount})` : ''}`}
      footer={
        lines.length > 0 && (
          <div className="stack">
            <div className="summary">
              <div className="summary-row">
                <span>Subtotal</span>
                <span className="tabular">{money(cart!.subtotal)}</span>
              </div>
              {cart!.discountTotal > 0 && (
                <div className="summary-row">
                  <span>Discounts</span>
                  <span className="tabular discount">−{money(cart!.discountTotal)}</span>
                </div>
              )}
              <p className="tiny muted">Shipping and taxes are calculated at checkout.</p>
            </div>
            <Button variant="accent" size="lg" block iconRight="arrowRight" disabled={cart!.issues.length > 0} onClick={() => { close(); navigate('/checkout'); }}>
              Checkout · {money(cart!.subtotal - cart!.discountTotal)}
            </Button>
            <ButtonLink to="/cart" variant="outline" block onClick={close}>
              View bag
            </ButtonLink>
          </div>
        )
      }
    >
      {lines.length === 0 ? (
        <EmptyState icon="bag" title="Your bag is empty" action={<ButtonLink to="/shop" onClick={close}>Start shopping</ButtonLink>}>
          Everything you add will wait for you here.
        </EmptyState>
      ) : (
        <div className="stack">
          <FreeShippingMeter subtotal={cart!.subtotal - cart!.discountTotal} />
          <div>
            {lines.map((line) => (
              <CartLineItem key={line.variantId} line={line} compact />
            ))}
          </div>
        </div>
      )}
    </Drawer>
  );
}
