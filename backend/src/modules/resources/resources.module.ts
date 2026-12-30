import { Module } from '@nestjs/common';
import { createCrudController, CrudConfig, CrudService } from '../../common/crud/crud';
import * as dto from './resource.dtos';

const common = { sortable: { name: 'name', created: 'created_at', updated: 'updated_at' } };

export const RESOURCES: CrudConfig[] = [
  {
    area: 'products', path: 'categories', table: 'categories', entity: 'Category', slugFrom: 'name',
    columns: ['name', 'slug', 'parent_id', 'description', 'image_url', 'sort_order', 'is_active', 'seo_title', 'seo_description'],
    createDto: dto.CategoryDto, updateDto: dto.UpdateCategoryDto,
    searchColumns: ['name', 'slug'], filters: { parentId: 'parent_id', isActive: 'is_active' },
    select: `*, (select count(*)::int from products p where p.category_id = categories.id) as product_count`,
    sortable: { ...common.sortable, sort: 'sort_order' }, defaultOrder: 'sort_order asc, name asc', reorder: 'tree',
  },
  {
    area: 'products', path: 'collections', table: 'collections', entity: 'Collection', slugFrom: 'title',
    columns: ['title', 'slug', 'description', 'image_url', 'is_featured', 'is_active', 'sort_order', 'seo_title', 'seo_description'],
    createDto: dto.CollectionDto, updateDto: dto.UpdateCollectionDto,
    searchColumns: ['title', 'slug'], filters: { isFeatured: 'is_featured' },
    select: `*, (select count(*)::int from product_collections pc where pc.collection_id = collections.id) as product_count`,
    sortable: { title: 'title', sort: 'sort_order', created: 'created_at' }, defaultOrder: 'sort_order asc, title asc',
  },
  {
    area: 'marketing', path: 'discounts', table: 'discounts', entity: 'Discount',
    columns: ['code', 'description', 'type', 'value', 'min_subtotal', 'starts_at', 'ends_at', 'usage_limit', 'per_customer_limit', 'is_active'],
    createDto: dto.DiscountDto, updateDto: dto.UpdateDiscountDto,
    searchColumns: ['code', 'description'], filters: { type: 'type', isActive: 'is_active' },
    sortable: { code: 'code', usage: 'usage_count', created: 'created_at' }, defaultOrder: 'created_at desc',
  },
  {
    area: 'orders', path: 'shipping-methods', table: 'shipping_methods', entity: 'Shipping method',
    columns: ['name', 'description', 'rate', 'free_over', 'min_days', 'max_days', 'countries', 'is_active', 'sort_order'],
    createDto: dto.ShippingMethodDto, updateDto: dto.UpdateShippingMethodDto,
    searchColumns: ['name'], sortable: { ...common.sortable, rate: 'rate', sort: 'sort_order' }, defaultOrder: 'sort_order asc',
  },
  {
    path: 'tax-rates', table: 'tax_rates', entity: 'Tax rate', roles: ['admin'],
    columns: ['name', 'country', 'region', 'rate', 'applies_to_shipping', 'is_active'],
    createDto: dto.TaxRateDto, updateDto: dto.UpdateTaxRateDto,
    searchColumns: ['name', 'country', 'region'], filters: { country: 'country' },
    sortable: { ...common.sortable, country: 'country', rate: 'rate' }, defaultOrder: 'country asc, region asc nulls first',
  },
  {
    area: 'marketing', path: 'banners', table: 'banners', entity: 'Banner',
    columns: ['title', 'subtitle', 'image_url', 'link_url', 'cta_label', 'placement', 'theme', 'sort_order', 'is_active', 'starts_at', 'ends_at'],
    createDto: dto.BannerDto, updateDto: dto.UpdateBannerDto,
    searchColumns: ['title'], filters: { placement: 'placement' },
    sortable: { title: 'title', sort: 'sort_order', created: 'created_at' }, defaultOrder: 'placement asc, sort_order asc',
  },
  {
    area: 'customers', path: 'customer-groups', table: 'customer_groups', entity: 'Customer group',
    columns: ['name', 'description', 'discount_percent'],
    createDto: dto.CustomerGroupDto, updateDto: dto.UpdateCustomerGroupDto,
    searchColumns: ['name'],
    select: `*, (select count(*)::int from store_customers c where c.group_id = customer_groups.id) as member_count`,
    ...common, defaultOrder: 'name asc',
  },
  {
    path: 'plans', table: 'plans', entity: 'Plan', platform: true,
    columns: ['name', 'description', 'price', 'currency', 'duration_days', 'max_products', 'max_staff', 'custom_domain', 'is_trial', 'features', 'is_active', 'sort_order'],
    createDto: dto.PlanDto, updateDto: dto.UpdatePlanDto,
    searchColumns: ['name'],
    select: `*, (select count(*)::int from stores s where s.plan_id = plans.id) as store_count`,
    sortable: { name: 'name', price: 'price', sort: 'sort_order' }, defaultOrder: 'sort_order asc, price asc', reorder: 'flat',
  },
];

@Module({
  providers: [CrudService],
  controllers: RESOURCES.map(createCrudController),
})
export class ResourcesModule {}
