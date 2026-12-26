import { describe, expect, it } from 'vitest';
import { brandScope, brandVars } from './brand';

describe('brand colour cache', () => {
  it('keeps each store and each site separate', () => {
    expect(brandScope({ host: 'storekholo.pages.dev', pathname: '/s/al-kabir-garments/shop' })).toBe('hk.brand:s:al-kabir-garments');
    expect(brandScope({ host: 'storekholo.pages.dev', pathname: '/pricing' })).toBe('hk.brand:h:storekholo.pages.dev');
    expect(brandScope({ host: 'shop.alkabir.pk', pathname: '/' })).toBe('hk.brand:h:shop.alkabir.pk');
  });

  it('builds the colour variables only from valid colours', () => {
    const vars = brandVars('#0f766e', '#db2777');
    expect(vars['--ember']).toBe('#0f766e');
    expect(vars['--pink']).toBe('#db2777');
    expect(vars['--brand-gradient']).toContain('#db2777');
    expect(brandVars('not-a-colour', null)).toEqual({});
  });
});
