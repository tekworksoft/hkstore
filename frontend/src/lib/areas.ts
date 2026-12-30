export const AREAS = [
  { value: 'orders', label: 'Orders and shipping' },
  { value: 'products', label: 'Products, stock and reviews' },
  { value: 'customers', label: 'Customers' },
  { value: 'marketing', label: 'Discounts and banners' },
  { value: 'reports', label: 'Reports and sales numbers' },
  { value: 'messages', label: 'Messages' },
] as const;

export type AreaKey = (typeof AREAS)[number]['value'];

export const PATH_AREAS: [string, AreaKey][] = [
  ['/admin/orders', 'orders'],
  ['/admin/shipping', 'orders'],
  ['/admin/products', 'products'],
  ['/admin/inventory', 'products'],
  ['/admin/scan', 'products'],
  ['/admin/categories', 'products'],
  ['/admin/collections', 'products'],
  ['/admin/reviews', 'products'],
  ['/admin/customers', 'customers'],
  ['/admin/customer-groups', 'customers'],
  ['/admin/discounts', 'marketing'],
  ['/admin/banners', 'marketing'],
  ['/admin/reports', 'reports'],
  ['/admin/support', 'messages'],
];

export function areaForPath(path: string): AreaKey | null {
  return PATH_AREAS.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`))?.[1] ?? null;
}

export function canOpen(permissions: string[] | null | undefined, area: AreaKey | null) {
  return !area || !permissions || permissions.includes(area);
}
