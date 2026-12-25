import { describe, expect, it } from 'vitest';
import { flattenTree, moveBlock, shiftDepth, toResult } from './Reorder';

const items = [
  { id: 'women', label: 'Women', sortOrder: 0 },
  { id: 'lawn', label: 'Lawn', parentId: 'women', sortOrder: 0 },
  { id: 'kurta', label: 'Kurta', parentId: 'women', sortOrder: 1 },
  { id: 'men', label: 'Men', sortOrder: 1 },
  { id: 'kids', label: 'Kids', sortOrder: 2 },
];

describe('reorder tree helpers', () => {
  it('flattens a tree with children under their parent', () => {
    expect(flattenTree(items, true).map((r) => `${r.depth}:${r.id}`)).toEqual(['0:women', '1:lawn', '1:kurta', '0:men', '0:kids']);
  });

  it('moves a parent together with its children', () => {
    const rows = moveBlock(flattenTree(items, true), 0, 5, 0);
    expect(rows.map((r) => r.id)).toEqual(['men', 'kids', 'women', 'lawn', 'kurta']);
    expect(toResult(rows, true).find((r) => r.id === 'lawn')).toEqual({ id: 'lawn', sortOrder: 0, parentId: 'women' });
  });

  it('nests a row under the one above and moves it back out', () => {
    let rows = flattenTree(items, true);
    rows = shiftDepth(rows, 4, 1);
    expect(toResult(rows, true).find((r) => r.id === 'kids')).toEqual({ id: 'kids', sortOrder: 0, parentId: 'men' });
    rows = shiftDepth(rows, 4, -1);
    expect(toResult(rows, true).find((r) => r.id === 'kids')).toEqual({ id: 'kids', sortOrder: 2, parentId: null });
  });

  it('never nests the first row or skips a level', () => {
    const rows = flattenTree(items, true);
    expect(shiftDepth(rows, 0, 1)).toBe(rows);
    expect(shiftDepth(rows, 1, 1)).toBe(rows);
  });

  it('gives flat lists a plain running order', () => {
    const rows = moveBlock(flattenTree(items.slice(3), false), 1, 0);
    expect(toResult(rows, false)).toEqual([{ id: 'kids', sortOrder: 0 }, { id: 'men', sortOrder: 1 }]);
  });
});
