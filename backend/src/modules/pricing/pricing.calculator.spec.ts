import { calculateTotals } from './pricing.calculator';

const lines = [
  { variantId: 'a', unitPrice: 19.99, quantity: 3 },
  { variantId: 'b', unitPrice: 45, quantity: 1 },
];

describe('calculateTotals', () => {
  it('sums lines in integer cents', () => {
    const t = calculateTotals({ lines });
    expect(t.subtotal).toBe(104.97);
    expect(t.total).toBe(104.97);
  });

  it('applies percentage discounts after group discounts', () => {
    const t = calculateTotals({ lines, groupDiscountPercent: 10, discount: { type: 'percentage', value: 10 } });
    expect(t.groupDiscount).toBe(10.5);
    expect(t.codeDiscount).toBe(9.45);
    expect(t.discountTotal).toBe(19.95);
    expect(t.total).toBe(85.02);
  });

  it('caps fixed discounts at the merchandise value', () => {
    const t = calculateTotals({ lines: [{ variantId: 'a', unitPrice: 5, quantity: 1 }], discount: { type: 'fixed', value: 20 } });
    expect(t.codeDiscount).toBe(5);
    expect(t.total).toBe(0);
  });

  it('charges shipping unless the free threshold or a free shipping code applies', () => {
    const shipping = { rate: 6, freeOver: 150 };
    expect(calculateTotals({ lines, shipping }).shippingTotal).toBe(6);
    expect(calculateTotals({ lines: [{ variantId: 'x', unitPrice: 200, quantity: 1 }], shipping }).shippingTotal).toBe(0);
    expect(calculateTotals({ lines, shipping, discount: { type: 'free_shipping', value: 0 } }).shippingTotal).toBe(0);
  });

  it('evaluates the free shipping threshold after discounts', () => {
    const t = calculateTotals({ lines: [{ variantId: 'x', unitPrice: 160, quantity: 1 }], shipping: { rate: 6, freeOver: 150 }, discount: { type: 'percentage', value: 10 } });
    expect(t.shippingTotal).toBe(6);
  });

  it('computes tax on merchandise and optionally shipping', () => {
    const base = { lines: [{ variantId: 'x', unitPrice: 100, quantity: 1 }], shipping: { rate: 10, freeOver: null } };
    expect(calculateTotals({ ...base, tax: { rate: 0.08, appliesToShipping: false } }).taxTotal).toBe(8);
    const withShipping = calculateTotals({ ...base, tax: { rate: 0.08, appliesToShipping: true } });
    expect(withShipping.taxTotal).toBe(8.8);
    expect(withShipping.total).toBe(118.8);
  });

  it('returns zero shipping for an empty cart', () => {
    expect(calculateTotals({ lines: [], shipping: { rate: 6, freeOver: null } }).total).toBe(0);
  });
});
