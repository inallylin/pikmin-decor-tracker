import { describe, expect, it } from 'vitest'
import { CatalogError, parseCatalog } from './catalog'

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

describe('parseCatalog', () => {
  it('同一個 decorType 可以有多個同色 variant，順序依 YAML 排列', () => {
    const [rainy] = parse(`categories:
  - id: weather-rainy
    name: 雨天
    types:
      - id: weather-rainy-main
        variants:
          - { id: rainy-a, color: blue, name: 款式A }
          - { id: rainy-b, color: blue }`)
    expect(rainy!.decorTypes[0]).toMatchObject({ id: 'weather-rainy-main', name: null, role: 'normal' })
    expect(rainy!.decorTypes[0]!.variants).toEqual([
      { id: 'rainy-a', name: '款式A', color: 'blue', imageUrl: null, sortOrder: 1 },
      { id: 'rainy-b', name: null, color: 'blue', imageUrl: null, sortOrder: 2 }
    ])
  })

  it('name 不做檢查，數字也當成文字', () => {
    const [cat] = parse(`categories:
  - id: c
    name: 1
    types:
      - id: t
        variants: [{ id: v, color: red, name: 2 }]`)
    expect(cat!.name).toBe('1')
    expect(cat!.decorTypes[0]!.variants[0]!.name).toBe('2')
  })

  it('id 全域唯一（跨 category、decorType、variant）', () => {
    expect(problems(`categories:
  - id: dup
    name: A
    types:
      - id: t
        variants: [{ id: dup, color: red }]`)).toMatch(/id「dup」重複/)
  })

  it('id 格式只允許小寫英數字與連字號', () => {
    expect(problems(`categories:
  - id: Forest_1
    name: A
    types:
      - id: t
        variants: [{ id: v, color: red }]`)).toMatch(/categories\.0\.id/)
  })

  it('special 的 base 必須是同 category 的 normal', () => {
    expect(problems(`categories:
  - id: c
    name: A
    types:
      - id: n
        variants: [{ id: v1, color: red }]
      - id: s
        name: 稀有
        role: special
        base: nope
        variants: [{ id: v2, color: red }]`)).toMatch(/base「nope」/)
  })

  it('兩個以上 normal 時每個都要有 name', () => {
    expect(problems(`categories:
  - id: c
    name: A
    types:
      - id: t1
        variants: [{ id: v1, color: red }]
      - id: t2
        name: B
        variants: [{ id: v2, color: red }]`)).toMatch(/必須有 name（t1）/)
  })

  it('不接受省略 types / variants 的捷徑，也不接受未知欄位', () => {
    expect(problems(`categories:
  - id: c
    name: A
    colors: [red]`)).not.toBe('')
  })

  it('image_url 必須是 https', () => {
    expect(problems(`categories:
  - id: c
    name: A
    image_url: http://example.com/a.webp
    types:
      - id: t
        variants: [{ id: v, color: red }]`)).toMatch(/https/)
  })

  it('多個檔案依傳入順序合併，sortOrder 連續', () => {
    const cats = parseCatalog([
      { name: 'a.yaml', content: 'categories: [{ id: a, name: A, types: [{ id: ta, variants: [{ id: va, color: red }] }] }]' },
      { name: 'b.yaml', content: 'categories: [{ id: b, name: B, types: [{ id: tb, variants: [{ id: vb, color: red }] }] }]' }
    ])
    expect(cats.map(c => [c.id, c.sortOrder])).toEqual([['a', 1], ['b', 2]])
  })
})
