import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parse } from 'yaml'
import { z } from 'zod'
import {
  CatalogIdSchema,
  COLOR_CODES,
  ColorCodeSchema,
  DecorTypeRoleSchema,
  type ColorCode,
  type DecorTypeRole
} from '@pikmin/shared'

/** name 是不檢查的短文字；YAML 裡寫成數字（例如 `name: 1`）也當成文字 */
const NameSchema = z.union([z.string(), z.number()]).transform(String)
const ImageUrlSchema = z.url({ protocol: /^https$/, error: 'image_url 必須是 https:// 開頭的網址' })

const VariantYaml = z.strictObject({
  id: CatalogIdSchema,
  color: ColorCodeSchema,
  name: NameSchema.optional(),
  image_url: ImageUrlSchema.optional()
})

const DecorTypeYaml = z.strictObject({
  id: CatalogIdSchema,
  name: NameSchema.optional(),
  role: DecorTypeRoleSchema.default('normal'),
  base: CatalogIdSchema.optional(),
  variants: z.array(VariantYaml).min(1, '每個 decorType 至少要有一個 variant')
})

const CategoryYaml = z.strictObject({
  id: CatalogIdSchema,
  name: NameSchema,
  image_url: ImageUrlSchema.optional(),
  types: z.array(DecorTypeYaml).min(1, '每個 category 至少要有一個 decorType')
})

const CatalogFileYaml = z.strictObject({
  /** 固定的顏色清單，只用於驗證 */
  colors: z.array(ColorCodeSchema).optional(),
  categories: z.array(CategoryYaml)
})

export interface SeedVariant {
  id: string
  name: string | null
  color: ColorCode
  imageUrl: string | null
  sortOrder: number
}

export interface SeedDecorType {
  id: string
  name: string | null
  role: DecorTypeRole
  base: string | null
  sortOrder: number
  variants: SeedVariant[]
}

export interface SeedCategory {
  id: string
  name: string
  imageUrl: string | null
  sortOrder: number
  decorTypes: SeedDecorType[]
}

export class CatalogError extends Error {
  constructor(readonly problems: string[]) {
    super(`主資料有 ${problems.length} 個問題：\n${problems.map(p => `  - ${p}`).join('\n')}`)
  }
}

/** 解析一或多個 YAML 檔（依傳入順序合併），並驗證 schema 無法表達的規則。有錯誤時一次列出全部。 */
export function parseCatalog(sources: { name: string, content: string }[]): SeedCategory[] {
  const errors: string[] = []
  const raw: z.infer<typeof CategoryYaml>[] = []

  for (const src of sources) {
    const parsed = CatalogFileYaml.safeParse(parse(src.content))
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push(`${src.name}: ${issue.path.join('.')}: ${issue.message}`)
      }
      continue
    }
    const colors = parsed.data.colors
    if (colors && colors.join() !== COLOR_CODES.join()) {
      errors.push(`${src.name}: colors 必須是 [${COLOR_CODES.join(', ')}]（顏色固定 8 種，順序即 id）`)
    }
    raw.push(...parsed.data.categories)
  }
  if (errors.length) throw new CatalogError(errors)

  // id 全域唯一：category、decorType、variant 共用命名空間
  const seen = new Map<string, string>()
  const claim = (id: string, where: string) => {
    const prev = seen.get(id)
    if (prev) errors.push(`id「${id}」重複：${prev} 與 ${where}`)
    else seen.set(id, where)
  }

  const result = raw.map((cat, ci): SeedCategory => {
    claim(cat.id, `category ${cat.id}`)
    const decorTypes = cat.types.map((t, ti): SeedDecorType => {
      claim(t.id, `decorType ${t.id}`)
      return {
        id: t.id,
        name: t.name ?? null,
        role: t.role,
        base: t.base ?? null,
        sortOrder: ti + 1,
        variants: t.variants.map((v, vi): SeedVariant => {
          claim(v.id, `variant ${v.id}`)
          return { id: v.id, name: v.name ?? null, color: v.color, imageUrl: v.image_url ?? null, sortOrder: vi + 1 }
        })
      }
    })

    const where = `category ${cat.id}`
    const normals = decorTypes.filter(t => t.role === 'normal')
    if (normals.length === 0) errors.push(`${where}: 至少需要一個 normal decorType`)
    if (normals.length >= 2) {
      for (const t of normals) {
        if (!t.name) errors.push(`${where}: 有兩個以上 normal 時每個都必須有 name（${t.id}）`)
      }
    }
    for (const t of decorTypes) {
      if (t.role === 'special') {
        if (!t.name) errors.push(`decorType ${t.id}: special 必須有 name`)
        if (!t.base) errors.push(`decorType ${t.id}: special 必須以 base 指定對應的 normal decorType`)
        else if (!normals.some(n => n.id === t.base)) {
          errors.push(`decorType ${t.id}: base「${t.base}」必須是同一個 category 的 normal decorType`)
        }
      } else if (t.base) {
        errors.push(`decorType ${t.id}: 只有 special 可以設定 base`)
      }
    }

    return { id: cat.id, name: cat.name, imageUrl: cat.image_url ?? null, sortOrder: ci + 1, decorTypes }
  })

  if (errors.length) throw new CatalogError(errors)
  return result
}

/** 讀取目錄下所有 *.yaml，依檔名排序後合併 */
export async function loadCatalog(dir: string): Promise<SeedCategory[]> {
  const files = (await readdir(dir)).filter(f => f.endsWith('.yaml')).sort()
  if (files.length === 0) throw new CatalogError([`${dir} 下沒有 *.yaml`])
  return parseCatalog(await Promise.all(files.map(async name => ({
    name,
    content: await readFile(join(dir, name), 'utf8')
  }))))
}
