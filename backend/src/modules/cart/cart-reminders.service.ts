import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../../common/database/database.service';
import { formatMoney } from '../../common/utils/money';
import { AppConfig } from '../../config/app-config';
import { itemsTable } from '../email/email-layout';
import { EmailService } from '../email/email.service';

export const REMINDER_AFTER_HOURS = 3;
export const REMINDER_WINDOW_DAYS = 3;

@Injectable()
export class CartRemindersService {
  private readonly logger = new Logger(CartRemindersService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly email: EmailService,
    private readonly config: AppConfig,
  ) {}

  async sweep(limit = 40) {
    const carts = await this.db.many<{ id: string; store_id: string; email: string; full_name: string | null; slug: string; custom_domain: string | null; domain_status: string | null; currency: string; locale: string | null }>(
      `update carts c set reminder_sent_at = now()
       from profiles p, stores s
       where c.id in (
         select c2.id from carts c2
         join profiles p2 on p2.id = c2.user_id
         join stores s2 on s2.id = c2.store_id
         join store_settings st on st.store_id = c2.store_id and st.key = 'checkout' and coalesce((st.value->>'abandonedCartReminders')::boolean, false)
         where c2.reminder_sent_at is null and c2.user_id is not null
           and c2.updated_at < now() - make_interval(hours => $2::int) and c2.updated_at > now() - make_interval(days => $3::int)
           and s2.status = 'active' and p2.status = 'active' and p2.marketing_opt_in
           and exists (select 1 from cart_items i join product_variants v on v.id = i.variant_id join products pr on pr.id = v.product_id where i.cart_id = c2.id and v.is_active and pr.status = 'active' and v.stock > 0)
           and not exists (select 1 from orders o where o.store_id = c2.store_id and o.user_id = c2.user_id and o.placed_at > c2.updated_at - interval '1 hour')
         order by c2.updated_at limit $1
         for update of c2 skip locked
       ) and p.id = c.user_id and s.id = c.store_id
       returning c.id, c.store_id, p.email::text as email, p.full_name, s.slug::text as slug, s.custom_domain::text as custom_domain, s.domain_status, s.currency,
         (select value->>'locale' from store_settings where store_id = s.id and key = 'store') as locale`,
      [limit, REMINDER_AFTER_HOURS, REMINDER_WINDOW_DAYS],
    );
    for (const cart of carts) {
      try {
        const items = await this.db.many<{ title: string; variant_title: string; quantity: number; price: number }>(
          `select pr.title, v.title as variant_title, i.quantity, coalesce(v.price, pr.price) as price
           from cart_items i join product_variants v on v.id = i.variant_id join products pr on pr.id = v.product_id
           where i.cart_id = $1 and v.is_active and pr.status = 'active' order by i.created_at limit 10`,
          [cart.id],
        );
        const locale = cart.locale || 'en-PK';
        const siteUrl = this.config.storeUrl(cart);
        await this.email.enqueue('cart_reminder', { email: cart.email, name: cart.full_name ?? undefined }, {
          name: cart.full_name?.split(' ')[0] || 'Hi',
          cartUrl: `${siteUrl}/cart`,
          itemsTable: itemsTable(items.map((i) => ({ title: i.title, variantTitle: i.variant_title, quantity: i.quantity, total: formatMoney(Number(i.price) * i.quantity, cart.currency, locale) }))),
        }, this.db, cart.store_id);
      } catch (error) {
        this.logger.warn(`Cart reminder for ${cart.id} failed: ${(error as Error).message}`);
      }
    }
    return carts.length;
  }
}
