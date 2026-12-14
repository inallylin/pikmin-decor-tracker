import { describe, expect, it } from 'vitest'
import type { Op, ProgressRow } from '@pikmin/shared'
import { keyOf, mergeRows, overlay } from '@/lib/progressState'

const row = (rev: number, pot: number): ProgressRow =>
  ({ subcategoryId: 1, color: 'red', pot, sprout: 0, decor: 0, rev })
const op = (o: Partial<Op> & Pick<Op, 'type'>): Op =>
  ({ opId: crypto.randomUUID(), subcategoryId: 1, color: 'red', ...o } as Op)

describe('mergeRows', () => {
  it('rev 較新才覆蓋', () => {
    const t: Record<string, ProgressRow> = { [keyOf(1, 'red')]: row(5, 3) }
    mergeRows(t, [row(4, 1)])
    expect(t[keyOf(1, 'red')]!.pot).toBe(3)
    mergeRows(t, [row(6, 9)])
    expect(t[keyOf(1, 'red')]!.pot).toBe(9)
  })
})

describe('overlay', () => {
  it('依序把待送出的操作疊加在伺服器狀態上', () => {
    const server = { [keyOf(1, 'red')]: row(1, 1) }
    const result = overlay(server, [
      op({ type: 'adjust', stage: 'pot', delta: 1 }),
      op({ type: 'advance', from: 'pot' }),
      op({ type: 'advance', from: 'sprout' })
    ])
    expect(result[keyOf(1, 'red')]).toEqual({ pot: 1, sprout: 0, decor: 1 })
  })

  it('無法套用的操作略過，不影響後續操作', () => {
    const result = overlay({}, [
      op({ type: 'advance', from: 'pot' }),
      op({ type: 'adjust', stage: 'decor', delta: 2 })
    ])
    expect(result[keyOf(1, 'red')]).toEqual({ pot: 0, sprout: 0, decor: 2 })
  })

  it('沒有操作的格子不出現在結果中', () => {
    expect(overlay({ [keyOf(1, 'red')]: row(1, 1) }, [])).toEqual({})
  })
})
