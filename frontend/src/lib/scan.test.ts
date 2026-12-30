import { describe, expect, it } from 'vitest';
import { codeFromScan } from './scan';

describe('codeFromScan', () => {
  it('reads a product link from a QR label', () => {
    expect(codeFromScan('https://storekholo.pages.dev/s/tom-fashion/products/cotton-kurta?ref=label')).toEqual({ slug: 'cotton-kurta' });
  });
  it('keeps a plain barcode as it is', () => {
    expect(codeFromScan(' 8964000123451 ')).toEqual({ code: '8964000123451' });
  });
});
