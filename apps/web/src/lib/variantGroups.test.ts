import { describe, expect, it } from 'vitest'
import type { CategoryVariant, ColorCode } from '@pikmin/shared'
import { colorRows, groupByType } from '@/lib/variantGroups'

const variant = (id: string, type: string, color: ColorCode, rare = false): CategoryVariant => {
  return { id, type, rare, color, imageUrl: null }
}

describe('groupByType', () => {
  it('依 type 第一次出現的順序分組', () => {
    const groups = groupByType([
      variant('a1', 'acorn', 'red'),
      variant('b1', 'beetle', 'red'),
      variant('a2', 'acorn', 'yellow'),
      variant('r1', 'rare-acorn', 'red', true)
    ])
    expect(groups.map(g => [g.type, g.rare, g.variants.map(v => v.id)])).toEqual([
      ['acorn', false, ['a1', 'a2']],
      ['beetle', false, ['b1']],
      ['rare-acorn', true, ['r1']]
    ])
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
    expect(colorRows([{ id: 'pink', color: 'pink' }] as const)).toHaveLength(1)
  })
})
