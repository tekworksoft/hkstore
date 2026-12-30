import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { AuditService } from '../../common/audit/audit.service';
import { DatabaseService, Tx } from '../../common/database/database.service';
import { insertSql, pickColumns, QueryBuilder, updateSql } from '../../common/database/sql';
import { orderBy, pageWindow, toPage } from '../../common/http/pagination';
import { parseCsv } from '../../common/utils/csv';
import { slugify } from '../../common/utils/text';
import { InventoryService } from '../inventory/inventory.service';
import { StorageService } from '../media/storage.service';
import { BulkProductDto, ProductAdminQuery, ProductDto, UpdateProductDto, VariantDto } from './product.dto';

const PRODUCT_COLUMNS = [
  'title', 'slug', 'description', 'status', 'category_id', 'brand', 'price', 'compare_at_price', 'is_featured', 'is_bestseller',
  'tags', 'option_names', 'seo_title', 'seo_description',
] as const;
const VARIANT_COLUMNS = ['sku', 'title', 'options', 'price', 'compare_at_price', 'cost_price', 'barcode', 'low_stock_threshold', 'weight_grams', 'is_active'] as const;

export const EXPORT_COLUMNS = [
  'handle', 'title', 'status', 'category', 'brand', 'price', 'compare_at_price', 'tags', 'featured', 'bestseller',
  'variant_sku', 'variant_title', 'variant_options', 'variant_price', 'variant_stock', 'variant_barcode', 'variant_cost', 'image_url', 'description',
];

interface Actor {
  id: string;
  ip: string | null;
  storeId: string;
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
    private readonly storage: StorageService,
  ) {}

  async list(storeId: string, query: ProductAdminQuery) {
    const qb = new QueryBuilder().where(`p.store_id = ?`, storeId);
    qb.whereIf(query.status, `p.status = ?::product_status`);
    qb.whereIf(query.categoryId, `p.category_id = ?`);
    qb.whereIf(query.collectionId, `exists (select 1 from product_collections pc where pc.product_id = p.id and pc.collection_id = ?)`);
    if (query.q) qb.where(`(p.title ilike ? or p.slug ilike ? or exists (select 1 from product_variants v where v.product_id = p.id and v.sku::text ilike ?))`, `%${query.q}%`, `%${query.q}%`, `%${query.q}%`);
    const { limit, offset } = pageWindow(query);
    const rows = await this.db.many(
      `select p.id, p.title, p.slug, p.status, p.price, p.compare_at_price, p.is_featured, p.is_bestseller, p.sales_count, p.updated_at,
         c.name as category_name,
         (select url from product_images where product_id = p.id order by sort_order limit 1) as image,
         (select coalesce(sum(stock), 0)::int from product_variants where product_id = p.id) as stock,
         (select count(*)::int from product_variants where product_id = p.id) as variant_count,
         count(*) over() as total_count
       from products p left join categories c on c.id = p.category_id
       ${qb.whereSql}
       order by ${orderBy(query.sort, query.direction, { title: 'p.title', price: 'p.price', updated: 'p.updated_at', sales: 'p.sales_count', status: 'p.status' }, 'p.updated_at desc')}
       limit ${qb.param(limit)} offset ${qb.param(offset)}`,
      qb.params,
    );
    return toPage(rows, query);
  }

  async get(storeId: string, id: string) {
    const product = await this.db.one(`select * from products where id = $1 and store_id = $2`, [id, storeId], 'Product');
    delete product.search;
    const [images, variants, collections] = await Promise.all([
      this.db.many(`select * from product_images where product_id = $1 order by sort_order`, [id]),
      this.db.many(`select * from product_variants where product_id = $1 order by position`, [id]),
      this.db.many(`select collection_id from product_collections where product_id = $1`, [id]),
    ]);
    return { ...product, images, variants, collection_ids: collections.map((c) => c.collection_id) };
  }

  async duplicate(id: string, actor: Actor) {
    const source: Record<string, any> = await this.get(actor.storeId, id);
    const base = `${source.slug}-copy`.slice(0, 74);
    let slug = base;
    for (let n = 2; await this.db.maybeOne(`select 1 from products where store_id = $1 and slug = $2`, [actor.storeId, slug]); n++) slug = `${base}-${n}`;
    const suffix = slug.slice(base.length) || '';
    const skuTag = `C${suffix.replace(/\D/g, '') || '1'}`;
    const used = new Set((await this.db.many<{ sku: string }>(`select lower(sku::text) as sku from product_variants where store_id = $1`, [actor.storeId])).map((r) => r.sku));
    const uniqueSku = (sku: string) => {
      let candidate = `${sku}-${skuTag}`.slice(0, 64);
      for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${sku}-${skuTag}${n}`.slice(0, 64);
      used.add(candidate.toLowerCase());
      return candidate;
    };
    return this.create(
      {
        title: `${source.title} (copy)`.slice(0, 160),
        slug,
        description: source.description ?? '',
        status: 'draft',
        categoryId: source.category_id,
        brand: source.brand ?? undefined,
        price: Number(source.price),
        compareAtPrice: source.compare_at_price === null ? null : Number(source.compare_at_price),
        isFeatured: false,
        isBestseller: false,
        tags: (source.tags ?? []).filter((t: string) => t !== 'sample'),
        optionNames: source.option_names ?? [],
        seoTitle: source.seo_title ?? undefined,
        seoDescription: source.seo_description ?? undefined,
        collectionIds: source.collection_ids ?? [],
        variants: (source.variants as Record<string, any>[]).map((v) => ({
          sku: uniqueSku(v.sku),
          title: v.title,
          options: v.options ?? {},
          price: v.price === null ? null : Number(v.price),
          compareAtPrice: v.compare_at_price === null || v.compare_at_price === undefined ? null : Number(v.compare_at_price),
          costPrice: v.cost_price === null || v.cost_price === undefined ? null : Number(v.cost_price),
          stock: 0,
          lowStockThreshold: v.low_stock_threshold ?? 5,
          weightGrams: v.weight_grams ?? undefined,
          isActive: v.is_active ?? true,
        })),
      },
      actor,
    );
  }

  private async findOrCreateCategory(tx: Tx, storeId: string, value: string) {
    const name = value.trim();
    const slug = slugify(name);
    if (!slug) return null;
    const found = await tx.maybeOne<{ id: string }>(`select id from categories where store_id = $1 and (slug = $2 or lower(name) = lower($3)) limit 1`, [storeId, slug, name]);
    if (found) return found;
    const label = /^[a-z0-9-]+$/.test(name) ? name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) : name;
    return tx.one<{ id: string }>(`insert into categories (store_id, name, slug, is_active) values ($1, $2, $3, true) returning id`, [storeId, label, slug]);
  }

  private async assertCapacity(tx: Tx, storeId: string, adding = 1) {
    const row = await tx.one<{ limit: number | null; count: number }>(
      `select pl.max_products as limit, (select count(*)::int from products where store_id = s.id and status <> 'archived') as count
       from stores s left join plans pl on pl.id = s.plan_id where s.id = $1`,
      [storeId],
    );
    if (row.limit !== null && row.count + adding > row.limit) {
      throw new ForbiddenException(`Your plan allows up to ${row.limit} products. Upgrade your plan to add more.`);
    }
  }

  private async assertRefs(tx: Tx, storeId: string, dto: { categoryId?: string | null; collectionIds?: string[] }) {
    if (dto.categoryId) await tx.one(`select id from categories where id = $1 and store_id = $2`, [dto.categoryId, storeId], 'Category');
    if (dto.collectionIds?.length) {
      const { count } = await tx.one<{ count: number }>(`select count(*)::int as count from collections where id = any($1::uuid[]) and store_id = $2`, [dto.collectionIds, storeId]);
      if (count !== new Set(dto.collectionIds).size) throw new BadRequestException('One or more collections do not belong to this store.');
    }
  }

  async create(dto: ProductDto, actor: Actor) {
    const id = await this.db.transaction(async (tx) => {
      await this.assertCapacity(tx, actor.storeId);
      await this.assertRefs(tx, actor.storeId, dto);
      const data: Record<string, unknown> = { ...pickColumns({ ...dto, slug: slugify(dto.slug ?? dto.title) }, PRODUCT_COLUMNS), store_id: actor.storeId };
      if (dto.status === 'active') data.published_at = new Date();
      const product = await tx.one(...insertSql('products', data, 'id, price'));
      const variants = dto.variants?.length ? dto.variants : [{ sku: `${slugify(dto.title).slice(0, 20).toUpperCase()}-${product.id.slice(0, 4).toUpperCase()}`, stock: 0 }];
      await this.syncVariants(tx, actor.storeId, product.id, variants, actor.id);
      if (dto.collectionIds) await this.syncCollections(tx, product.id, dto.collectionIds);
      for (const [i, url] of (dto.imageUrls ?? []).entries()) {
        await tx.exec(`insert into product_images (product_id, url, alt, sort_order) values ($1, $2, $3, $4)`, [product.id, url.trim(), dto.title, i]);
      }
      await this.audit.log({ storeId: actor.storeId, actorId: actor.id, action: 'create', entity: 'Product', entityId: product.id, data: { title: dto.title }, ip: actor.ip }, tx);
      return product.id as string;
    });
    return this.get(actor.storeId, id);
  }

  async update(id: string, dto: UpdateProductDto, actor: Actor) {
    await this.db.transaction(async (tx) => {
      const current = await tx.one(`select status, published_at from products where id = $1 and store_id = $2 for update`, [id, actor.storeId], 'Product');
      await this.assertRefs(tx, actor.storeId, dto);
      const data = pickColumns({ ...dto, slug: dto.slug ? slugify(dto.slug) : undefined }, PRODUCT_COLUMNS);
      if (dto.status === 'active' && !current.published_at) data.published_at = new Date();
      await tx.one(...updateSql('products', id, data, 'id', 'id'));
      if (dto.variants) await this.syncVariants(tx, actor.storeId, id, dto.variants, actor.id);
      if (dto.collectionIds) await this.syncCollections(tx, id, dto.collectionIds);
      await this.audit.log({ storeId: actor.storeId, actorId: actor.id, action: 'update', entity: 'Product', entityId: id, data: { fields: Object.keys(dto) }, ip: actor.ip }, tx);
    });
    return this.get(actor.storeId, id);
  }

  async remove(id: string, actor: Actor) {
    await this.db.one(`select id from products where id = $1 and store_id = $2`, [id, actor.storeId], 'Product');
    const images = await this.db.many(`select storage_path from product_images where product_id = $1 and storage_path is not null`, [id]);
    const referenced = await this.db.maybeOne(`select 1 from order_items where product_id = $1 limit 1`, [id]);
    if (referenced) {
      await this.db.exec(`update products set status = 'archived' where id = $1`, [id]);
      await this.audit.log({ storeId: actor.storeId, actorId: actor.id, action: 'archive', entity: 'Product', entityId: id, ip: actor.ip });
      return { archived: true };
    }
    await this.db.one(`delete from products where id = $1 returning id`, [id], 'Product');
    await Promise.all(images.map((i) => this.storage.removeImage('product-media', i.storage_path)));
    await this.audit.log({ storeId: actor.storeId, actorId: actor.id, action: 'delete', entity: 'Product', entityId: id, ip: actor.ip });
    return { deleted: true };
  }

  async bulk(dto: BulkProductDto, actor: Actor) {
    const owned = await this.db.many<{ id: string }>(`select id from products where id = any($1::uuid[]) and store_id = $2`, [dto.ids, actor.storeId]);
    const ids = owned.map((r) => r.id);
    if (dto.targetId && ['add_collection', 'remove_collection'].includes(dto.action)) await this.db.one(`select id from collections where id = $1 and store_id = $2`, [dto.targetId, actor.storeId], 'Collection');
    if (dto.targetId && dto.action === 'set_category') await this.db.one(`select id from categories where id = $1 and store_id = $2`, [dto.targetId, actor.storeId], 'Category');
    const statements: Record<string, [string, unknown[]]> = {
      activate: [`update products set status = 'active', published_at = coalesce(published_at, now()) where id = any($1)`, [ids]],
      draft: [`update products set status = 'draft' where id = any($1)`, [ids]],
      archive: [`update products set status = 'archived' where id = any($1)`, [ids]],
      feature: [`update products set is_featured = true where id = any($1)`, [ids]],
      unfeature: [`update products set is_featured = false where id = any($1)`, [ids]],
      bestseller: [`update products set is_bestseller = true where id = any($1)`, [ids]],
      unbestseller: [`update products set is_bestseller = false where id = any($1)`, [ids]],
      add_collection: [`insert into product_collections (product_id, collection_id) select unnest($1::uuid[]), $2 on conflict do nothing`, [ids, dto.targetId]],
      remove_collection: [`delete from product_collections where product_id = any($1) and collection_id = $2`, [ids, dto.targetId]],
      set_category: [`update products set category_id = $2 where id = any($1)`, [ids, dto.targetId ?? null]],
    };
    let affected = 0;
    if (dto.action === 'delete') {
      for (const id of ids) {
        await this.remove(id, actor);
        affected++;
      }
    } else {
      if (['add_collection', 'remove_collection'].includes(dto.action) && !dto.targetId) throw new BadRequestException('Choose a collection.');
      const [sql, params] = statements[dto.action];
      affected = await this.db.exec(sql, params);
    }
    await this.audit.log({ storeId: actor.storeId, actorId: actor.id, action: `bulk_${dto.action}`, entity: 'Product', data: { ids, targetId: dto.targetId }, ip: actor.ip });
    return { affected };
  }

  async addImage(productId: string, file: Express.Multer.File, alt: string | undefined, actor: Actor) {
    const product = await this.db.one(`select id, title from products where id = $1 and store_id = $2`, [productId, actor.storeId], 'Product');
    const stored = await this.storage.storeImage('product-media', `stores/${actor.storeId}/products/${productId}`, file);
    const image = await this.db.one(
      `insert into product_images (product_id, url, storage_path, alt, width, height, sort_order)
       values ($1, $2, $3, $4, $5, $6, (select coalesce(max(sort_order) + 1, 0) from product_images where product_id = $1)) returning *`,
      [productId, stored.url, stored.storagePath, alt?.trim() || product.title, stored.width, stored.height],
    );
    await this.audit.log({ storeId: actor.storeId, actorId: actor.id, action: 'add_image', entity: 'Product', entityId: productId, ip: actor.ip });
    return image;
  }

  async quickEdit(id: string, dto: { price?: number; stock?: number; status?: string }, actor: Actor) {
    await this.db.transaction(async (tx) => {
      const product = await tx.one(`select id, status, published_at from products where id = $1 and store_id = $2 for update`, [id, actor.storeId], 'Product');
      if (dto.price !== undefined || dto.status !== undefined) {
        await tx.exec(
          `update products set price = coalesce($2, price), status = coalesce($3::product_status, status),
             published_at = case when $3 = 'active' and published_at is null then now() else published_at end where id = $1`,
          [id, dto.price ?? null, dto.status ?? null],
        );
      }
      if (dto.stock !== undefined) {
        const variants = await tx.many<{ id: string; stock: number }>(`select id, stock from product_variants where product_id = $1`, [product.id]);
        if (variants.length !== 1) throw new BadRequestException('This product has several sizes or colours. Change stock for each one in the product editor or on Inventory.');
        if (dto.stock !== variants[0].stock) await this.inventory.adjust({ variantId: variants[0].id, delta: dto.stock - variants[0].stock, reason: 'quick_edit', actorId: actor.id }, tx);
      }
      await this.audit.log({ storeId: actor.storeId, actorId: actor.id, action: 'quick_edit', entity: 'Product', entityId: id, data: dto, ip: actor.ip }, tx);
    });
    return this.db.one(
      `select p.id, p.price, p.status, (select coalesce(sum(stock), 0)::int from product_variants where product_id = p.id) as stock from products p where p.id = $1`,
      [id],
    );
  }

  async addImageUrl(productId: string, url: string, alt: string | undefined, actor: Actor) {
    const product = await this.db.one(`select id, title from products where id = $1 and store_id = $2`, [productId, actor.storeId], 'Product');
    const { count } = await this.db.one<{ count: number }>(`select count(*)::int as count from product_images where product_id = $1`, [productId]);
    if (count >= 20) throw new BadRequestException('A product can have up to 20 images.');
    const image = await this.db.one(
      `insert into product_images (product_id, url, alt, sort_order) values ($1, $2, $3, (select coalesce(max(sort_order) + 1, 0) from product_images where product_id = $1)) returning *`,
      [productId, url.trim(), alt?.trim() || product.title],
    );
    await this.audit.log({ storeId: actor.storeId, actorId: actor.id, action: 'add_image', entity: 'Product', entityId: productId, data: { url }, ip: actor.ip });
    return image;
  }

  async updateImage(storeId: string, productId: string, imageId: string, data: { alt?: string; sortOrder?: number }) {
    await this.db.one(`select id from products where id = $1 and store_id = $2`, [productId, storeId], 'Product');
    return this.db.one(
      `update product_images set alt = coalesce($3, alt), sort_order = coalesce($4, sort_order) where id = $1 and product_id = $2 returning *`,
      [imageId, productId, data.alt ?? null, data.sortOrder ?? null],
      'Image',
    );
  }

  async reorderImages(storeId: string, productId: string, ids: string[]) {
    await this.db.one(`select id from products where id = $1 and store_id = $2`, [productId, storeId], 'Product');
    await this.db.exec(
      `update product_images i set sort_order = o.ord - 1
       from unnest($2::uuid[]) with ordinality as o(id, ord) where i.id = o.id and i.product_id = $1`,
      [productId, ids],
    );
    return this.db.many(`select * from product_images where product_id = $1 order by sort_order`, [productId]);
  }

  async removeImage(productId: string, imageId: string, actor: Actor) {
    await this.db.one(`select id from products where id = $1 and store_id = $2`, [productId, actor.storeId], 'Product');
    const image = await this.db.one(`delete from product_images where id = $1 and product_id = $2 returning *`, [imageId, productId], 'Image');
    if (image.storage_path) await this.storage.removeImage('product-media', image.storage_path);
    await this.audit.log({ storeId: actor.storeId, actorId: actor.id, action: 'remove_image', entity: 'Product', entityId: productId, ip: actor.ip });
  }

  async lookup(storeId: string, code: string) {
    const clean = code.trim();
    if (!clean || clean.length > 64) return { match: null, matches: [] };
    const rows = await this.db.many(
      `select v.id as variant_id, v.sku, v.barcode, v.title as variant_title, v.stock, v.low_stock_threshold, coalesce(v.price, p.price) as price,
         p.id as product_id, p.title, p.slug, p.status,
         (select url from product_images i where i.product_id = p.id order by i.sort_order limit 1) as image
       from product_variants v join products p on p.id = v.product_id
       where v.store_id = $1 and (lower(v.barcode) = lower($2) or lower(v.sku::text) = lower($2) or p.slug = lower($2))
       order by (lower(v.barcode) = lower($2)) desc nulls last, (lower(v.sku::text) = lower($2)) desc, v.position limit 10`,
      [storeId, clean],
    );
    return { match: rows.length === 1 ? rows[0] : null, matches: rows };
  }

  async exportRows(storeId: string) {
    return this.db.many(
      `select p.slug as handle, p.title, p.status, c.slug as category, p.brand, p.price, p.compare_at_price,
         array_to_string(p.tags, '|') as tags, p.is_featured as featured, p.is_bestseller as bestseller,
         v.sku as variant_sku, v.title as variant_title,
         (select string_agg(key || '=' || value, ';') from jsonb_each_text(v.options)) as variant_options,
         v.price as variant_price, v.stock as variant_stock, v.barcode as variant_barcode, v.cost_price as variant_cost,
         case when v.position = 0 then (select string_agg(i.url, '|' order by i.sort_order) from product_images i where i.product_id = p.id and i.storage_path is null) end as image_url,
         p.description
       from products p left join categories c on c.id = p.category_id
       left join product_variants v on v.product_id = p.id
       where p.store_id = $1
       order by p.title, v.position`,
      [storeId],
    );
  }

  async importCsv(csv: string, actor: Actor) {
    return this.importRows(parseCsv(csv), actor);
  }

  async importRows(rows: Record<string, string>[], actor: Actor) {
    if (!rows.length) throw new BadRequestException('The file has no rows.');
    if (rows.length > 2000) throw new BadRequestException('Import up to 2,000 rows at a time.');
    if (!('handle' in rows[0]) || !('title' in rows[0]) || !('price' in rows[0])) throw new BadRequestException('Required columns: handle, title, price.');
    const groups = new Map<string, Record<string, string>[]>();
    for (const row of rows) {
      const handle = slugify(row.handle || row.title);
      if (!handle) continue;
      groups.set(handle, [...(groups.get(handle) ?? []), row]);
    }
    const errors: string[] = [];
    let created = 0;
    let updated = 0;
    for (const [handle, group] of groups) {
      try {
        const outcome = await this.db.transaction((tx) => this.importProduct(tx, actor.storeId, handle, group, actor.id));
        outcome === 'created' ? created++ : updated++;
      } catch (error) {
        errors.push(`${handle}: ${(error as Error).message}`);
      }
    }
    await this.audit.log({ storeId: actor.storeId, actorId: actor.id, action: 'import', entity: 'Product', data: { created, updated, errors: errors.length }, ip: actor.ip });
    return { created, updated, errors };
  }

  private async importProduct(tx: Tx, storeId: string, handle: string, rows: Record<string, string>[], actorId: string) {
    const head = rows[0];
    const price = Number(head.price);
    if (!Number.isFinite(price) || price < 0) throw new Error('invalid price');
    const category = head.category ? await this.findOrCreateCategory(tx, storeId, head.category) : null;
    const status = ['draft', 'active', 'archived'].includes(head.status) ? head.status : 'draft';
    const bool = (v?: string) => ['true', '1', 'yes'].includes((v ?? '').toLowerCase());
    const variants: VariantDto[] = rows
      .filter((r) => r.variant_sku)
      .map((r) => ({
        sku: r.variant_sku,
        title: r.variant_title || 'Default',
        options: Object.fromEntries((r.variant_options || '').split(';').filter(Boolean).map((pair) => pair.split('=').map((s) => s.trim()) as [string, string])),
        price: r.variant_price ? Number(r.variant_price) : null,
        stock: r.variant_stock ? Math.max(0, parseInt(r.variant_stock, 10) || 0) : undefined,
        barcode: r.variant_barcode?.trim() ? r.variant_barcode.trim() : undefined,
        costPrice: r.variant_cost?.trim() ? Number(r.variant_cost) : undefined,
      }));
    for (const v of variants) {
      if (v.barcode && !/^[A-Za-z0-9._/+-]{3,64}$/.test(v.barcode)) throw new Error(`barcode ${v.barcode} can only use letters, numbers and . _ / + -`);
      if (v.costPrice !== undefined && (!Number.isFinite(v.costPrice) || v.costPrice! < 0)) throw new Error('invalid cost');
      if (v.price !== null && v.price !== undefined && (!Number.isFinite(v.price) || v.price < 0)) throw new Error('invalid variant price');
    }
    const optionNames = [...new Set(variants.flatMap((v) => Object.keys(v.options ?? {})))].slice(0, 3);
    const data = {
      title: head.title, status, category_id: category?.id ?? null, brand: head.brand || null, price,
      compare_at_price: head.compare_at_price ? Number(head.compare_at_price) : null,
      tags: (head.tags || '').split('|').map((t) => t.trim()).filter(Boolean),
      is_featured: bool(head.featured), is_bestseller: bool(head.bestseller), description: head.description || '', option_names: optionNames,
    };
    const existing = await tx.maybeOne(`select id from products where slug = $1 and store_id = $2 for update`, [handle, storeId]);
    let productId: string;
    if (existing) {
      await tx.one(...updateSql('products', existing.id, data, 'id', 'id'));
      productId = existing.id;
    } else {
      await this.assertCapacity(tx, storeId);
      const created = await tx.one(...insertSql('products', { ...data, store_id: storeId, slug: handle, published_at: status === 'active' ? new Date() : null }, 'id'));
      productId = created.id;
    }
    const imageUrls = (head.image_url || head.image_urls || '').split('|').map((u) => u.trim()).filter((u) => /^https:\/\/\S+$/i.test(u) && u.length <= 2000).slice(0, 10);
    if (imageUrls.length) {
      const known = new Set((await tx.many<{ url: string }>(`select url from product_images where product_id = $1`, [productId])).map((r) => r.url));
      let order = known.size;
      for (const url of imageUrls) if (!known.has(url)) await tx.exec(`insert into product_images (product_id, url, alt, sort_order) values ($1, $2, $3, $4)`, [productId, url, head.title, order++]);
    }
    if (variants.length) {
      const known = await tx.many(`select id, sku::text as sku from product_variants where product_id = $1`, [productId]);
      const bySku = new Map(known.map((k) => [k.sku.toLowerCase(), k.id]));
      await this.syncVariants(tx, storeId, productId, variants.map((v) => ({ ...v, id: bySku.get(v.sku.toLowerCase()) })), actorId, false);
    } else if (!existing) {
      await this.syncVariants(tx, storeId, productId, [{ sku: `${handle.slice(0, 20).toUpperCase()}-${productId.slice(0, 4).toUpperCase()}`, stock: 0 }], actorId);
    }
    return existing ? 'updated' : 'created';
  }

  private async syncVariants(tx: Tx, storeId: string, productId: string, variants: VariantDto[], actorId: string, removeMissing = true) {
    const keepIds = variants.map((v) => v.id).filter(Boolean) as string[];
    if (removeMissing) await tx.exec(`delete from product_variants where product_id = $1 and not (id = any($2::uuid[]))`, [productId, keepIds]);
    for (const [position, variant] of variants.entries()) {
      const data: Record<string, unknown> = { ...pickColumns(variant, VARIANT_COLUMNS), position };
      if (!data.title) data.title = Object.values(variant.options ?? {}).join(' / ') || 'Default';
      let variantId = variant.id;
      if (variantId) {
        const updated = await tx.maybeOne(...updateSql('product_variants', variantId, data, 'id', 'id, product_id'));
        if (!updated || updated.product_id !== productId) throw new BadRequestException(`Variant ${variant.sku} does not belong to this product.`);
      } else {
        const created = await tx.one(...insertSql('product_variants', { ...data, product_id: productId, store_id: storeId, stock: 0 }, 'id'));
        variantId = created.id;
      }
      if (variant.stock !== undefined) {
        const { stock } = await tx.one<{ stock: number }>(`select stock from product_variants where id = $1 for update`, [variantId]);
        if (stock !== variant.stock) await this.inventory.adjust({ variantId: variantId!, delta: variant.stock - stock, reason: 'product_edit', actorId }, tx);
      }
    }
  }

  private async syncCollections(tx: Tx, productId: string, collectionIds: string[]) {
    await tx.exec(`delete from product_collections where product_id = $1 and not (collection_id = any($2::uuid[]))`, [productId, collectionIds]);
    if (collectionIds.length) {
      await tx.exec(`insert into product_collections (product_id, collection_id) select $1, unnest($2::uuid[]) on conflict do nothing`, [productId, collectionIds]);
    }
  }
}
