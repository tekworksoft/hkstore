import { describe, expect, it } from 'vitest';
import { areaForPath, canOpen } from './areas';

describe('staff areas', () => {
  it('maps dashboard pages to their area', () => {
    expect(areaForPath('/admin/orders/123')).toBe('orders');
    expect(areaForPath('/admin/customer-groups')).toBe('customers');
    expect(areaForPath('/admin/customers')).toBe('customers');
    expect(areaForPath('/admin/settings')).toBeNull();
  });
  it('lets staff with no limits open everything', () => {
    expect(canOpen(null, 'reports')).toBe(true);
    expect(canOpen(['orders'], 'reports')).toBe(false);
    expect(canOpen(['orders'], 'orders')).toBe(true);
    expect(canOpen(['orders'], null)).toBe(true);
  });
});
