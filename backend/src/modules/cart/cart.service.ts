import { BadRequestException, Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { AuthUser } from '../../common/auth/auth.decorators';
import { StoreContext } from '../../common/store/store-context';
import { DatabaseService } from '../../common/database/database.service';
import { PricingService } from '../pricing/pricing.service';

export interface CartIdentity {
  store: StoreContext;
  user?: AuthUser;
  token?: string | null;
}

export interface QuoteOptions {
  country?: string;
  region?: string;
  shippingMethodId?: string;
}

const TOKEN_PATTERN = /^[a-f0-9]{48}$/;

@Injectable()
export class CartService {
  constructor(
    private readonly db: DatabaseService,
    private readonly pricing: PricingService,
  ) {}

  private normalizeToken(token?: string | null) {
    return token && TOKEN_PATTERN.test(token) ? token : null;
  }

  async find(identity: CartIdentity) {
    if (identity.user) return this.db.maybeOne(`select * from carts where user_id = $1 and store_id = $2`, [identity.user.id, identity.store.id]);
    const token = this.normalizeToken(identity.token);
    return token ? this.db.maybeOne(`select * from carts where token = $1 and user_id is null and store_id = $2`, [token, identity.store.id]) : null;
  }

  async findOrCreate(identity: CartIdentity) {
    const existing = await this.find(identity);
    if (existing) return existing;
    if (identity.user) {
      return this.db.one(
        `insert into carts (store_id, user_id) values ($1, $2) on conflict (store_id, user_id) do update set updated_at = now() returning *`,
        [identity.store.id, identity.user.id],
      );
    }
    return this.db.one(`insert into carts (store_id, token) values ($1, $2) returning *`, [identity.store.id, randomBytes(24).toString('hex')]);
  }

  async view(identity: CartIdentity, options: QuoteOptions = {}) {
    const cart = await this.find(identity);
    return this.present(cart, identity, options);
  }

  async present(cart: Record<string, any> | null, identity: CartIdentity, options: QuoteOptions = {}) {
    const items = cart
      ? await this.db.many<{ variant_id: string; quantity: number }>(`select variant_id, quantity from cart_items where cart_id = $1 order by created_at`, [cart.id])
      : [];
    const quote = await this.pricing.quote(
      {
        storeId: identity.store.id,
        lines: items.map((i) => ({ variantId: i.variant_id, quantity: i.quantity })),
        discountCode: cart?.discount_code,
        userId: identity.user?.id,
        email: identity.user?.email,
        country: options.country,
        region: options.region,
        shippingMethodId: options.shippingMethodId,
      },
      identity.store.currency,
    );
    return { id: cart?.id ?? null, token: cart?.token ?? null, ...quote };
  }

  async addItem(identity: CartIdentity, variantId: string, quantity: number) {
    const cart = await this.findOrCreate(identity);
    const variant = await this.db.one(
      `select v.stock from product_variants v join products p on p.id = v.product_id where v.id = $1 and v.is_active and p.status = 'active' and p.store_id = $2`,
      [variantId, identity.store.id],
      'Product variant',
    );
    const current = await this.db.maybeOne<{ quantity: number }>(`select quantity from cart_items where cart_id = $1 and variant_id = $2`, [cart.id, variantId]);
    const next = Math.min((current?.quantity ?? 0) + quantity, 99);
    if (next > variant.stock) throw new BadRequestException(variant.stock > 0 ? `Only ${variant.stock} available.` : 'This item is out of stock.');
    await this.db.exec(
      `insert into cart_items (cart_id, variant_id, quantity) values ($1, $2, $3)
       on conflict (cart_id, variant_id) do update set quantity = excluded.quantity`,
      [cart.id, variantId, next],
    );
    await this.touch(cart.id);
    return this.present(cart, identity);
  }

  async setQuantity(identity: CartIdentity, variantId: string, quantity: number) {
    const cart = await this.find(identity);
    if (!cart) return this.present(null, identity);
    if (quantity <= 0) {
      await this.db.exec(`delete from cart_items where cart_id = $1 and variant_id = $2`, [cart.id, variantId]);
    } else {
      const { stock } = await this.db.one(`select stock from product_variants where id = $1 and store_id = $2`, [variantId, identity.store.id], 'Product variant');
      if (quantity > stock) throw new BadRequestException(stock > 0 ? `Only ${stock} available.` : 'This item is out of stock.');
      await this.db.exec(`update cart_items set quantity = $3 where cart_id = $1 and variant_id = $2`, [cart.id, variantId, quantity]);
    }
    await this.touch(cart.id);
    return this.present(cart, identity);
  }

  async applyDiscount(identity: CartIdentity, code: string | null) {
    const cart = await this.findOrCreate(identity);
    if (code) {
      const view = await this.present(cart, identity);
      const state = await this.pricing.validateDiscount(identity.store.id, code, view.subtotal, identity.user?.id, identity.user?.email);
      if (!state.valid) throw new BadRequestException(state.message);
    }
    const updated = await this.db.one(`update carts set discount_code = $2 where id = $1 returning *`, [cart.id, code]);
    return this.present(updated, identity);
  }

  async merge(store: StoreContext, user: AuthUser, guestToken: string | null) {
    const token = this.normalizeToken(guestToken);
    const userCart = await this.findOrCreate({ store, user });
    if (token) {
      await this.db.transaction(async (tx) => {
        const guest = await tx.maybeOne(`select * from carts where token = $1 and user_id is null and store_id = $2 for update`, [token, store.id]);
        if (!guest) return;
        await tx.exec(
          `insert into cart_items (cart_id, variant_id, quantity)
           select $1, variant_id, quantity from cart_items where cart_id = $2
           on conflict (cart_id, variant_id) do update set quantity = least(cart_items.quantity + excluded.quantity, 99)`,
          [userCart.id, guest.id],
        );
        if (guest.discount_code) await tx.exec(`update carts set discount_code = coalesce(discount_code, $2) where id = $1`, [userCart.id, guest.discount_code]);
        await tx.exec(`delete from carts where id = $1`, [guest.id]);
      });
    }
    return this.view({ store, user });
  }

  async clear(cartId: string) {
    await this.db.exec(`delete from cart_items where cart_id = $1`, [cartId]);
    await this.db.exec(`update carts set discount_code = null where id = $1`, [cartId]);
  }

  private touch(cartId: string) {
    return this.db.exec(`update carts set updated_at = now(), reminder_sent_at = null where id = $1`, [cartId]);
  }
}
