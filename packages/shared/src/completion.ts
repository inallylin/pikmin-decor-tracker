/** 完成判定所需的最小主資料形狀，CatalogDecorType / CatalogCategory 皆相容 */
export interface DecorTypeShape {
  role: 'normal' | 'special'
  variants: readonly { id: string }[]
}

export interface CategoryShape<T extends DecorTypeShape = DecorTypeShape> {
  decorTypes: readonly T[]
}

/** 取得某 variant 的裝飾數量；沒有資料列視為 0 */
export type DecorLookup = (variantId: string) => number

/** decorType 完成 = 每個 variant 的 decor >= 1 */
export function isDecorTypeComplete(decorType: DecorTypeShape, decorOf: DecorLookup): boolean {
  return decorType.variants.length > 0 && decorType.variants.every(v => decorOf(v.id) >= 1)
}

export function normalDecorTypes<T extends DecorTypeShape>(cat: CategoryShape<T>): T[] {
  return cat.decorTypes.filter(t => t.role === 'normal')
}

export function specialDecorTypes<T extends DecorTypeShape>(cat: CategoryShape<T>): T[] {
  return cat.decorTypes.filter(t => t.role === 'special')
}

/** category 完成 = 所有 normal decorType 都完成 */
export function isCategoryComplete(cat: CategoryShape, decorOf: DecorLookup): boolean {
  const normals = normalDecorTypes(cat)
  return normals.length > 0 && normals.every(t => isDecorTypeComplete(t, decorOf))
}

/** category 下只有一個 normal decorType 時，前端直接展開且不顯示 decorType 名稱 */
export function hasSingleNormalDecorType(cat: CategoryShape): boolean {
  return normalDecorTypes(cat).length === 1
}

/** 以進度列建立 DecorLookup */
export function decorLookupFrom(rows: Iterable<{ variantId: string, decor: number }>): DecorLookup {
  const map = new Map<string, number>()
  for (const r of rows) map.set(r.variantId, r.decor)
  return variantId => map.get(variantId) ?? 0
}
