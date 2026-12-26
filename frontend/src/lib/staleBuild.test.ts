import { describe, expect, it } from 'vitest';
import { isStaleChunkError } from './staleBuild';

describe('isStaleChunkError', () => {
  it('spots a page file that no longer exists after a new version went live', () => {
    expect(isStaleChunkError(new TypeError('Failed to fetch dynamically imported module: https://storekholo.pages.dev/assets/StoreAdmin-D7jo4tTx.js'))).toBe(true);
    expect(isStaleChunkError(new TypeError('Importing a module script failed.'))).toBe(true);
  });
  it('ignores ordinary errors', () => {
    expect(isStaleChunkError(new Error('Order not found'))).toBe(false);
  });
});
