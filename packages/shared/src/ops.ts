import type { Counts } from './schemas/common'
import type { Op } from './schemas/ops'
import { nextStage } from './stages'

export const ZERO_COUNTS: Readonly<Counts> = Object.freeze({ pot: 0, sprout: 0, decor: 0 })

/**
 * 把一個操作套用到數量上，規則與後端一致：
 * 增減後不可小於 0、推進時來源必須大於 0。無法套用時回傳 null（後端會回 409）。
 */
export function applyOpToCounts(counts: Counts, op: Op): Counts | null {
  if (op.type === 'advance') {
    if (counts[op.from] <= 0) return null
    const to = nextStage(op.from)
    return { ...counts, [op.from]: counts[op.from] - 1, [to]: counts[to] + 1 }
  }
  const value = counts[op.stage] + op.delta
  if (value < 0) return null
  return { ...counts, [op.stage]: value }
}
