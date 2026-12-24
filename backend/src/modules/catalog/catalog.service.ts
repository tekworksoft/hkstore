import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../common/database/database.service';
import { QueryBuilder } from '../../common/database/sql';
import { pageWindow, PageQueryDto, toPage } from '../../common/http/pagination';
import { ProductQueryDto } from './catalog.dto';

export const PRODUCT_CARD_SELECT = `
  p.id, p.slug, p.title, p.brand, p.price, p.compare_at_price, p.rating_avg, p.rating_count, p.tags,
  p.is_featured, p.is_bestseller, p.published_at > now() - interval '30 days' as is_new,
  img.images, inv.in_stock, inv.variant_count, inv.min_price, inv.max_price,
  case when inv.variant_count = 1 then inv.first_variant_id end as default_variant_id`;

export const PRODUCT_CARD_JOINS = `
  left join lateral (
    select coalesce(jsonb_agg(jsonb_build_object('url', i.url, 'alt', coalesce(i.alt, p.title), 'width', i.width, 'height', i.height) order by i.sort_order), '[]') as images
    from (select * from product_images where product_id = p.id order by sort_order limit 2) i
  ) img on true
  left join lateral (
    select bool_or(v.stock > 0) as in_stock, count(*)::int as variant_count,
      min(coalesce(v.price, p.price)) as min_price, max(coalesce(v.price, p.price)) as max_price,
      (array_agg(v.id order by v.position))[1] as first_variant_id
    from product_variants v where v.product_id = p.id and v.is_active
  ) inv on true`;

const SORTS: Record<string, string> = {
  newest: 'p.published_at desc nulls last, p.created_at desc',
  price_asc: 'p.price asc',
  price_desc: 'p.price desc',
  bestselling: 'p.sales_count desc',
  rating: 'p.rating_avg desc, p.rating_count desc',
  featured: 'p.is_featured desc, p.sales_count desc',
};

@Injectable()
export class CatalogService {
  constructor(private readonly db: DatabaseService) {}

  async listProducts(storeId: string, query: ProductQueryDto) {
    const qb = new QueryBuilder().where(`p.store_id = ?`, storeId).where(`p.status = 'active'`);
    const term = query.q?.trim();
    let rank = '';
    if (term) {
      const tsq = qb.param(term);
      qb.where(`(p.search @@ websearch_to_tsquery('simple', ${tsq}) or p.title % ${tsq} or p.title ilike '%' || ${tsq} || '%')`);
      rank = `ts_rank(p.search, websearch_to_tsquery('simple', ${tsq})) + similarity(p.title, ${tsq}) desc, `;
    }
    if (query.category) {
      qb.where(`p.category_id in (
        with recursive tree as (
          select id from categories where slug = ? and store_id = ? and is_active
          union all select c.id from categories c join tree t on c.parent_id = t.id where c.is_active
        ) select id from tree)`, query.category, storeId);
    }
    qb.whereIf(query.collection, `exists (select 1 from product_collections pc join collections c on c.id = pc.collection_id where pc.product_id = p.id and c.slug = ? and c.is_active)`);
    qb.whereIf(query.minPrice, `p.price >= ?`);
    qb.whereIf(query.maxPrice, `p.price <= ?`);
    if (query.tags) qb.where(`p.tags && ?::text[]`, query.tags.split(',').map((t) => t.trim()).filter(Boolean));
    if (query.ids) qb.where(`p.id = any(?::uuid[])`, query.ids.split(',').filter((id) => /^[0-9a-f-]{36}$/i.test(id)));
    if (query.inStock) qb.where(`inv.in_stock`);
    if (query.onSale) qb.where(`p.compare_at_price > p.price`);
    if (query.featured) qb.where(`p.is_featured`);
    if (query.bestseller) qb.where(`p.is_bestseller`);

    const sort = (query.sort && SORTS[query.sort]) || (term ? '' : SORTS.featured);
    const { limit, offset } = pageWindow(query);
    const rows = await this.db.many(
      `select ${PRODUCT_CARD_SELECT}, count(*) over() as total_count
       from products p ${PRODUCT_CARD_JOINS}
       ${qb.whereSql}
       order by ${rank}${sort || 'p.sales_count desc'}, p.id
       limit ${qb.param(limit)} offset ${qb.param(offset)}`,
      qb.params,
    );
    return toPage(rows, query);
  }

  async priceRange(storeId: string) {
    return this.db.one(`select coalesce(floor(min(price)), 0)::int as min, coalesce(ceil(max(price)), 0)::int as max from products where status = 'active' and store_id = $1`, [storeId]);
  }

  async productBySlug(storeId: string, slug: string, includeInactive = false) {
    const product = await this.db.one(
      `select p.*, to_jsonb(c) - 'created_at' - 'updated_at' as category,
         (select to_jsonb(pc) - 'created_at' - 'updated_at' from categories pc where pc.id = c.parent_id) as parent_category
       from products p left join categories c on c.id = p.category_id
       where p.slug = $1 and ($2 or p.status = 'active') and p.store_id = $3`,
      [slug, includeInactive, storeId],
      'Product',
    );
    delete product.search;
    const [images, variants, collections, related] = await Promise.all([
      this.db.many(`select id, url, alt, width, height, sort_order from product_images where product_id = $1 order by sort_order`, [product.id]),
      this.db.many(
        `select id, sku, title, options, coalesce(price, $2) as price, coalesce(compare_at_price, $3) as compare_at_price,
           stock > 0 as available, least(stock, 99) as max_quantity, position
         from product_variants where product_id = $1 and is_active order by position`,
        [product.id, product.price, product.compare_at_price],
      ),
      this.db.many(
        `select c.id, c.title, c.slug from collections c join product_collections pc on pc.collection_id = c.id where pc.product_id = $1 and c.is_active`,
        [product.id],
      ),
      this.related(storeId, product.id, product.category_id, product.tags),
    ]);
    return { ...product, images, variants, collections, related };
  }

  private related(storeId: string, productId: string, categoryId: string | null, tags: string[]) {
    return this.db.many(
      `select ${PRODUCT_CARD_SELECT} from products p ${PRODUCT_CARD_JOINS}
       where p.status = 'active' and p.store_id = $4 and p.id <> $1 and (p.category_id = $2 or p.tags && $3::text[])
       order by (p.category_id = $2) desc, cardinality(array(select unnest(p.tags) intersect select unnest($3::text[]))) desc, p.sales_count desc
       limit 8`,
      [productId, categoryId, tags, storeId],
    );
  }

  async suggest(storeId: string, q: string) {
    if (!q?.trim()) return [];
    return this.db.many(
      `select p.id, p.slug, p.title, p.price, (select url from product_images where product_id = p.id order by sort_order limit 1) as image
       from products p
       where p.status = 'active' and p.store_id = $2 and (p.title ilike '%' || $1 || '%' or p.title % $1 or p.search @@ websearch_to_tsquery('simple', $1))
       order by similarity(p.title, $1) desc, p.sales_count desc limit 6`,
      [q.trim().slice(0, 80), storeId],
    );
  }

  categories(storeId: string) {
    return this.db.many(
      `select c.id, c.parent_id, c.name, c.slug, c.description, c.image_url, c.sort_order,
         (select count(*)::int from products p where p.category_id = c.id and p.status = 'active') as product_count
       from categories c where c.is_active and c.store_id = $1 order by c.sort_order, c.name`,
      [storeId],
    );
  }

  async categoryBySlug(storeId: string, slug: string) {
    const category = await this.db.one(`select * from categories where slug = $1 and store_id = $2 and is_active`, [slug, storeId], 'Category');
    const [children, parent] = await Promise.all([
      this.db.many(`select id, name, slug from categories where parent_id = $1 and is_active order by sort_order, name`, [category.id]),
      category.parent_id ? this.db.maybeOne(`select id, name, slug from categories where id = $1`, [category.parent_id]) : null,
    ]);
    return { ...category, children, parent };
  }

  collections(storeId: string, featuredOnly = false) {
    return this.db.many(
      `select c.id, c.title, c.slug, c.description, c.image_url, c.is_featured,
         coalesce(c.image_url, (select i.url from product_collections pc join product_images i on i.product_id = pc.product_id
           where pc.collection_id = c.id order by pc.sort_order, i.sort_order limit 1)) as cover_url,
         (select count(*)::int from product_collections pc join products p on p.id = pc.product_id where pc.collection_id = c.id and p.status = 'active') as product_count
       from collections c where c.is_active and c.store_id = $2 and (not $1 or c.is_featured) order by c.sort_order, c.title`,
      [featuredOnly, storeId],
    );
  }

  collectionBySlug(storeId: string, slug: string) {
    return this.db.one(`select * from collections where slug = $1 and store_id = $2 and is_active`, [slug, storeId], 'Collection');
  }

  async reviews(storeId: string, productId: string, query: PageQueryDto) {
    await this.db.one(`select id from products where id = $1 and store_id = $2`, [productId, storeId], 'Product');
    const { limit, offset } = pageWindow(query);
    const rows = await this.db.many(
      `select r.id, r.rating, r.title, r.body, r.is_verified_purchase, r.created_at,
         coalesce(split_part(pr.full_name, ' ', 1), 'Customer') as author, count(*) over() as total_count
       from reviews r join profiles pr on pr.id = r.user_id
       where r.product_id = $1 and r.status = 'approved'
       order by r.created_at desc limit $2 offset $3`,
      [productId, limit, offset],
    );
    const distribution = await this.db.many(
      `select rating, count(*)::int as count from reviews where product_id = $1 and status = 'approved' group by rating order by rating desc`,
      [productId],
    );
    return { ...toPage(rows, query), distribution };
  }
}
