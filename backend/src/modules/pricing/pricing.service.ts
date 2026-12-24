import { Injectable } from '@nestjs/common';
import { DatabaseService, Tx } from '../../common/database/database.service';
import { calculateTotals, DiscountRule, Totals } from './pricing.calculator';

export interface QuoteLineInput {
  variantId: string;
  quantity: number;
}

export interface QuoteInput {
  storeId: string;
  lines: QuoteLineInput[];
  discountCode?: string | null;
  shippingMethodId?: string | null;
  country?: string | null;
  region?: string | null;
  userId?: string | null;
  email?: string | null;
  lock?: boolean;
}

export interface QuoteLine {
  variantId: string;
  productId: string;
  slug: string;
  title: string;
  variantTitle: string;
  sku: string;
  image: string | null;
  unitPrice: number;
  compareAtPrice: number | null;
  quantity: number;
  lineTotal: number;
  stock: number;
  available: boolean;
  issue: string | null;
}

export interface DiscountState {
  code: string;
  valid: boolean;
  message: string;
  id?: string;
  type?: DiscountRule['type'];
}

export interface ShippingOption {
  id: string;
  name: string;
  description: string | null;
  minDays: number;
  maxDays: number;
  cost: number;
}

export interface Quote extends Totals {
  currency: string;
  lines: QuoteLine[];
  itemCount: number;
  discount: DiscountState | null;
  shippingMethod: ShippingOption | null;
  shippingOptions: ShippingOption[];
  taxRate: number;
  issues: string[];
}

@Injectable()
export class PricingService {
  constructor(private readonly db: DatabaseService) {}

  async quote(input: QuoteInput, currency: string, tx: Tx = this.db): Promise<Quote> {
    const lines = await this.loadLines(input, tx);
    const pricedLines = lines.filter((l) => l.available).map((l) => ({ variantId: l.variantId, unitPrice: l.unitPrice, quantity: l.quantity }));
    const subtotal = pricedLines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);

    const groupDiscountPercent = await this.groupDiscount(input.storeId, input.userId, tx);
    const discount = input.discountCode ? await this.validateDiscount(input.storeId, input.discountCode, subtotal, input.userId, input.email, tx) : null;
    const tax = input.country ? await this.taxRate(input.storeId, input.country, input.region, tx) : null;
    const methods = await this.shippingMethods(input.storeId, input.country, tx);

    const rule = discount?.valid ? (await tx.one(`select type, value from discounts where id = $1`, [discount.id])) as DiscountRule : null;
    const baseTotals = calculateTotals({ lines: pricedLines, groupDiscountPercent, discount: rule, tax });
    const shippingOptions = methods.map((m) => ({
      id: m.id, name: m.name, description: m.description, minDays: m.min_days, maxDays: m.max_days,
      cost: calculateTotals({ lines: pricedLines, groupDiscountPercent, discount: rule, shipping: { rate: m.rate, freeOver: m.free_over } }).shippingTotal,
    }));
    const selected = shippingOptions.find((o) => o.id === input.shippingMethodId) ?? null;
    const selectedMethod = selected ? methods.find((m) => m.id === selected.id)! : null;
    const totals = selectedMethod
      ? calculateTotals({ lines: pricedLines, groupDiscountPercent, discount: rule, tax, shipping: { rate: selectedMethod.rate, freeOver: selectedMethod.free_over } })
      : baseTotals;

    return {
      currency,
      lines,
      itemCount: lines.reduce((s, l) => s + l.quantity, 0),
      discount,
      shippingMethod: selected,
      shippingOptions,
      taxRate: tax?.rate ?? 0,
      issues: lines.filter((l) => l.issue).map((l) => `${l.title}: ${l.issue}`),
      ...totals,
    };
  }

  private async loadLines(input: QuoteInput, tx: Tx): Promise<QuoteLine[]> {
    if (!input.lines.length) return [];
    const ids = input.lines.map((l) => l.variantId);
    const rows = await tx.many(
      `select v.id as variant_id, v.product_id, p.slug, p.title, v.title as variant_title, v.sku::text as sku, v.stock,
         coalesce(v.price, p.price) as unit_price, coalesce(v.compare_at_price, p.compare_at_price) as compare_at_price,
         v.is_active and p.status = 'active' as sellable,
         (select url from product_images where product_id = p.id order by sort_order limit 1) as image
       from product_variants v join products p on p.id = v.product_id
       where v.id = any($1::uuid[]) and p.store_id = $2
       order by v.id
       ${input.lock ? 'for update of v' : ''}`,
      [ids, input.storeId],
    );
    const byId = new Map(rows.map((r) => [r.variant_id, r]));
    return input.lines.flatMap((line) => {
      const r = byId.get(line.variantId);
      if (!r) return [];
      const issue = !r.sellable ? 'no longer available' : r.stock <= 0 ? 'out of stock' : r.stock < line.quantity ? `only ${r.stock} left` : null;
      return [{
        variantId: r.variant_id, productId: r.product_id, slug: r.slug, title: r.title, variantTitle: r.variant_title, sku: r.sku,
        image: r.image, unitPrice: r.unit_price, compareAtPrice: r.compare_at_price, quantity: line.quantity,
        lineTotal: Math.round(r.unit_price * line.quantity * 100) / 100, stock: r.stock,
        available: Boolean(r.sellable) && r.stock >= line.quantity, issue,
      }];
    });
  }

  private async groupDiscount(storeId: string, userId: string | null | undefined, tx: Tx) {
    if (!userId) return 0;
    const row = await tx.maybeOne<{ discount_percent: number }>(
      `select g.discount_percent from store_customers c join customer_groups g on g.id = c.group_id where c.user_id = $1 and c.store_id = $2`,
      [userId, storeId],
    );
    return row?.discount_percent ?? 0;
  }

  async validateDiscount(storeId: string, code: string, subtotal: number, userId?: string | null, email?: string | null, tx: Tx = this.db): Promise<DiscountState> {
    const d = await tx.maybeOne(`select * from discounts where code = $1 and store_id = $2`, [code.trim(), storeId]);
    const invalid = (message: string): DiscountState => ({ code, valid: false, message });
    if (!d || !d.is_active) return invalid('This code is not valid.');
    const now = new Date();
    if (d.starts_at && new Date(d.starts_at) > now) return invalid('This code is not active yet.');
    if (d.ends_at && new Date(d.ends_at) <= now) return invalid('This code has expired.');
    if (d.usage_limit !== null && d.usage_count >= d.usage_limit) return invalid('This code has reached its usage limit.');
    if (subtotal < d.min_subtotal) return invalid(`Spend ${d.min_subtotal.toFixed(2)} or more to use this code.`);
    if (d.per_customer_limit !== null && (userId || email)) {
      const { count } = await tx.one<{ count: number }>(
        `select count(*)::int as count from orders where discount_id = $1 and status not in ('cancelled') and (user_id = $2 or email = $3)`,
        [d.id, userId ?? null, email ?? null],
      );
      if (count >= d.per_customer_limit) return invalid('You have already used this code.');
    }
    const label = d.type === 'percentage' ? `${d.value}% off` : d.type === 'fixed' ? `${d.value.toFixed(2)} off` : 'Free shipping';
    return { code: d.code, valid: true, message: d.description || label, id: d.id, type: d.type };
  }

  private async taxRate(storeId: string, country: string, region: string | null | undefined, tx: Tx) {
    const row = await tx.maybeOne<{ rate: number; applies_to_shipping: boolean }>(
      `select rate, applies_to_shipping from tax_rates
       where is_active and store_id = $3 and country = upper($1) and (region is null or lower(region) = lower($2))
       order by region is null limit 1`,
      [country, region ?? '', storeId],
    );
    return row ? { rate: row.rate, appliesToShipping: row.applies_to_shipping } : null;
  }

  private shippingMethods(storeId: string, country: string | null | undefined, tx: Tx) {
    return tx.many(
      `select id, name, description, rate, free_over, min_days, max_days from shipping_methods
       where is_active and store_id = $2 and (cardinality(countries) = 0 or upper($1) = any(countries))
       order by sort_order, rate`,
      [country ?? '', storeId],
    );
  }
}
