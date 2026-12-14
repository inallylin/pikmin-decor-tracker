import { describe, expect, it } from 'vitest';
import {
  decorLookupFrom,
  hasSingleNormalSubcategory,
  isCategoryComplete,
  isSubcategoryComplete,
} from './completion';
import type { SubcategoryShape } from './completion';

const acorn: SubcategoryShape = { id: 1, role: 'normal', colors: ['red', 'blue'] };
const beetle: SubcategoryShape = { id: 2, role: 'normal', colors: ['red'] };
const rareAcorn: SubcategoryShape = { id: 3, role: 'special', colors: ['red'] };
const forest = { subcategories: [acorn, beetle, rareAcorn] };

describe('completion', () => {
  it('小類別需要每個可用顏色至少一個裝飾', () => {
    const partial = decorLookupFrom([{ subcategoryId: 1, color: 'red', decor: 2 }]);
    expect(isSubcategoryComplete(acorn, partial)).toBe(false);

    const full = decorLookupFrom([
      { subcategoryId: 1, color: 'red', decor: 1 },
      { subcategoryId: 1, color: 'blue', decor: 1 },
    ]);
    expect(isSubcategoryComplete(acorn, full)).toBe(true);
  });

  it('大類別只看 normal 小類別，special 不影響', () => {
    const lookup = decorLookupFrom([
      { subcategoryId: 1, color: 'red', decor: 1 },
      { subcategoryId: 1, color: 'blue', decor: 1 },
      { subcategoryId: 2, color: 'red', decor: 1 },
    ]);
    expect(isCategoryComplete(forest, lookup)).toBe(true);
  });

  it('special 不列入單一 normal 判斷', () => {
    expect(hasSingleNormalSubcategory(forest)).toBe(false);
    expect(hasSingleNormalSubcategory({ subcategories: [acorn, rareAcorn] })).toBe(true);
  });
});
