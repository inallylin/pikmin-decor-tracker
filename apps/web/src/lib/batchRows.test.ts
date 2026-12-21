import { describe, expect, it } from 'vitest'
import { batchLayout, inventoryByKey, variantStatuses, type BatchRow } from '@/lib/batchRows'
import type { Category, CategoryVariant, ColorCode, Pikmin, VariantKind } from '@pikmin/shared'

const v = (id: string, type: string, color: ColorCode, kind: VariantKind = 'normal'): CategoryVariant => {
  return { id, type, kind, color, imageUrl: null }
}
const category = (id: string, variants: CategoryVariant[], potShowsType = true, locked = true): Category => {
  return { id, imageUrl: null, potShowsType, locked, variants }
}
/** [kind, type, color, variantId, statuses] */
const summary = (rows: BatchRow[] | undefined) =>
  (rows ?? []).map(r => [r.kind, r.key.type, r.key.color, r.key.variantId, r.statuses.join('/')])

const forest = category('forest', [
  v('forest-acorn-rare-red', 'acorn-rare', 'red', 'rare'),
  v('forest-stag-beetle-red', 'stag-beetle', 'red'),
  v('forest-acorn-red', 'acorn', 'red'),
  v('forest-acorn-blue', 'acorn', 'blue')
])
const station = category('station', [
  v('station-ticket-red', 'ticket', 'red'),
  v('station-gold-ticket-red', 'gold-ticket', 'red', 'event'),
  v('station-gift-blue', 'gift', 'blue', 'event'),
  v('station-gift-blue-2', 'gift', 'blue', 'event'),
  v('station-lantern-red', 'lantern', 'red', 'event'),
  v('station-lantern-yellow', 'lantern', 'yellow', 'event')
])

describe('batchLayout', () => {
  it('森林：萬步盆在最上方，variant 列可填三欄；未解鎖時沒有 rare type', () => {
    const layout = batchLayout(forest)
    expect(summary(layout.topRows)).toEqual([['walk', null, null, null, 'pot']])
    expect(layout.types).toEqual(['stag-beetle', 'acorn'])
    expect(summary(layout.rowsByType.get('acorn'))).toEqual([
      ['variant', 'acorn', 'red', 'forest-acorn-red', 'pot/sprout/decor'],
      ['variant', 'acorn', 'blue', 'forest-acorn-blue', 'pot/sprout/decor']
    ])
  })

  it('森林已解鎖：rare type 出現（排在 normal 之後），只能填 decor', () => {
    const layout = batchLayout({ ...forest, locked: false })
    expect(layout.types).toEqual(['stag-beetle', 'acorn', 'acorn-rare'])
    expect(summary(layout.rowsByType.get('acorn-rare'))).toEqual([
      ['variant', 'acorn-rare', 'red', 'forest-acorn-rare-red', 'decor']
    ])
  })

  it('event：未解鎖也出現；只有一款時 variant 列可填 pot / decor，兩款以上時有 event 盆列', () => {
    const layout = batchLayout(station)
    expect(layout.types).toEqual(['ticket', 'gold-ticket', 'gift', 'lantern'])
    // 萬步盆只看 normal：type、顏色都只有一種而帶入
    expect(layout.topRows).toEqual([])
    expect(summary(layout.rowsByType.get('ticket'))).toEqual([
      ['walk', 'ticket', 'red', null, 'pot'],
      ['variant', 'ticket', 'red', 'station-ticket-red', 'pot/sprout/decor']
    ])
    expect(summary(layout.rowsByType.get('gold-ticket'))).toEqual([
      ['variant', 'gold-ticket', 'red', 'station-gold-ticket-red', 'pot/decor']
    ])
    expect(summary(layout.rowsByType.get('gift'))).toEqual([
      ['eventPot', 'gift', 'blue', null, 'pot'],
      ['variant', 'gift', 'blue', 'station-gift-blue', 'decor'],
      ['variant', 'gift', 'blue', 'station-gift-blue-2', 'decor']
    ])
    expect(summary(layout.rowsByType.get('lantern'))).toEqual([
      ['eventPot', 'lantern', null, null, 'pot'],
      ['variant', 'lantern', 'red', 'station-lantern-red', 'decor'],
      ['variant', 'lantern', 'yellow', 'station-lantern-yellow', 'decor']
    ])
  })

  it('雨天：萬步盆與一般盆合併為一列（leaf-hat + 藍），variant 只有 decor', () => {
    const layout = batchLayout(category('rainy-day', [
      v('rainy-day-leaf-hat-blue', 'leaf-hat', 'blue'),
      v('rainy-day-leaf-hat-blue-2', 'leaf-hat', 'blue')
    ]))
    expect(layout.topRows).toEqual([])
    expect(summary(layout.rowsByType.get('leaf-hat'))).toEqual([
      ['unknown', 'leaf-hat', 'blue', null, 'pot/sprout'],
      ['variant', 'leaf-hat', 'blue', 'rainy-day-leaf-hat-blue', 'decor'],
      ['variant', 'leaf-hat', 'blue', 'rainy-day-leaf-hat-blue-2', 'decor']
    ])
  })

  it('電器行：萬步盆帶入顏色；各 type 的一般盆列', () => {
    const layout = batchLayout(category('appliances-store', [
      v('appliances-store-battery-yellow', 'battery', 'yellow'),
      v('appliances-store-battery-yellow-2', 'battery', 'yellow'),
      v('appliances-store-fairy-lights-yellow', 'fairy-lights', 'yellow'),
      v('appliances-store-fairy-lights-yellow-2', 'fairy-lights', 'yellow')
    ]))
    expect(summary(layout.topRows)).toEqual([['walk', null, 'yellow', null, 'pot']])
    expect(summary(layout.rowsByType.get('battery'))).toEqual([
      ['pot', 'battery', 'yellow', null, 'pot/sprout'],
      ['variant', 'battery', 'yellow', 'appliances-store-battery-yellow', 'decor'],
      ['variant', 'battery', 'yellow', 'appliances-store-battery-yellow-2', 'decor']
    ])
  })

  it('電器行的 fairy-lights 只有一款時可由盆推得', () => {
    const layout = batchLayout(category('appliances-store', [
      v('appliances-store-battery-yellow', 'battery', 'yellow'),
      v('appliances-store-battery-yellow-2', 'battery', 'yellow'),
      v('appliances-store-fairy-lights-yellow', 'fairy-lights', 'yellow')
    ]))
    expect(summary(layout.rowsByType.get('fairy-lights'))).toEqual([
      ['variant', 'fairy-lights', 'yellow', 'appliances-store-fairy-lights-yellow', 'pot/sprout/decor']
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

  it('學院（只有 college-crest-patch、各色一款）：萬步盆帶入 type，放在 type 區塊', () => {
    const layout = batchLayout(category('university-college', [
      v('university-college-college-crest-patch-red', 'college-crest-patch', 'red'),
      v('university-college-college-crest-patch-blue', 'college-crest-patch', 'blue')
    ]))
    expect(layout.topRows).toEqual([])
    expect(summary(layout.rowsByType.get('college-crest-patch'))).toEqual([
      ['walk', 'college-crest-patch', null, null, 'pot'],
      ['variant', 'college-crest-patch', 'red', 'university-college-college-crest-patch-red', 'pot/sprout/decor'],
      ['variant', 'college-crest-patch', 'blue', 'university-college-college-crest-patch-blue', 'pot/sprout/decor']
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

describe('variantStatuses', () => {
  const rainy = category('rainy-day', [
    v('rainy-day-leaf-hat-blue', 'leaf-hat', 'blue'),
    v('rainy-day-leaf-hat-blue-2', 'leaf-hat', 'blue')
  ])
  const park = category('park', [v('park-clover-red', 'clover', 'red')], false)

  it('可由盆推得時三種 status 都可新增', () => {
    expect(variantStatuses(forest, forest.variants[2]!)).toEqual(['pot', 'sprout', 'decor'])
  })
  it('同 type 同色多款、或盆看不出 type 時只有 decor', () => {
    expect(variantStatuses(rainy, rainy.variants[0]!)).toEqual(['decor'])
    expect(variantStatuses(park, park.variants[0]!)).toEqual(['decor'])
  })
  it('rare：未解鎖時無，已解鎖時只有 decor', () => {
    const rare = forest.variants[0]!
    expect(variantStatuses(forest, rare)).toEqual([])
    expect(variantStatuses({ ...forest, locked: false }, rare)).toEqual(['decor'])
  })
  it('event：該 type 只有一款時 pot / decor（沒有 sprout），否則只有 decor；不受解鎖影響', () => {
    expect(variantStatuses(station, station.variants[1]!)).toEqual(['pot', 'decor'])
    expect(variantStatuses(station, station.variants[2]!)).toEqual(['decor'])
    expect(variantStatuses(station, station.variants[4]!)).toEqual(['decor'])
  })
})
