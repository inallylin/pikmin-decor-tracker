import type { ColorCode } from './colors';

/** 完成判定所需的最小主資料形狀，CatalogSubcategory / CatalogCategory 皆相容 */
export interface SubcategoryShape {
  id: number;
  role: 'normal' | 'special';
  colors: readonly ColorCode[];
}

export interface CategoryShape<S extends SubcategoryShape = SubcategoryShape> {
  subcategories: readonly S[];
}

/** 取得某（小類別, 顏色）的裝飾數量；沒有資料列視為 0 */
export type DecorLookup = (subcategoryId: number, color: ColorCode) => number;

/** 小類別完成 = 每個可用顏色的 decor_count >= 1 */
export function isSubcategoryComplete(sub: SubcategoryShape, decorOf: DecorLookup): boolean {
  return sub.colors.length > 0 && sub.colors.every((c) => decorOf(sub.id, c) >= 1);
}

export function normalSubcategories<S extends SubcategoryShape>(cat: CategoryShape<S>): S[] {
  return cat.subcategories.filter((s) => s.role === 'normal');
}

export function specialSubcategories<S extends SubcategoryShape>(cat: CategoryShape<S>): S[] {
  return cat.subcategories.filter((s) => s.role === 'special');
}

/** 大類別完成 = 所有 normal 小類別都完成 */
export function isCategoryComplete(cat: CategoryShape, decorOf: DecorLookup): boolean {
  const normals = normalSubcategories(cat);
  return normals.length > 0 && normals.every((s) => isSubcategoryComplete(s, decorOf));
}

/** 大類別下只有一個 normal 小類別時，前端直接展開且不顯示小類別名稱 */
export function hasSingleNormalSubcategory(cat: CategoryShape): boolean {
  return normalSubcategories(cat).length === 1;
}

/** 以進度列建立 DecorLookup */
export function decorLookupFrom(
  rows: Iterable<{ subcategoryId: number; color: ColorCode; decor: number }>,
): DecorLookup {
  const map = new Map<string, number>();
  for (const r of rows) map.set(`${r.subcategoryId}:${r.color}`, r.decor);
  return (subId, color) => map.get(`${subId}:${color}`) ?? 0;
}
