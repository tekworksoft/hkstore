import { fromCents, toCents } from '../../common/utils/money';

export interface PricedLine {
  variantId: string;
  unitPrice: number;
  quantity: number;
}

export interface DiscountRule {
  type: 'percentage' | 'fixed' | 'free_shipping';
  value: number;
}

export interface ShippingRule {
  rate: number;
  freeOver: number | null;
}

export interface TaxRule {
  rate: number;
  appliesToShipping: boolean;
}

export interface Totals {
  subtotal: number;
  groupDiscount: number;
  codeDiscount: number;
  discountTotal: number;
  shippingTotal: number;
  taxTotal: number;
  total: number;
}

export function calculateTotals(input: {
  lines: PricedLine[];
  groupDiscountPercent?: number;
  discount?: DiscountRule | null;
  shipping?: ShippingRule | null;
  tax?: TaxRule | null;
}): Totals {
  const subtotalCents = input.lines.reduce((sum, l) => sum + toCents(l.unitPrice) * l.quantity, 0);
  const groupCents = Math.round((subtotalCents * Math.min(Math.max(input.groupDiscountPercent ?? 0, 0), 100)) / 100);
  const afterGroup = subtotalCents - groupCents;

  let codeCents = 0;
  let freeShipping = false;
  if (input.discount) {
    if (input.discount.type === 'percentage') codeCents = Math.round((afterGroup * Math.min(input.discount.value, 100)) / 100);
    else if (input.discount.type === 'fixed') codeCents = Math.min(toCents(input.discount.value), afterGroup);
    else freeShipping = true;
  }
  const merchandiseCents = afterGroup - codeCents;

  let shippingCents = 0;
  if (input.shipping && !freeShipping && subtotalCents > 0) {
    const qualifiesFree = input.shipping.freeOver !== null && merchandiseCents >= toCents(input.shipping.freeOver);
    shippingCents = qualifiesFree ? 0 : toCents(input.shipping.rate);
  }

  const taxableCents = merchandiseCents + (input.tax?.appliesToShipping ? shippingCents : 0);
  const taxCents = input.tax ? Math.round(taxableCents * input.tax.rate) : 0;

  return {
    subtotal: fromCents(subtotalCents),
    groupDiscount: fromCents(groupCents),
    codeDiscount: fromCents(codeCents),
    discountTotal: fromCents(groupCents + codeCents),
    shippingTotal: fromCents(shippingCents),
    taxTotal: fromCents(taxCents),
    total: fromCents(merchandiseCents + shippingCents + taxCents),
  };
}
