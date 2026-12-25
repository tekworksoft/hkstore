import { ArrangeButton } from './Arrange';
import { StatusBadge } from '@/components/ui/Feedback';
import { countries } from '@/lib/countries';
import { date, money } from '@/lib/format';
import { ResourceConfig } from './ResourcePage';
import { useOptions } from './shared';
import { BulkCategories } from './BulkCategories';

const active = (row: { is_active?: boolean }) => <StatusBadge status={row.is_active ? 'active' : 'draft'} />;
const countryOptions = () => countries().map((c) => ({ value: c.code, label: c.name }));

const describeCategory = (r: Record<string, any>) => ({ label: String(r.name), sub: `${r.product_count ?? 0} product${r.product_count === 1 ? '' : 's'}${r.is_active === false ? ' · hidden' : ''}` });

export function useCategoryConfig(): ResourceConfig {
  const parents = useOptions('/admin/categories');
  return {
    title: 'Categories',
    singular: 'Category',
    endpoint: 'categories',
    actions: <><ArrangeButton endpoint="/admin/categories" title="Arrange categories" tree describe={describeCategory} hint="Drag to change the order. Use the right arrow to put a category inside the one above it, and the left arrow to take it out." /><BulkCategories /></>,
    description: 'Organise products into a browsable hierarchy. Subcategories inherit their parent in storefront filters.',
    defaults: { isActive: true, sortOrder: 0 },
    columns: [
      { key: 'name', header: 'Name', primary: true, sortKey: 'name', render: (r) => <strong>{r.name}</strong> },
      { key: 'slug', header: 'Slug', render: (r) => <span className="mono small">{r.slug}</span> },
      { key: 'parent', header: 'Parent', render: (r) => parents.find((p) => p.value === r.parent_id)?.label ?? '—' },
      { key: 'product_count', header: 'Products', align: 'right' },
      { key: 'sort_order', header: 'Order', align: 'right', sortKey: 'sort' },
      { key: 'is_active', header: 'Status', render: active },
    ],
    fields: [
      { name: 'name', label: 'Name', required: true },
      { name: 'slug', label: 'Slug', hint: 'Leave blank to generate from the name.' },
      { name: 'parentId', label: 'Parent category', type: 'select', options: parents, nullable: true, placeholder: 'None (top level)' },
      { name: 'sortOrder', label: 'Sort order', type: 'number', min: -1000 },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'imageUrl', label: 'Image URL', type: 'url', span: true },
      { name: 'seoTitle', label: 'SEO title', span: true },
      { name: 'seoDescription', label: 'SEO description', type: 'textarea' },
      { name: 'isActive', label: 'Visible in store', type: 'checkbox' },
    ],
  };
}

export const collectionConfig: ResourceConfig = {
  title: 'Collections',
  singular: 'Collection',
  endpoint: 'collections',
  description: 'Curated groups of products such as seasonal edits or gift guides. Assign products from the product editor or with bulk actions.',
  defaults: { isActive: true, isFeatured: false, sortOrder: 0 },
  columns: [
    { key: 'title', header: 'Title', primary: true, sortKey: 'title', render: (r) => <strong>{r.title}</strong> },
    { key: 'slug', header: 'Slug', render: (r) => <span className="mono small">{r.slug}</span> },
    { key: 'product_count', header: 'Products', align: 'right' },
    { key: 'is_featured', header: 'Featured', render: (r) => (r.is_featured ? <span className="badge badge-accent">Featured</span> : '—') },
    { key: 'is_active', header: 'Status', render: active },
  ],
  fields: [
    { name: 'title', label: 'Title', required: true },
    { name: 'slug', label: 'Slug', hint: 'Leave blank to generate from the title.' },
    { name: 'sortOrder', label: 'Sort order', type: 'number', min: -1000 },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'imageUrl', label: 'Cover image URL', type: 'url', span: true, hint: 'Defaults to the first product image when empty.' },
    { name: 'seoTitle', label: 'SEO title', span: true },
    { name: 'seoDescription', label: 'SEO description', type: 'textarea' },
    { name: 'isFeatured', label: 'Feature on homepage', type: 'checkbox' },
    { name: 'isActive', label: 'Visible in store', type: 'checkbox' },
  ],
};

function UsageBar({ used, limit }: { used: number; limit: number | null }) {
  if (!limit) return <span className="small tabular">{used} used</span>;
  const pct = Math.min(100, Math.round((used / limit) * 100));
  return (
    <span className="usage-cell">
      <span className="small tabular">{used} / {limit}</span>
      <span className="usage-track" data-full={pct >= 100 || undefined}><span style={{ width: `${pct}%` }} /></span>
    </span>
  );
}

function DiscountSummary({ values: v }: { values: Record<string, any> }) {
  const code = String(v.code || 'YOURCODE').toUpperCase();
  const value = Number(v.value) || 0;
  const what = v.type === 'free_shipping' ? 'free delivery' : v.type === 'fixed' ? `${money(value)} off` : `${value}% off`;
  const parts = [`Customers who enter ${code} get ${what}`];
  if (Number(v.minSubtotal) > 0) parts.push(`on orders of ${money(Number(v.minSubtotal))} or more`);
  const when: string[] = [];
  if (v.startsAt) when.push(`from ${date(v.startsAt)}`);
  if (v.endsAt) when.push(`until ${date(v.endsAt)}`);
  const limits: string[] = [];
  if (v.usageLimit) limits.push(`It can be used ${v.usageLimit} time${Number(v.usageLimit) === 1 ? '' : 's'} in total`);
  if (v.perCustomerLimit) limits.push(`${limits.length ? 'and' : 'Each customer can use it'} ${v.perCustomerLimit === 1 || v.perCustomerLimit === '1' ? 'once' : `${v.perCustomerLimit} times`}${limits.length ? ' per customer' : ''}`);
  return (
    <>
      <span className="eyebrow">In plain words</span>
      <p>
        {parts.join(' ')}{when.length ? `, ${when.join(' ')}` : ''}.{limits.length ? ` ${limits.join(' ')}.` : ''}
        {v.isActive === false && <> <strong>It is switched off right now.</strong></>}
      </p>
    </>
  );
}

export const discountConfig: ResourceConfig = {
  title: 'Discount codes',
  singular: 'Discount',
  endpoint: 'discounts',
  description: 'Codes are validated on the server at cart and checkout. Usage is counted when an order is placed and released if it is cancelled.',
  defaults: { type: 'percentage', value: 10, minSubtotal: 0, isActive: true },
  formSummary: (v) => <DiscountSummary values={v} />,
  columns: [
    { key: 'code', header: 'Code', primary: true, sortKey: 'code', render: (r) => <span className="mono" style={{ fontWeight: 700 }}>{String(r.code).toUpperCase()}</span> },
    { key: 'type', header: 'Type', render: (r) => (r.type === 'percentage' ? `${r.value}% off` : r.type === 'fixed' ? `${money(r.value)} off` : 'Free shipping') },
    { key: 'min_subtotal', header: 'Minimum', align: 'right', render: (r) => (r.min_subtotal ? money(r.min_subtotal) : '—') },
    { key: 'usage', header: 'Used', sortKey: 'usage', render: (r) => <UsageBar used={r.usage_count} limit={r.usage_limit} /> },
    { key: 'window', header: 'Valid', render: (r) => (r.ends_at ? `Until ${date(r.ends_at)}` : r.starts_at ? `From ${date(r.starts_at)}` : 'Always') },
    { key: 'is_active', header: 'Status', render: active },
  ],
  fields: [
    { name: 'code', label: 'Code', required: true, placeholder: 'SUMMER20', hint: 'Letters, numbers, dashes and underscores.' },
    { name: 'type', label: 'Type', type: 'select', required: true, options: [{ value: 'percentage', label: 'Percentage off' }, { value: 'fixed', label: 'Fixed amount off' }, { value: 'free_shipping', label: 'Free shipping' }] },
    { name: 'value', label: 'Value', type: 'money', required: true, hint: 'Percent or amount. Ignored for free shipping.' },
    { name: 'minSubtotal', label: 'Minimum subtotal', type: 'money' },
    { name: 'usageLimit', label: 'Total usage limit', type: 'number', min: 1, nullable: true },
    { name: 'perCustomerLimit', label: 'Uses per customer', type: 'number', min: 1, nullable: true },
    { name: 'startsAt', label: 'Starts', type: 'datetime' },
    { name: 'endsAt', label: 'Ends', type: 'datetime' },
    { name: 'description', label: 'Customer-facing description', span: true },
    { name: 'isActive', label: 'Active', type: 'checkbox' },
  ],
};

export const shippingConfig: ResourceConfig = {
  title: 'Shipping methods',
  singular: 'Shipping method',
  endpoint: 'shipping-methods',
  description: 'Rates offered at checkout. Leave countries empty to offer a method everywhere.',
  defaults: { rate: 0, minDays: 2, maxDays: 5, isActive: true, countries: [] },
  columns: [
    { key: 'name', header: 'Name', primary: true, sortKey: 'name', render: (r) => <strong>{r.name}</strong> },
    { key: 'rate', header: 'Rate', align: 'right', sortKey: 'rate', render: (r) => money(r.rate) },
    { key: 'free_over', header: 'Free over', align: 'right', render: (r) => (r.free_over !== null ? money(r.free_over) : '—') },
    { key: 'days', header: 'Delivery', render: (r) => `${r.min_days}–${r.max_days} days` },
    { key: 'countries', header: 'Countries', render: (r) => (r.countries?.length ? r.countries.join(', ') : 'All') },
    { key: 'is_active', header: 'Status', render: active },
  ],
  fields: [
    { name: 'name', label: 'Name', required: true },
    { name: 'rate', label: 'Rate', type: 'money', required: true },
    { name: 'freeOver', label: 'Free when order exceeds', type: 'money', nullable: true, hint: 'Leave blank for no free threshold.' },
    { name: 'sortOrder', label: 'Sort order', type: 'number', min: -1000 },
    { name: 'minDays', label: 'Minimum days', type: 'number' },
    { name: 'maxDays', label: 'Maximum days', type: 'number' },
    { name: 'countries', label: 'Countries (ISO codes)', type: 'tags', span: true, placeholder: 'US, CA, GB' },
    { name: 'description', label: 'Description', span: true },
    { name: 'isActive', label: 'Active', type: 'checkbox' },
  ],
};

export const taxConfig: ResourceConfig = {
  title: 'Tax rates',
  singular: 'Tax rate',
  endpoint: 'tax-rates',
  description: 'Applied by destination. A region-specific rate takes priority over a country-wide rate. Confirm your obligations with a tax adviser.',
  defaults: { rate: 0, appliesToShipping: false, isActive: true, country: 'US' },
  columns: [
    { key: 'name', header: 'Name', primary: true, render: (r) => <strong>{r.name}</strong> },
    { key: 'country', header: 'Country', sortKey: 'country' },
    { key: 'region', header: 'Region', render: (r) => r.region || 'All' },
    { key: 'rate', header: 'Rate', align: 'right', sortKey: 'rate', render: (r) => `${(r.rate * 100).toFixed(2)}%` },
    { key: 'applies_to_shipping', header: 'On shipping', render: (r) => (r.applies_to_shipping ? 'Yes' : 'No') },
    { key: 'is_active', header: 'Status', render: active },
  ],
  fields: [
    { name: 'name', label: 'Name', required: true },
    { name: 'country', label: 'Country', type: 'select', options: countryOptions, required: true },
    { name: 'region', label: 'Region / state', nullable: true, hint: 'Leave blank for the whole country.' },
    { name: 'rate', label: 'Rate (decimal)', type: 'number', step: 0.0001, max: 0.9999, required: true, hint: '0.0825 = 8.25%' },
    { name: 'appliesToShipping', label: 'Apply to shipping', type: 'checkbox' },
    { name: 'isActive', label: 'Active', type: 'checkbox' },
  ],
};

export const bannerConfig: ResourceConfig = {
  title: 'Banners',
  singular: 'Banner',
  endpoint: 'banners',
  description: 'Announcement bar and homepage promotions. Schedule them with start and end dates.',
  defaults: { placement: 'announcement', theme: 'dark', isActive: true, sortOrder: 0 },
  columns: [
    { key: 'title', header: 'Title', primary: true, sortKey: 'title', render: (r) => <strong>{r.title}</strong> },
    { key: 'placement', header: 'Placement', render: (r) => <span className="badge">{String(r.placement).replace('_', ' ')}</span> },
    { key: 'link_url', header: 'Link', render: (r) => <span className="mono small">{r.link_url || '—'}</span> },
    { key: 'schedule', header: 'Schedule', render: (r) => (r.starts_at || r.ends_at ? `${date(r.starts_at)} → ${date(r.ends_at)}` : 'Always') },
    { key: 'is_active', header: 'Status', render: active },
  ],
  fields: [
    { name: 'title', label: 'Title', required: true, span: true },
    { name: 'subtitle', label: 'Subtitle', type: 'textarea' },
    { name: 'placement', label: 'Placement', type: 'select', options: [{ value: 'announcement', label: 'Announcement bar' }, { value: 'home_promo', label: 'Homepage promotion' }, { value: 'home_hero', label: 'Homepage hero' }] },
    { name: 'theme', label: 'Theme', type: 'select', options: [{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }] },
    { name: 'linkUrl', label: 'Link', placeholder: '/shop?onSale=true' },
    { name: 'ctaLabel', label: 'Button label' },
    { name: 'imageUrl', label: 'Image URL', type: 'url', span: true },
    { name: 'startsAt', label: 'Starts', type: 'datetime' },
    { name: 'endsAt', label: 'Ends', type: 'datetime' },
    { name: 'sortOrder', label: 'Sort order', type: 'number', min: -1000 },
    { name: 'isActive', label: 'Active', type: 'checkbox' },
  ],
};

export const groupConfig: ResourceConfig = {
  title: 'Customer groups',
  singular: 'Customer group',
  endpoint: 'customer-groups',
  description: 'Segment customers for wholesale or loyalty pricing. Group discounts apply automatically at checkout.',
  defaults: { discountPercent: 0 },
  columns: [
    { key: 'name', header: 'Name', primary: true, sortKey: 'name', render: (r) => <strong>{r.name}</strong> },
    { key: 'discount_percent', header: 'Discount', align: 'right', render: (r) => (r.discount_percent ? `${r.discount_percent}%` : '—') },
    { key: 'member_count', header: 'Members', align: 'right' },
    { key: 'description', header: 'Description', render: (r) => <span className="muted small">{r.description || '—'}</span> },
  ],
  fields: [
    { name: 'name', label: 'Name', required: true },
    { name: 'discountPercent', label: 'Discount %', type: 'percent', max: 100 },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
};
