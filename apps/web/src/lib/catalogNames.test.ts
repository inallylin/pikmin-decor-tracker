import { afterEach, describe, expect, it } from 'vitest'
import { i18n } from '@/i18n'
import { categoryName, colorName, statusName, typeName, variantName, variantOrdinal } from '@/lib/catalogNames'
import type { CategoryVariant } from '@pikmin/shared'

const v = (id: string, type: string, color: CategoryVariant['color']): CategoryVariant => {
  return { id, type, kind: 'normal', color, imageUrl: null }
}
const rainy = [
  v('rainy-day-leaf-hat-blue', 'leaf-hat', 'blue'),
  v('rainy-day-leaf-hat-blue-2', 'leaf-hat', 'blue'),
  v('rainy-day-leaf-hat-blue-3', 'leaf-hat', 'blue')
]

const use = (locale: 'en' | 'zh') => {
  i18n.global.locale.value = locale
}

afterEach(() => use('en'))

describe('catalogNames', () => {
  it('依語系取得 category、type、顏色、status 的名稱', () => {
    use('en')
    expect([categoryName('forest'), typeName('forest', 'acorn-rare'), colorName('winged'), statusName('decor')])
      .toEqual(['Forest', 'Acorn (Rare)', 'Winged', 'Decor'])
    use('zh')
    expect([categoryName('forest'), typeName('forest', 'acorn-rare'), colorName('winged'), statusName('decor')])
      .toEqual(['森林', '稀有橡實', '羽毛', '飾品'])
  })

  it('沒有翻譯時退回 id', () => {
    use('zh')
    expect(categoryName('no-such')).toBe('no-such')
    expect(typeName('forest', 'no-such')).toBe('no-such')
  })

  it('variant：type + 顏色，同色第二款起加序號', () => {
    expect(rainy.map(x => variantOrdinal(rainy, x))).toEqual([1, 2, 3])
    use('en')
    expect(variantName('rainy-day', rainy, rainy[0]!)).toBe('Leaf Hat (Blue)')
    expect(variantName('rainy-day', rainy, rainy[1]!)).toBe('Leaf Hat (Blue) #2')
    use('zh')
    expect(variantName('rainy-day', rainy, rainy[2]!)).toBe('葉子帽（藍）#3')
  })
})
