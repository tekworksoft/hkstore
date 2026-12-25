import { Body, Controller, Delete, Get, Injectable, Module, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Request } from 'express';
import { AuditService } from '../../common/audit/audit.service';
import { AdminOnly, AuthUser, CurrentUser, StaffOnly } from '../../common/auth/auth.decorators';
import { DatabaseService, Tx } from '../../common/database/database.service';
import { clientIp } from '../../common/http/request-context';
import { CurrentStore, StoreContext } from '../../common/store/store-context';
import { slugify } from '../../common/utils/text';
import { SettingsService } from '../content/settings.service';
import { ProductsModule } from '../products/products.module';
import { ProductsService } from '../products/products.service';
import { CATEGORY_LIBRARY } from './category-library';
import { kitById, STARTER_KITS } from './starter-kits';

export const SAMPLE_TAG = 'sample';

class ApplyKitDto {
  @ApiProperty({ enum: STARTER_KITS.map((k) => k.id) }) @IsIn(STARTER_KITS.map((k) => k.id)) kit: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() categories?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() products?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() shipping?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() homepage?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() publish?: boolean;
}

class BulkCategoriesDto {
  @ApiProperty({ description: 'One category per line. Use "Parent > Child" for sub-categories.' }) @IsString() @MaxLength(30000) text: string;
}

@Injectable()
export class SetupService {
  constructor(
    private readonly db: DatabaseService,
    private readonly settings: SettingsService,
    private readonly products: ProductsService,
    private readonly audit: AuditService,
  ) {}

  kits() {
    return STARTER_KITS.map((k) => ({
      id: k.id,
      label: k.label,
      description: k.description,
      categories: k.categories.flatMap((c) => [c.name, ...(c.children ?? [])]),
      tree: k.categories.map((c) => ({ name: c.name, children: c.children ?? [] })),
      products: k.products.map((p) => p.title),
      shipping: k.shipping.map((s) => s.name),
    }));
  }

  private async ensureCategory(tx: Tx, storeId: string, name: string, parentId: string | null, sort: number) {
    const slug = slugify(name);
    const existing = await tx.maybeOne<{ id: string }>(`select id from categories where store_id = $1 and slug = $2`, [storeId, slug]);
    if (existing) return { id: existing.id, created: false };
    const row = await tx.one<{ id: string }>(
      `insert into categories (store_id, name, slug, parent_id, sort_order, is_active) values ($1, $2, $3, $4, $5, true) returning id`,
      [storeId, name.trim(), slug, parentId, sort],
    );
    return { id: row.id, created: true };
  }

  async bulkCategories(store: StoreContext, text: string, actor: AuthUser, ip: string | null) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 500);
    let created = 0;
    const names: string[] = [];
    await this.db.transaction(async (tx) => {
      let sort = (await tx.one<{ n: number }>(`select coalesce(max(sort_order), 0)::int as n from categories where store_id = $1`, [store.id])).n;
      for (const line of lines) {
        const parts = line.split(/\s*[>/]\s*/).map((p) => p.trim()).filter(Boolean).slice(0, 3);
        let parent: string | null = null;
        for (const part of parts) {
          if (part.length < 2 || part.length > 80) continue;
          const result = await this.ensureCategory(tx, store.id, part, parent, ++sort);
          if (result.created) {
            created++;
            names.push(part);
          }
          parent = result.id;
        }
      }
    });
    await this.audit.log({ storeId: store.id, actorId: actor.id, action: 'bulk_create', entity: 'Category', data: { created }, ip });
    return { created, names, skipped: lines.length - names.length > 0 ? lines.length - names.length : 0 };
  }

  async applyKit(store: StoreContext, dto: ApplyKitDto, actor: AuthUser, ip: string | null) {
    const kit = kitById(dto.kit)!;
    const want = { categories: dto.categories ?? true, products: dto.products ?? true, shipping: dto.shipping ?? true, homepage: dto.homepage ?? true };
    const result = { categories: 0, products: 0, shipping: 0, homepage: false, skipped: [] as string[] };
    const categoryIds = new Map<string, string>();

    if (want.categories || want.products) {
      await this.db.transaction(async (tx) => {
        let sort = 0;
        for (const cat of kit.categories) {
          const parent = await this.ensureCategory(tx, store.id, cat.name, null, ++sort);
          categoryIds.set(cat.name, parent.id);
          if (parent.created) result.categories++;
          for (const child of cat.children ?? []) {
            const c = await this.ensureCategory(tx, store.id, child, parent.id, ++sort);
            categoryIds.set(child, c.id);
            if (c.created) result.categories++;
          }
        }
      });
    }

    if (want.products) {
      for (const p of kit.products) {
        const slug = slugify(p.title);
        const exists = await this.db.maybeOne(`select 1 from products where store_id = $1 and slug = $2`, [store.id, slug]);
        if (exists) continue;
        try {
          await this.products.create(
            {
              title: p.title,
              slug,
              description: p.description,
              status: dto.publish === false ? 'draft' : 'active',
              categoryId: categoryIds.get(p.category) ?? null,
              brand: p.brand,
              price: p.price,
              compareAtPrice: p.compareAtPrice ?? null,
              isFeatured: p.featured ?? false,
              isBestseller: p.bestseller ?? false,
              tags: [...p.tags, SAMPLE_TAG],
              optionNames: p.optionNames ?? [],
              variants: p.variants.map((v) => ({ sku: v.sku, title: v.title ?? 'Default', options: v.options ?? {}, price: v.price ?? null, stock: v.stock, lowStockThreshold: 5 })),
            },
            { id: actor.id, ip, storeId: store.id },
          );
          result.products++;
        } catch (error) {
          result.skipped.push(`${p.title}: ${(error as Error).message}`);
          if (/plan allows/i.test((error as Error).message)) break;
        }
      }
    }

    if (want.shipping) {
      await this.db.transaction(async (tx) => {
        const methods = await tx.many<{ id: string; name: string; rate: number; untouched: boolean }>(
          `select id, name, rate, updated_at <= created_at + interval '1 second' as untouched from shipping_methods where store_id = $1`,
          [store.id],
        );
        let sort = 0;
        for (const m of kit.shipping) {
          sort++;
          const same = methods.find((x) => x.name.toLowerCase() === m.name.toLowerCase());
          if (same && !(same.name === 'Standard delivery' && same.untouched && Number(same.rate) === 0)) continue;
          if (same) {
            await tx.exec(
              `update shipping_methods set description = $2, rate = $3, free_over = $4, min_days = $5, max_days = $6, countries = '{PK}', sort_order = $7, updated_at = now() where id = $1`,
              [same.id, m.description, m.rate, m.freeOver, m.minDays, m.maxDays, sort],
            );
          } else {
            await tx.exec(
              `insert into shipping_methods (store_id, name, description, rate, free_over, min_days, max_days, countries, sort_order, is_active) values ($1, $2, $3, $4, $5, $6, $7, '{PK}', $8, true)`,
              [store.id, m.name, m.description, m.rate, m.freeOver, m.minDays, m.maxDays, sort],
            );
          }
          result.shipping++;
        }
      });
    }

    if (want.homepage) {
      const homepage = await this.settings.get<Record<string, unknown>>(store.id, 'homepage', {});
      await this.settings.set(store.id, 'homepage', { ...homepage, heroEyebrow: kit.hero.eyebrow, heroTitle: kit.hero.title, heroSubtitle: kit.hero.subtitle, heroCtaLabel: kit.hero.cta, heroCtaLink: '/shop', values: kit.values }, true);
      const info = (await this.settings.store(store.id)) as unknown as Record<string, unknown>;
      if (!info.tagline || info.tagline === 'Quality products, delivered to your door.') await this.settings.set(store.id, 'store', { ...info, tagline: kit.tagline }, true);
      const navigation = await this.settings.get<{ main?: { label: string; href: string }[]; footer?: unknown }>(store.id, 'navigation', {});
      const isDefault = !navigation.main?.length || navigation.main.map((l) => l.label).join('|') === 'Shop all|New arrivals|Sale';
      if (isDefault) {
        const top = kit.categories.slice(0, 4).map((c) => ({ label: c.name, href: `/category/${slugify(c.name)}` }));
        await this.settings.set(store.id, 'navigation', { ...navigation, main: [{ label: 'Shop all', href: '/shop' }, ...top] }, true);
      }
      result.homepage = true;
    }

    const setup = await this.settings.get<Record<string, unknown>>(store.id, 'setup', {});
    await this.settings.set(store.id, 'setup', { ...setup, kit: kit.id, appliedAt: new Date().toISOString() }, false);
    await this.audit.log({ storeId: store.id, actorId: actor.id, action: 'starter_kit', entity: 'Store', entityId: store.id, data: { kit: kit.id, ...result, skipped: result.skipped.length }, ip });
    return result;
  }

  async removeSamples(store: StoreContext, actor: AuthUser, ip: string | null) {
    const removed = await this.db.exec(`delete from products where store_id = $1 and $2 = any(tags)`, [store.id, SAMPLE_TAG]);
    await this.audit.log({ storeId: store.id, actorId: actor.id, action: 'remove_samples', entity: 'Product', data: { removed }, ip });
    return { removed };
  }

  async currentKit(store: StoreContext) {
    const setup = await this.settings.get<{ kit?: string }>(store.id, 'setup', {});
    return setup.kit ?? null;
  }

  async sampleCount(store: StoreContext) {
    return (await this.db.one<{ n: number }>(`select count(*)::int as n from products where store_id = $1 and $2 = any(tags)`, [store.id, SAMPLE_TAG])).n;
  }
}

@ApiTags('admin:setup')
@ApiBearerAuth()
@StaffOnly()
@Controller('admin/setup')
export class SetupController {
  constructor(private readonly setup: SetupService) {}

  @Get('kits')
  async kits(@CurrentStore() store: StoreContext) {
    const [samples, current] = await Promise.all([this.setup.sampleCount(store), this.setup.currentKit(store)]);
    return { kits: this.setup.kits(), samples, current };
  }

  @Get('library')
  library() {
    return { groups: CATEGORY_LIBRARY };
  }

  @Post('kits')
  @AdminOnly()
  apply(@CurrentStore() store: StoreContext, @Body() dto: ApplyKitDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.setup.applyKit(store, dto, user, clientIp(req));
  }

  @Post('categories')
  bulk(@CurrentStore() store: StoreContext, @Body() dto: BulkCategoriesDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.setup.bulkCategories(store, dto.text, user, clientIp(req));
  }

  @Delete('samples')
  @AdminOnly()
  removeSamples(@CurrentStore() store: StoreContext, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.setup.removeSamples(store, user, clientIp(req));
  }
}

@Module({ imports: [ProductsModule], controllers: [SetupController], providers: [SetupService] })
export class SetupModule {}
