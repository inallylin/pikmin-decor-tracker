import type { VariantKind } from './kinds'
import type { PikminStatus } from './status'

/** 判定只需要的 pikmin 欄位 */
export interface PikminLike {
  variantId: string | null
  status: PikminStatus
  releasedAt?: string | null
  deletedAt?: string | null
}

export interface VariantLike {
  id: string
  kind: VariantKind
}

export interface CategoryLike {
  variants: VariantLike[]
}

export interface StatusCounts {
  pot: number
  sprout: number
  decor: number
}

const isLive = (p: PikminLike) => !p.deletedAt

/** 已取得的 variant：至少一隻未刪除、status = decor 的 pikmin（野放不影響） */
export const acquiredVariantIds = (pikmins: Iterable<PikminLike>): Set<string> => {
  const ids = new Set<string>()
  for (const p of pikmins) {
    if (isLive(p) && p.status === 'decor' && p.variantId) ids.add(p.variantId)
  }
  return ids
}

export const normalVariants = <V extends VariantLike>(cat: { variants: V[] }) => cat.variants.filter(v => v.kind === 'normal')
export const rareVariants = <V extends VariantLike>(cat: { variants: V[] }) => cat.variants.filter(v => v.kind === 'rare')
export const eventVariants = <V extends VariantLike>(cat: { variants: V[] }) => cat.variants.filter(v => v.kind === 'event')

/** category 完成 = 所有 normal variant 都已取得（rare、event 不計） */
export const isCategoryComplete = (cat: CategoryLike, acquired: ReadonlySet<string>): boolean => {
  return normalVariants(cat).every(v => acquired.has(v.id))
}

/**
 * 寫入前後比較：某個 normal variant 由已取得變成未取得 → 該 category 應鎖回。
 * 野放、遊戲更新新增 variant 都不會造成這種變化。
 */
export const causesLockBack = (
  cat: CategoryLike,
  acquiredBefore: ReadonlySet<string>,
  acquiredAfter: ReadonlySet<string>
): boolean => {
  return normalVariants(cat).some(v => acquiredBefore.has(v.id) && !acquiredAfter.has(v.id))
}

/** 庫存：未刪除、未野放（遊戲中野放後就不在庫存） */
export const isInInventory = (p: PikminLike): boolean => isLive(p) && !p.releasedAt

/** 各 variant 的盆、苗、裝飾數量（庫存；未指定 variant 的不計） */
export const countsByVariant = (pikmins: Iterable<PikminLike>): Map<string, StatusCounts> => {
  const map = new Map<string, StatusCounts>()
  for (const p of pikmins) {
    if (!isInInventory(p) || !p.variantId) continue
    const c = map.get(p.variantId) ?? { pot: 0, sprout: 0, decor: 0 }
    c[p.status]++
    map.set(p.variantId, c)
  }
  return map
}
