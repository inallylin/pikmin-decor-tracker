import { describe, expect, it } from 'vitest'
import { batchLayout, inventoryByKey, type BatchRow } from '@/lib/batchRows'
import type { Category, CategoryVariant, ColorCode, Pikmin } from '@pikmin/shared'

const v = (id: string, type: string, color: ColorCode, rare = false): CategoryVariant => {
  return { id, type, rare, color, imageUrl: null }
}
const category = (id: string, variants: CategoryVariant[], potShowsType = true, locked = true): Category => {
  return { id, imageUrl: null, potShowsType, locked, variants }
}
/** [kind, type, color, variantId, statuses] */
const summary = (rows: BatchRow[] | undefined) =>
  (rows ?? []).map(r => [r.kind, r.key.type, r.key.color, r.key.variantId, r.statuses.join('/')])

const forest = category('forest', [
  v('forest-acorn-red', 'acorn', 'red'),
  v('forest-acorn-blue', 'acorn', 'blue'),
  v('forest-beetle-red', 'beetle', 'red'),
  v('forest-rare-acorn-red', 'rare-acorn', 'red', true)
])

describe('batchLayout', () => {
  it('森林：萬步盆在最上方，variant 列可填三欄；未解鎖時沒有 rare type', () => {
    const layout = batchLayout(forest)
    expect(summary(layout.topRows)).toEqual([['walk', null, null, null, 'pot']])
    expect(layout.types).toEqual(['acorn', 'beetle'])
    expect(summary(layout.rowsByType.get('acorn'))).toEqual([
      ['variant', 'acorn', 'red', 'forest-acorn-red', 'pot/sprout/decor'],
      ['variant', 'acorn', 'blue', 'forest-acorn-blue', 'pot/sprout/decor']
    ])
  })

  it('森林已解鎖：rare type 出現，只能填 decor', () => {
    const layout = batchLayout({ ...forest, locked: false })
    expect(layout.types).toEqual(['acorn', 'beetle', 'rare-acorn'])
    expect(summary(layout.rowsByType.get('rare-acorn'))).toEqual([
      ['variant', 'rare-acorn', 'red', 'forest-rare-acorn-red', 'decor']
    ])
  })

  it('雨天：萬步盆與一般盆合併為一列（default + 藍），variant 只有 decor', () => {
    const layout = batchLayout(category('weather-rainy', [
      v('weather-rainy-default-blue', 'default', 'blue'),
      v('weather-rainy-default-blue-2', 'default', 'blue')
    ]))
    expect(layout.topRows).toEqual([])
    expect(summary(layout.rowsByType.get('default'))).toEqual([
      ['unknown', 'default', 'blue', null, 'pot/sprout'],
      ['variant', 'default', 'blue', 'weather-rainy-default-blue', 'decor'],
      ['variant', 'default', 'blue', 'weather-rainy-default-blue-2', 'decor']
    ])
  })

  it('電器行：萬步盆帶入顏色；各 type 的一般盆列', () => {
    const layout = batchLayout(category('electronics', [
      v('electronics-battery-yellow', 'battery', 'yellow'),
      v('electronics-battery-yellow-2', 'battery', 'yellow'),
      v('electronics-fairy-lights-yellow', 'fairy-lights', 'yellow'),
      v('electronics-fairy-lights-yellow-2', 'fairy-lights', 'yellow')
    ]))
    expect(summary(layout.topRows)).toEqual([['walk', null, 'yellow', null, 'pot']])
    expect(summary(layout.rowsByType.get('battery'))).toEqual([
      ['pot', 'battery', 'yellow', null, 'pot/sprout'],
      ['variant', 'battery', 'yellow', 'electronics-battery-yellow', 'decor'],
      ['variant', 'battery', 'yellow', 'electronics-battery-yellow-2', 'decor']
    ])
  })

  it('電器行的 fairy-lights 只有一款時可由盆推得', () => {
    const layout = batchLayout(category('electronics', [
      v('electronics-battery-yellow', 'battery', 'yellow'),
      v('electronics-battery-yellow-2', 'battery', 'yellow'),
      v('electronics-fairy-lights-yellow', 'fairy-lights', 'yellow')
    ]))
    expect(summary(layout.rowsByType.get('fairy-lights'))).toEqual([
      ['variant', 'fairy-lights', 'yellow', 'electronics-fairy-lights-yellow', 'pot/sprout/decor']
    ])
  })

  it('公園（pot_shows_type = false）：萬步盆與各顏色的一般盆在最上方，variant 只有 decor', () => {
    const layout = batchLayout(category('park', [
      v('park-clover-blue', 'clover', 'blue'),
      v('park-clover-red', 'clover', 'red'),
      v('park-four-leaf-clover-red', 'four-leaf-clover', 'red')
    ], false))
    expect(summary(layout.topRows)).toEqual([
      ['walk', null, null, null, 'pot'],
      ['pot', null, 'red', null, 'pot/sprout'],
      ['pot', null, 'blue', null, 'pot/sprout']
    ])
    expect(summary(layout.rowsByType.get('clover'))).toEqual([
      ['variant', 'clover', 'red', 'park-clover-red', 'decor'],
      ['variant', 'clover', 'blue', 'park-clover-blue', 'decor']
    ])
  })

  it('學院（只有 default、三色各一款）：萬步盆帶入 type，放在 type 區塊', () => {
    const layout = batchLayout(category('academy', [
      v('academy-default-red', 'default', 'red'),
      v('academy-default-blue', 'default', 'blue')
    ]))
    expect(layout.topRows).toEqual([])
    expect(summary(layout.rowsByType.get('default'))).toEqual([
      ['walk', 'default', null, null, 'pot'],
      ['variant', 'default', 'red', 'academy-default-red', 'pot/sprout/decor'],
      ['variant', 'default', 'blue', 'academy-default-blue', 'pot/sprout/decor']
    ])
  })
})

describe('inventoryByKey', () => {
  const pikmin = (o: Partial<Pikmin>): Pikmin => {
    return {
      id: crypto.randomUUID(),
      categoryId: 'forest',
      type: null,
      color: null,
      variantId: null,
      status: 'pot',
      name: '',
      location: '',
      remark: '',
      photoKey: null,
      foundAt: '2026-01-01T00:00:00Z',
      releasedAt: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      deletedAt: null,
      ...o
    }
  }

  it('依 key 統計庫存，不計已野放、已刪除與其他 category', () => {
    const blue = { type: 'acorn', color: 'blue' as const, variantId: 'forest-acorn-blue' }
    const map = inventoryByKey([
      pikmin({ ...blue, status: 'sprout' }),
      pikmin({ ...blue, status: 'decor' }),
      pikmin({ ...blue, status: 'decor', releasedAt: '2026-01-02T00:00:00Z' }),
      pikmin({ ...blue, status: 'decor', deletedAt: '2026-01-02T00:00:00Z' }),
      pikmin({ status: 'pot' }),
      pikmin({ categoryId: 'park', status: 'pot' })
    ], 'forest')
    expect(map.get(JSON.stringify(['acorn', 'blue', 'forest-acorn-blue']))).toEqual({ pot: 0, sprout: 1, decor: 1 })
    expect(map.get(JSON.stringify([null, null, null]))).toEqual({ pot: 1, sprout: 0, decor: 0 })
    expect(map.size).toBe(2)
  })
})
