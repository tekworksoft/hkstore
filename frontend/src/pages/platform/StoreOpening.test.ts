import { describe, expect, it } from 'vitest';
import { splitAddress } from './StoreOpening';

describe('splitAddress', () => {
  it('only allows the link to wrap after a slash or a dot', () => {
    expect(splitAddress('storekholo.pages.dev/s/al-kabir-garments')).toEqual(['storekholo.', 'pages.', 'dev/', 's/', 'al-kabir-garments']);
    expect(splitAddress('al-kabir-garments.storekholo.pk').join('')).toBe('al-kabir-garments.storekholo.pk');
  });
});
