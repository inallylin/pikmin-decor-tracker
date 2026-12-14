import { describe, expect, it } from 'vitest'
import { applyOpToCounts, ZERO_COUNTS } from './ops'

const base = { opId: '00000000-0000-4000-8000-000000000000', subcategoryId: 1, color: 'red' } as const

describe('applyOpToCounts', () => {
  it('增減', () => {
    expect(applyOpToCounts(ZERO_COUNTS, { ...base, type: 'adjust', stage: 'pot', delta: 2 }))
      .toEqual({ pot: 2, sprout: 0, decor: 0 })
  })

  it('減到負數回傳 null', () => {
    expect(applyOpToCounts(ZERO_COUNTS, { ...base, type: 'adjust', stage: 'decor', delta: -1 })).toBeNull()
  })

  it('推進：來源減一、下一階段加一', () => {
    expect(applyOpToCounts({ pot: 1, sprout: 0, decor: 0 }, { ...base, type: 'advance', from: 'pot' }))
      .toEqual({ pot: 0, sprout: 1, decor: 0 })
    expect(applyOpToCounts({ pot: 0, sprout: 2, decor: 0 }, { ...base, type: 'advance', from: 'sprout' }))
      .toEqual({ pot: 0, sprout: 1, decor: 1 })
  })

  it('來源為 0 時無法推進', () => {
    expect(applyOpToCounts(ZERO_COUNTS, { ...base, type: 'advance', from: 'pot' })).toBeNull()
  })
})
