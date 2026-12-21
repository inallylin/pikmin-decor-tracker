import type { Pikmin } from '@pikmin/shared'

/** 卡片上的 Unknown 掛在哪裡：category 標題旁或某個 type 名稱旁 */
export type UnknownSlot = { kind: 'category' } | { kind: 'type', type: string }

/** 未野放的在前、已野放的在後；同一組內依 foundAt、id */
const compare = (a: Pikmin, b: Pikmin) =>
  Number(!!a.releasedAt) - Number(!!b.releasedAt) || a.foundAt.localeCompare(b.foundAt) || a.id.localeCompare(b.id)

/** variant 格子的 pikmin 列表：variantId 為該 variant（不含已刪除） */
export const pikminsOfVariant = (pikmins: Iterable<Pikmin>, variantId: string): Pikmin[] =>
  [...pikmins].filter(p => !p.deletedAt && p.variantId === variantId).sort(compare)

/**
 * variant 未知的 pikmin（不含已刪除），依 Unknown 顯示的位置篩選：
 * - type 名稱旁：type 為該 type
 * - category 標題旁：type 為空
 */
export const unknownPikmins = (pikmins: Iterable<Pikmin>, categoryId: string, slot: UnknownSlot): Pikmin[] =>
  [...pikmins].filter((p) => {
    if (p.deletedAt || p.categoryId !== categoryId || p.variantId !== null) return false
    return slot.kind === 'type' ? p.type === slot.type : p.type === null
  }).sort(compare)

/** 擁有該 type 的 pikmin（未刪除，任何階段、含已野放）；決定 event type 是否顯示 */
export const ownsType = (pikmins: Iterable<Pikmin>, categoryId: string, type: string): boolean => {
  for (const p of pikmins) {
    if (!p.deletedAt && p.categoryId === categoryId && p.type === type) return true
  }
  return false
}
