import { describe, expect, it } from 'vitest'
import type { CategoryVariant, ColorCode, VariantKind } from '@pikmin/shared'
import { colorRows, groupByType, kindOfType } from '@/lib/variantGroups'

const variant = (id: string, type: string, color: ColorCode, kind: VariantKind = 'normal'): CategoryVariant => {
  return { id, type, kind, color, imageUrl: null }
}

describe('groupByType', () => {
  it('先依 kind（normal → rare → event），同 kind 內依 type 第一次出現的順序分組', () => {
    const groups = groupByType([
      variant('e1', 'gold-acorn', 'red', 'event'),
      variant('rb1', 'stag-beetle-rare', 'red', 'rare'),
      variant('ra1', 'acorn-rare', 'red', 'rare'),
      variant('b1', 'stag-beetle', 'red'),
      variant('a1', 'acorn', 'red'),
      variant('b2', 'stag-beetle', 'yellow')
    ])
    expect(groups.map(g => [g.type, g.kind, g.variants.map(v => v.id)])).toEqual([
      ['stag-beetle', 'normal', ['b1', 'b2']],
      ['acorn', 'normal', ['a1']],
      ['stag-beetle-rare', 'rare', ['rb1']],
      ['acorn-rare', 'rare', ['ra1']],
      ['gold-acorn', 'event', ['e1']]
    ])
  })
})

describe('kindOfType', () => {
  it('回傳 type 的 kind；null 或不存在時為 null', () => {
    const variants = [variant('a1', 'acorn', 'red'), variant('e1', 'gold-acorn', 'red', 'event')]
    expect(kindOfType(variants, 'gold-acorn')).toBe('event')
    expect(kindOfType(variants, 'acorn')).toBe('normal')
    expect(kindOfType(variants, null)).toBeNull()
    expect(kindOfType(variants, 'nope')).toBeNull()
  })
})

describe('colorRows', () => {
  it('依顏色順序排成兩行，同色維持原順序', () => {
    const rows = colorRows([
      { id: 'ice', color: 'ice' },
      { id: 'blue', color: 'blue' },
      { id: 'red', color: 'red' },
      { id: 'blue-2', color: 'blue' },
      { id: 'white', color: 'white' }
    ] as const)
    expect(rows.map(r => r.map(v => v.id))).toEqual([
      ['red', 'blue', 'blue-2'],
      ['white', 'ice']
    ])
  })

  it('沒有第二行的顏色時只回傳一行', () => {
    const rows = colorRows([
      { id: 'red', color: 'red' },
      { id: 'yellow', color: 'yellow' },
      { id: 'blue', color: 'blue' },
      { id: 'blue-2', color: 'blue' }
    ] as const)
    expect(rows.map(r => r.map(v => v.id))).toEqual([['red', 'yellow', 'blue', 'blue-2']])
  })

  it('只有第二行的顏色時只回傳一行', () => {
    expect(colorRows([{ id: 'winged', color: 'winged' }] as const)).toHaveLength(1)
  })
})
