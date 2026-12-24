import { describe, expect, it } from 'vitest';
import { buildQuery } from './api';
import { readableInk } from './brand';
import { hashHue, humanize, money, percentOff, period, toCamel } from './format';
import { srcSet } from '@/components/ui/Display';
import { parseField } from '@/components/ui/FormFields';

describe('format helpers', () => {
  it('formats currency', () => {
    expect(money(1234.5, 'USD')).toBe('$1,234.50');
  });

  it('computes sale percentage only for real discounts', () => {
    expect(percentOff(80, 100)).toBe(20);
    expect(percentOff(100, 80)).toBe(0);
    expect(percentOff(100, null)).toBe(0);
  });

  it('converts snake case rows to camel case', () => {
    expect(toCamel({ compare_at_price: 1, is_active: true })).toEqual({ compareAtPrice: 1, isActive: true });
  });

  it('humanizes enum values and hashes deterministically', () => {
    expect(humanize('partially_refunded')).toBe('Partially refunded');
    expect(hashHue('wallet')).toBe(hashHue('wallet'));
    expect(hashHue('wallet')).toBeLessThan(360);
  });
});

describe('buildQuery', () => {
  it('drops empty and false values and joins arrays', () => {
    expect(buildQuery({ q: 'coat', page: 2, inStock: false, empty: '', tags: ['a', 'b'], none: undefined })).toBe('?q=coat&page=2&tags=a%2Cb');
    expect(buildQuery({})).toBe('');
  });
});

describe('srcSet', () => {
  it('builds responsive sources for optimised storage images only', () => {
    expect(srcSet('https://x.supabase.co/storage/v1/object/public/product-media/p/1.webp')).toBe(
      'https://x.supabase.co/storage/v1/object/public/product-media/p/1-640.webp 640w, https://x.supabase.co/storage/v1/object/public/product-media/p/1.webp 1600w',
    );
    expect(srcSet('https://cdn.example.com/a.jpg')).toBeUndefined();
  });
});

describe('parseField', () => {
  it('coerces values by field type', () => {
    expect(parseField({ name: 'n', label: 'n', type: 'money' }, '12.5')).toBe(12.5);
    expect(parseField({ name: 'n', label: 'n', type: 'money', nullable: true }, '')).toBeNull();
    expect(parseField({ name: 'n', label: 'n', type: 'tags' }, ' a, b ,,c')).toEqual(['a', 'b', 'c']);
    expect(parseField({ name: 'n', label: 'n', type: 'checkbox' }, true)).toBe(true);
    expect(parseField({ name: 'n', label: 'n', type: 'datetime' }, '')).toBeNull();
  });
});


describe('readableInk', () => {
  it('uses white text on strong brand colours and dark text on light ones', () => {
    expect(readableInk([109, 59, 255])).toBe('#ffffff');
    expect(readableInk([15, 157, 88])).toBe('#ffffff');
    expect(readableInk([255, 224, 138])).toBe('#0b0c1a');
  });
});


describe('period', () => {
  it('names plan lengths in plain words', () => {
    expect(period(30)).toBe('month');
    expect(period(365)).toBe('year');
    expect(period(14)).toBe('2 weeks');
    expect(period(10)).toBe('10 days');
  });
});
