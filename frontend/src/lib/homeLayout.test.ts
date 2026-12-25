import { describe, expect, it } from 'vitest';
import { moveItem, resolveLayout, visibleSections } from './homeLayout';

describe('resolveLayout', () => {
  it('keeps the old layout for stores that never used the design editor', () => {
    const layout = resolveLayout({ sections: ['new', 'featured'] });
    expect(visibleSections(layout)).toEqual(['categories', 'marquee', 'new', 'featured', 'promo']);
    expect(layout.filter((i) => i.hidden).map((i) => i.key).sort()).toEqual(['bestsellers', 'collections', 'values']);
  });

  it('uses the saved layout, drops unknown and repeated sections, and adds new ones as hidden', () => {
    const layout = resolveLayout({ layout: [{ key: 'promo' }, { key: 'bogus' }, { key: 'featured', hidden: true }, { key: 'promo' }] });
    expect(layout[0]).toEqual({ key: 'promo' });
    expect(layout[1]).toEqual({ key: 'featured', hidden: true });
    expect(visibleSections(layout)).toEqual(['promo']);
    expect(layout).toHaveLength(8);
  });

  it('falls back to the default order', () => {
    expect(visibleSections(resolveLayout(undefined))).toEqual(['categories', 'marquee', 'featured', 'collections', 'new', 'bestsellers', 'values', 'promo']);
  });
});

describe('moveItem', () => {
  it('moves an item to a drop position', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 3)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c'], 0, 9)).toEqual(['a', 'b', 'c']);
  });
});

describe('resolveLanding', () => {
  it('respects the old show switches when no order was saved', async () => {
    const { resolveLanding, landingFlags } = await import('./homeLayout');
    const layout = resolveLanding({ showSteps: false });
    expect(layout.map((i) => i.key)).toEqual(['features', 'kits', 'compare', 'steps', 'pricing', 'services', 'trust', 'cta']);
    expect(layout.find((i) => i.key === 'steps')?.hidden).toBe(true);
    expect(landingFlags(layout)).toEqual({ showFeatures: true, showSteps: false, showPricing: true, showCta: true });
  });

  it('uses a saved order and adds missing sections as hidden', async () => {
    const { resolveLanding } = await import('./homeLayout');
    const layout = resolveLanding({ landingLayout: [{ key: 'pricing' }, { key: 'features', hidden: true }] });
    expect(layout.slice(0, 2)).toEqual([{ key: 'pricing', hidden: false }, { key: 'features', hidden: true }]);
    expect(layout.filter((i) => i.hidden)).toHaveLength(7);
  });
});
