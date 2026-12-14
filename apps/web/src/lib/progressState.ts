import {
  applyOpToCounts,
  ZERO_COUNTS,
  type ColorCode,
  type Counts,
  type Op,
  type ProgressRow,
  type UnlockRow
} from '@pikmin/shared'

export type ProgressKey = `${number}:${ColorCode}`

export const keyOf = (subcategoryId: number, color: ColorCode): ProgressKey => `${subcategoryId}:${color}`

export const countsOfRow = (row: ProgressRow | undefined): Counts =>
  row ? { pot: row.pot, sprout: row.sprout, decor: row.decor } : ZERO_COUNTS

/**
 * 合併伺服器回傳的資料列：只在新資料的 rev 不小於本機時覆蓋，
 * 避免較舊的回應（例如晚到的請求）蓋掉較新的狀態。
 */
export function mergeRows(target: Record<string, ProgressRow>, rows: ProgressRow[]): void {
  for (const row of rows) {
    const key = keyOf(row.subcategoryId, row.color)
    const cur = target[key]
    if (!cur || row.rev >= cur.rev) target[key] = row
  }
}

export function mergeUnlocks(target: Record<number, UnlockRow>, rows: UnlockRow[]): void {
  for (const row of rows) {
    const cur = target[row.categoryId]
    if (!cur || row.rev >= cur.rev) target[row.categoryId] = row
  }
}

/**
 * 樂觀更新：伺服器狀態加上尚未送出的操作，只回傳被操作影響的格子。
 * 本機無法套用的操作（例如數量已不足）直接略過，送出後由伺服器回 409 處理。
 */
export function overlay(serverRows: Record<string, ProgressRow>, ops: Op[]): Record<string, Counts> {
  const result: Record<string, Counts> = {}
  for (const op of ops) {
    const key = keyOf(op.subcategoryId, op.color)
    const next = applyOpToCounts(result[key] ?? countsOfRow(serverRows[key]), op)
    if (next) result[key] = next
  }
  return result
}

export const isUnlocked = (row: UnlockRow | undefined) => !!row && !row.revoked
