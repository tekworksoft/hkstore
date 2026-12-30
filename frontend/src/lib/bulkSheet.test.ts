import { describe, expect, it } from 'vitest';
import { buildImportRows, emptyRow, parsePasted, rowProblems } from './bulkSheet';

describe('bulk add sheet', () => {
  it('reads rows copied from Excel or Google Sheets', () => {
    expect(parsePasted('Kurta\tSize: S\t2,500\r\nKurta\tSize: M\t2500\r\n')).toEqual([['Kurta', 'Size: S', '2,500'], ['Kurta', 'Size: M', '2500']]);
  });

  it('turns repeated names into one product with sizes, and makes SKUs', () => {
    const rows = buildImportRows([
      { ...emptyRow(), name: 'Cotton Kurta', option: 'Size: S', price: 'Rs 2,500', stock: '4' },
      { ...emptyRow(), name: 'Cotton Kurta', option: 'Size: M', price: '2500', barcode: '8964000123468' },
      { ...emptyRow(), name: 'Silk dupatta', price: '1800', sku: 'DUP-1' },
    ], true);
    expect(rows[0]).toMatchObject({ handle: 'cotton-kurta', price: '2500', variant_options: 'Size=S', variant_sku: 'COTTONKURT-SIZES', variant_stock: '4', status: 'active' });
    expect(rows[1]).toMatchObject({ handle: 'cotton-kurta', variant_options: 'Size=M', variant_barcode: '8964000123468' });
    expect(rows[2]).toMatchObject({ handle: 'silk-dupatta', variant_sku: 'DUP-1', variant_title: 'Default' });
    expect(rows[2]!.variant_options).toBeUndefined();
  });

  it('understands colour and size together, and plain values', () => {
    expect(buildImportRows([{ ...emptyRow(), name: 'Shoe', option: 'Size: 8, Colour: Black', price: '1' }], false)[0]).toMatchObject({ variant_options: 'Size=8;Colour=Black', variant_title: '8 / Black', status: 'draft' });
    expect(buildImportRows([{ ...emptyRow(), name: 'Shoe', option: 'Red', price: '1' }], true)[0]!.variant_options).toBe('Option=Red');
  });

  it('points out what is wrong before saving', () => {
    expect(rowProblems(emptyRow())).toEqual([]);
    expect(rowProblems({ ...emptyRow(), name: 'X', price: 'free', stock: '1.5', image: 'my photo.jpg' })).toEqual(['Price must be a number', 'Stock must be a whole number', 'Image link must start with https://']);
    expect(rowProblems({ ...emptyRow(), price: '10' })).toEqual(['Name is missing']);
  });
});
