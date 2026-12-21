import { acquiredVariantIds, causesLockBack, type Category, type PikminLike } from '@pikmin/shared'

export type RareCheckError = 'category_locked' | 'rare_pikmins_exist'

interface CheckPikmin extends PikminLike {
  id: string
  categoryId: string
}

/**
 * 寫入前以目前載入的資料檢查 rare 與解鎖的不變條件（後端的檢查是最後防線）：
 * - category 未解鎖時寫入 rare variant → category_locked
 * - 會造成鎖回，但寫入後該 category 仍有 rare pikmin → rare_pikmins_exist
 * after 為寫入後的狀態；刪除時傳 null。
 */
export const rareCheck = (
  category: Category,
  pikmins: readonly CheckPikmin[],
  id: string,
  after: PikminLike | null
): RareCheckError | null => {
  const rareIds = new Set(category.variants.filter(v => v.kind === 'rare').map(v => v.id))
  if (category.locked) {
    return after?.variantId && rareIds.has(after.variantId) ? 'category_locked' : null
  }

  const before = pikmins.filter(p => p.categoryId === category.id)
  const next = before.flatMap(p => (p.id !== id ? [p] : after ? [{ ...p, ...after }] : []))
  if (!causesLockBack(category, acquiredVariantIds(before), acquiredVariantIds(next))) return null
  return next.some(p => !p.deletedAt && p.variantId && rareIds.has(p.variantId)) ? 'rare_pikmins_exist' : null
}
