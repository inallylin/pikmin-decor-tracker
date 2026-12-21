import { describe, expect, it } from 'vitest'
import { ownsType, pikminsOfVariant, unknownPikmins } from '@/lib/pikminList'
import { rareCheck } from '@/lib/rareCheck'
import type { Category, Pikmin } from '@pikmin/shared'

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

const forest: Category = {
  id: 'forest',
  imageUrl: null,
  potShowsType: true,
  locked: false,
  variants: [
    { id: 'forest-acorn-red', type: 'acorn', kind: 'normal', color: 'red', imageUrl: null },
    { id: 'forest-acorn-blue', type: 'acorn', kind: 'normal', color: 'blue', imageUrl: null },
    { id: 'forest-acorn-rare-red', type: 'acorn-rare', kind: 'rare', color: 'red', imageUrl: null },
    { id: 'forest-gold-acorn-red', type: 'gold-acorn', kind: 'event', color: 'red', imageUrl: null }
  ]
}
describe('pikminsOfVariant', () => {
  it('只列該 variant，已野放排最後，不含已刪除', () => {
    const released = pikmin({ variantId: 'forest-acorn-red', status: 'decor', releasedAt: '2026-02-01T00:00:00Z' })
    const later = pikmin({ variantId: 'forest-acorn-red', foundAt: '2026-03-01T00:00:00Z' })
    const earlier = pikmin({ variantId: 'forest-acorn-red' })
    const result = pikminsOfVariant([
      released,
      later,
      earlier,
      pikmin({ variantId: 'forest-acorn-blue' }),
      pikmin({ variantId: 'forest-acorn-red', deletedAt: '2026-01-02T00:00:00Z' })
    ], 'forest-acorn-red')
    expect(result.map(p => p.id)).toEqual([earlier.id, later.id, released.id])
  })
})

describe('unknownPikmins', () => {
  const walk = pikmin({})
  const acorn = pikmin({ type: 'acorn', color: 'red' })
  const list = [walk, acorn, pikmin({ variantId: 'forest-acorn-red', type: 'acorn' }), pikmin({ categoryId: 'park' })]

  it('type 旁只有該 type，category 標題旁只有 type 為空的', () => {
    expect(unknownPikmins(list, 'forest', { kind: 'type', type: 'acorn' }).map(p => p.id)).toEqual([acorn.id])
    expect(unknownPikmins(list, 'forest', { kind: 'category' }).map(p => p.id)).toEqual([walk.id])
  })
})

describe('ownsType', () => {
  it('任何階段、含已野放的未刪除 pikmin 都算擁有', () => {
    expect(ownsType([pikmin({ type: 'gold-acorn' })], 'forest', 'gold-acorn')).toBe(true)
    expect(ownsType([pikmin({ type: 'gold-acorn', releasedAt: '2026-02-01T00:00:00Z' })], 'forest', 'gold-acorn')).toBe(true)
    expect(ownsType([pikmin({ type: 'gold-acorn', deletedAt: '2026-02-01T00:00:00Z' })], 'forest', 'gold-acorn')).toBe(false)
    expect(ownsType([pikmin({ categoryId: 'park', type: 'gold-acorn' })], 'forest', 'gold-acorn')).toBe(false)
    expect(ownsType([pikmin({})], 'forest', 'gold-acorn')).toBe(false)
  })
})

describe('rareCheck', () => {
  const decor = (variantId: string) => pikmin({ variantId, status: 'decor' })

  it('未解鎖時寫入 rare → category_locked', () => {
    const p = pikmin({})
    expect(rareCheck({ ...forest, locked: true }, [p], p.id, { ...p, variantId: 'forest-acorn-rare-red', status: 'decor' })).toBe('category_locked')
    expect(rareCheck({ ...forest, locked: true }, [p], p.id, { ...p, variantId: 'forest-acorn-red', status: 'decor' })).toBeNull()
  })

  it('會鎖回且還有 rare pikmin → rare_pikmins_exist；刪除也適用', () => {
    const red = decor('forest-acorn-red')
    const list = [red, decor('forest-acorn-blue'), decor('forest-acorn-rare-red')]
    expect(rareCheck(forest, list, red.id, { ...red, status: 'sprout' })).toBe('rare_pikmins_exist')
    expect(rareCheck(forest, list, red.id, null)).toBe('rare_pikmins_exist')
  })

  it('不會鎖回（還有其他裝飾、野放）或沒有 rare pikmin → 通過', () => {
    const red = decor('forest-acorn-red')
    const rare = decor('forest-acorn-rare-red')
    expect(rareCheck(forest, [red, decor('forest-acorn-red'), decor('forest-acorn-blue'), rare], red.id, null)).toBeNull()
    expect(rareCheck(forest, [red, decor('forest-acorn-blue'), rare], red.id, { ...red, releasedAt: '2026-02-01T00:00:00Z' })).toBeNull()
    expect(rareCheck(forest, [red, decor('forest-acorn-blue')], red.id, null)).toBeNull()
    expect(rareCheck(forest, [red, decor('forest-acorn-blue'), rare], rare.id, null)).toBeNull()
  })

  it('event 不受解鎖影響，也不會造成鎖回', () => {
    const p = pikmin({})
    expect(rareCheck({ ...forest, locked: true }, [p], p.id, { ...p, variantId: 'forest-gold-acorn-red', status: 'decor' })).toBeNull()
    const gold = decor('forest-gold-acorn-red')
    const list = [gold, decor('forest-acorn-red'), decor('forest-acorn-blue'), decor('forest-acorn-rare-red')]
    expect(rareCheck(forest, list, gold.id, null)).toBeNull()
  })
})
