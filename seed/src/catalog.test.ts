import { describe, expect, it } from 'vitest';
import { CatalogError, parseCatalog } from './catalog';

const header = 'colors: [red, yellow, blue, purple, white, pink, gray, ice]\n';

describe('parseCatalog', () => {
  it('省略 subcategories 時建立未命名 main 小類別並套用大類別 colors', () => {
    const [sushi] = parseCatalog(`${header}categories:
  - { slug: academy, name: 學院, colors: [red, yellow, blue] }`);
    expect(sushi!.subcategories).toEqual([
      expect.objectContaining({ slug: 'main', name: null, role: 'normal', colors: ['red', 'yellow', 'blue'] }),
    ]);
  });

  it('小類別省略 colors 時展開為 8 色', () => {
    const [forest] = parseCatalog(`${header}categories:
  - slug: forest
    name: 森林
    subcategories:
      - { slug: acorn, name: 橡栗 }`);
    expect(forest!.subcategories[0]!.colors).toHaveLength(8);
  });

  it('special 的 base 必須是同大類別的 normal', () => {
    expect(() =>
      parseCatalog(`${header}categories:
  - slug: forest
    name: 森林
    subcategories:
      - { slug: acorn, name: 橡栗 }
      - { slug: rare, name: 稀有, role: special, base: nope }`),
    ).toThrow(CatalogError);
  });

  it('兩個以上 normal 時每個都要有 name', () => {
    expect(() =>
      parseCatalog(`${header}categories:
  - slug: bakery
    name: 麵包店
    subcategories:
      - { slug: main }
      - { slug: pastry, name: 糕點 }`),
    ).toThrow(/必須有 name/);
  });
});
