import { describe, expect, it } from 'vitest'
import {
  acquiredVariantIds,
  causesLockBack,
  countsByVariant,
  isCategoryComplete,
  type PikminLike
} from './completion'

const forest = {
  variants: [
    { id: 'acorn-red', kind: 'normal' as const },
    { id: 'acorn-blue', kind: 'normal' as const },
    { id: 'acorn-rare-red', kind: 'rare' as const },
    { id: 'gold-ticket-red', kind: 'event' as const }
  ]
}
const p = (variantId: string | null, status: PikminLike['status'], deletedAt: string | null = null): PikminLike =>
  ({ variantId, status, deletedAt })

describe('acquiredVariantIds', () => {
  it('只計算未刪除且為裝飾的 pikmin', () => {
    const ids = acquiredVariantIds([
      p('acorn-red', 'decor'),
      p('acorn-blue', 'sprout'),
      p('acorn-blue', 'decor', '2026-01-01T00:00:00Z'),
      p(null, 'pot')
    ])
    expect([...ids]).toEqual(['acorn-red'])
  })
})

describe('isCategoryComplete', () => {
  it('所有 normal variant 都取得才完成，rare、event 不列入', () => {
    expect(isCategoryComplete(forest, new Set(['acorn-red']))).toBe(false)
    expect(isCategoryComplete(forest, new Set(['acorn-red', 'acorn-blue']))).toBe(true)
  })
})

describe('causesLockBack', () => {
  it('normal variant 失去最後一隻裝飾才鎖回', () => {
    const before = new Set(['acorn-red', 'acorn-blue'])
    expect(causesLockBack(forest, before, new Set(['acorn-blue']))).toBe(true)
    expect(causesLockBack(forest, before, before)).toBe(false)
  })

  it('rare、event variant 失去裝飾、或原本就沒有取得的 variant 不影響', () => {
    expect(causesLockBack(forest, new Set(['acorn-red', 'gold-ticket-red']), new Set(['acorn-red']))).toBe(false)
    expect(causesLockBack(forest, new Set(['acorn-red', 'acorn-rare-red']), new Set(['acorn-red']))).toBe(false)
    expect(causesLockBack(forest, new Set(['acorn-red']), new Set(['acorn-red']))).toBe(false)
  })
})

describe('countsByVariant', () => {
  it('依 variant 與階段統計，略過已刪除與未指定 variant 的 pikmin', () => {
    const counts = countsByVariant([
      p('acorn-red', 'pot'),
      p('acorn-red', 'pot'),
      p('acorn-red', 'decor'),
      p('acorn-red', 'sprout', '2026-01-01T00:00:00Z'),
      p(null, 'pot')
    ])
    expect(Object.fromEntries(counts)).toEqual({ 'acorn-red': { pot: 2, sprout: 0, decor: 1 } })
  })

  it('已野放的不算庫存', () => {
    const counts = countsByVariant([
      p('acorn-red', 'decor'),
      { ...p('acorn-red', 'decor'), releasedAt: '2026-01-01T00:00:00Z' }
    ])
    expect(counts.get('acorn-red')).toEqual({ pot: 0, sprout: 0, decor: 1 })
  })
})
