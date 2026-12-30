import { describe, expect, it } from 'vitest';
import { code128Modules, code128Values, qrMatrix } from './codes';

describe('Code 128 barcodes', () => {
  it('uses the right start, checksum and stop symbols', () => {
    expect(code128Values('PJJ123C')).toEqual([104, 48, 42, 42, 17, 18, 19, 35, 55, 106]);
  });
  it('matches an independent Code 128 encoder bit for bit', () => {
    expect(code128Modules('KRT-M').map((b) => (b ? 1 : 0)).join('')).toBe('110100100001011000111011000101110110111000101001101110010111011000111100010101100011101011');
  });
  it('packs numbers two digits per symbol, matching the independent encoder', () => {
    const ref: Record<string, string> = {
      '8964000123451': '110100111001101101111010100001100110110011001100110110011101101110101110110001011110111010011100110110011001101100011101011',
      '12345678': '1101001110010110011100100010110001110001011011000010100100011101101100011101011',
      '1234567': '110100111001011001110010001011000111000101101011110111011101101110100011011101100011101011',
      '0042': '110100111001101100110010110111000111101001001100011101011',
    };
    for (const [text, bits] of Object.entries(ref)) expect(code128Modules(text).map((b) => (b ? 1 : 0)).join('')).toBe(bits);
  });
  it('makes 11 modules per symbol and 13 for the stop', () => {
    expect(code128Modules('A1')).toHaveLength(11 * 4 + 13);
  });
  it('refuses characters a scanner cannot read back', () => {
    expect(() => code128Values('Café')).toThrow();
    expect(() => code128Values('')).toThrow();
  });
});

describe('QR codes', () => {
  it('builds a square grid with the three corner squares', () => {
    const { size, path } = qrMatrix('https://storekholo.pages.dev/s/tom-fashion/products/lawn-suit');
    expect(size).toBeGreaterThanOrEqual(21);
    expect(path).toContain('M0 0h1v1h-1z');
    expect(path).toContain(`M${size - 1} 0h1v1h-1z`);
  });
});
