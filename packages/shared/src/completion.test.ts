import { describe, expect, it } from 'vitest'
import {
  decorLookupFrom,
  hasSingleNormalDecorType,
  isCategoryComplete,
  isDecorTypeComplete
} from './completion'
import type { DecorTypeShape } from './completion'

// 雨天式：同一個 decorType 內多個同色 variant
const rainy: DecorTypeShape = { role: 'normal', variants: [{ id: 'rainy-a' }, { id: 'rainy-b' }] }
const battery: DecorTypeShape = { role: 'normal', variants: [{ id: 'battery-1' }] }
const rare: DecorTypeShape = { role: 'special', variants: [{ id: 'rare-1' }] }
const category = { decorTypes: [rainy, battery, rare] }

describe('completion', () => {
  it('decorType 需要每個 variant 至少一個裝飾', () => {
    expect(isDecorTypeComplete(rainy, decorLookupFrom([{ variantId: 'rainy-a', decor: 2 }]))).toBe(false)
    expect(isDecorTypeComplete(rainy, decorLookupFrom([
      { variantId: 'rainy-a', decor: 1 },
      { variantId: 'rainy-b', decor: 1 }
    ]))).toBe(true)
  })

  it('category 只看 normal decorType，special 不影響', () => {
    const lookup = decorLookupFrom([
      { variantId: 'rainy-a', decor: 1 },
      { variantId: 'rainy-b', decor: 1 },
      { variantId: 'battery-1', decor: 1 }
    ])
    expect(isCategoryComplete(category, lookup)).toBe(true)
  })

  it('special 不列入單一 normal 判斷', () => {
    expect(hasSingleNormalDecorType(category)).toBe(false)
    expect(hasSingleNormalDecorType({ decorTypes: [rainy, rare] })).toBe(true)
  })
})
