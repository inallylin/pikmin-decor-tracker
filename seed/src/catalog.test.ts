import { describe, expect, it } from 'vitest'
import { CatalogError, parseCatalog, variantIds } from './catalog'

const parse = (yaml: string) => parseCatalog([{ name: 'test.yaml', content: yaml }])
const problems = (yaml: string) => {
  try {
    parse(yaml)
  } catch (e) {
    if (e instanceof CatalogError) return e.problems.join('\n')
    throw e
  }
  return ''
}

describe('variantIds', () => {
  it('組成 {categoryId}-{type}-{color}', () => {
    expect(variantIds('forest', 'acorn', ['red', 'yellow'])).toEqual(['forest-acorn-red', 'forest-acorn-yellow'])
  })

  it('同色第二款起加序號，第一款不加（在最後追加同色款時既有 id 不變）', () => {
    expect(variantIds('rainy-day', 'leaf-hat', ['blue', 'blue', 'blue'])).toEqual([
      'rainy-day-leaf-hat-blue',
      'rainy-day-leaf-hat-blue-2',
      'rainy-day-leaf-hat-blue-3'
    ])
    expect(variantIds('c', 't', ['red', 'blue', 'red'])).toEqual(['c-t-red', 'c-t-blue', 'c-t-red-2'])
  })
})

describe('parseCatalog', () => {
  it('依 types 攤平成 variant，type / kind 帶到每個 variant，sort_order 連續', () => {
    const [forest] = parse(`categories:
  - id: forest
    types:
      - type: acorn
        kind: normal
        variants:
          - { color: red, image_url: ~ }
          - { color: yellow, image_url: https://example.com/y.webp }
      - type: acorn-rare
        kind: rare
        variants:
          - { color: red }
      - type: gold-acorn
        kind: event
        variants:
          - { color: red }`)
    expect(forest).toEqual({
      id: 'forest',
      imageUrl: null,
      potShowsType: true,
      sortOrder: 1,
      variants: [
        { id: 'forest-acorn-red', type: 'acorn', kind: 'normal', color: 'red', imageUrl: null, sortOrder: 1 },
        { id: 'forest-acorn-yellow', type: 'acorn', kind: 'normal', color: 'yellow', imageUrl: 'https://example.com/y.webp', sortOrder: 2 },
        { id: 'forest-acorn-rare-red', type: 'acorn-rare', kind: 'rare', color: 'red', imageUrl: null, sortOrder: 3 },
        { id: 'forest-gold-acorn-red', type: 'gold-acorn', kind: 'event', color: 'red', imageUrl: null, sortOrder: 4 }
      ]
    })
  })

  it('type、kind 必填，kind 只能是 normal / rare / event', () => {
    expect(problems(`categories:
  - id: a
    types: [{ kind: normal, variants: [{ color: red }] }]`)).toMatch(/types\.0\.type/)
    expect(problems(`categories:
  - id: a
    types: [{ type: t, variants: [{ color: red }] }]`)).toMatch(/types\.0\.kind/)
    expect(problems(`categories:
  - id: a
    types: [{ type: t, kind: seasonal, variants: [{ color: red }] }]`)).toMatch(/types\.0\.kind/)
  })

  it('同一個 category 內 type 不可重複', () => {
    expect(problems(`categories:
  - id: a
    types:
      - { type: t, kind: normal, variants: [{ color: red }] }
      - { type: t, kind: normal, variants: [{ color: blue }] }`)).toMatch(/type「t」重複/)
  })

  it('id 全域唯一（category 與組成的 variant id 撞名）', () => {
    expect(problems(`categories:
  - id: a-t-red
    types: [{ type: x, kind: normal, variants: [{ color: red }] }]
  - id: a
    types: [{ type: t, kind: normal, variants: [{ color: red }] }]`)).toMatch(/id「a-t-red」重複/)
  })

  it('category id 與 type 只允許小寫英數字與連字號', () => {
    expect(problems(`categories:
  - id: Forest_1
    types: [{ type: t, kind: normal, variants: [{ color: red }] }]`)).toMatch(/categories\.0\.id/)
    expect(problems(`categories:
  - id: a
    types: [{ type: 橡栗, kind: normal, variants: [{ color: red }] }]`)).toMatch(/types\.0\.type/)
  })

  it('組成的 variant id 不可超過長度上限', () => {
    expect(problems(`categories:
  - id: ${'a'.repeat(40)}
    types: [{ type: ${'b'.repeat(20)}, kind: normal, variants: [{ color: red }] }]`)).toMatch(/超過 64 字/)
  })

  it('每個 category 至少一個 type、每個 type 至少一個 variant，且至少一個 normal', () => {
    expect(problems(`categories:
  - id: a
    types: []`)).toMatch(/至少要有一個 type/)
    expect(problems(`categories:
  - id: a
    types: [{ type: t, kind: normal, variants: [] }]`)).toMatch(/至少要有一個 variant/)
    expect(problems(`categories:
  - id: a
    types: [{ type: t, kind: rare, variants: [{ color: red }] }]`)).toMatch(/至少需要一個 normal/)
    expect(problems(`categories:
  - id: a
    types: [{ type: t, kind: event, variants: [{ color: red }] }]`)).toMatch(/至少需要一個 normal/)
  })

  it('不允許未知欄位（例如舊格式的 name、variant id）', () => {
    expect(problems(`categories:
  - id: a
    name: A
    types: [{ type: t, kind: normal, variants: [{ color: red }] }]`)).toMatch(/name/)
    expect(problems(`categories:
  - id: a
    types: [{ type: t, kind: normal, variants: [{ id: v, color: red }] }]`)).toMatch(/id/)
  })

  it('image_url 必須是 https 或 ~（空字串不接受）', () => {
    expect(problems(`categories:
  - id: a
    image_url: http://example.com/a.webp
    types: [{ type: t, kind: normal, variants: [{ color: red }] }]`)).toMatch(/https/)
    expect(problems(`categories:
  - id: a
    types: [{ type: t, kind: normal, variants: [{ color: red, image_url: '' }] }]`)).toMatch(/https/)
  })

  it('colors 必須是固定的 8 色且順序相同（gray 已改名為 rock）', () => {
    expect(problems(`colors: [red, yellow, blue, purple, white, winged, gray, ice]
categories: []`)).toMatch(/colors/)
    expect(problems(`colors: [yellow, red, blue, purple, white, winged, rock, ice]
categories: []`)).toMatch(/colors 必須是/)
  })

  it('多個檔案依傳入順序合併，sort_order 連續', () => {
    const cat = (id: string) => `categories: [{ id: ${id}, types: [{ type: t, kind: normal, variants: [{ color: red }] }] }]`
    const cats = parseCatalog([
      { name: 'a.yaml', content: cat('a') },
      { name: 'b.yaml', content: cat('b') }
    ])
    expect(cats.map(c => [c.id, c.sortOrder, c.variants[0]!.id])).toEqual([['a', 1, 'a-t-red'], ['b', 2, 'b-t-red']])
  })

  it('pot_shows_type 省略為 true，可設為 false', () => {
    const cats = parse(`categories:
  - id: a
    types: [{ type: t, kind: normal, variants: [{ color: red }] }]
  - id: park
    pot_shows_type: false
    types: [{ type: t, kind: normal, variants: [{ color: red }] }]`)
    expect(cats.map(c => c.potShowsType)).toEqual([true, false])
  })
})
