import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parse } from 'yaml'
import { z } from 'zod'
import {
  CATALOG_ID_MAX_LENGTH,
  CatalogIdSchema,
  COLOR_CODES,
  ColorCodeSchema,
  VARIANT_KINDS,
  type ColorCode,
  type VariantKind
} from '@pikmin/shared'

/** 沒有圖片時寫 ~（YAML 的 null）或省略 */
const ImageUrlSchema = z
  .url({ protocol: /^https$/, error: 'image_url 必須是 https:// 開頭的網址（沒有圖片時寫 ~）' })
  .nullable()

const VariantYaml = z.strictObject({
  color: ColorCodeSchema,
  image_url: ImageUrlSchema.optional()
})

const TypeYaml = z.strictObject({
  /** 分組 key（官方名稱），也是 variant id 與翻譯 key 的一部分 */
  type: CatalogIdSchema,
  /** normal / rare / event，同一個 type 內的 variant 一致 */
  kind: z.enum(VARIANT_KINDS),
  variants: z.array(VariantYaml).min(1, '每個 type 至少要有一個 variant')
})

const CategoryYaml = z.strictObject({
  id: CatalogIdSchema,
  image_url: ImageUrlSchema.optional(),
  /** 一般盆上能否看出 type；省略為 true */
  pot_shows_type: z.boolean().optional(),
  types: z.array(TypeYaml).min(1, '每個 category 至少要有一個 type')
})

const CatalogFileYaml = z.strictObject({
  /** 固定的顏色清單，只用於驗證 */
  colors: z.array(ColorCodeSchema).optional(),
  categories: z.array(CategoryYaml)
})

export interface SeedVariant {
  id: string
  type: string
  kind: VariantKind
  color: ColorCode
  imageUrl: string | null
  sortOrder: number
}

export interface SeedCategory {
  id: string
  imageUrl: string | null
  potShowsType: boolean
  sortOrder: number
  variants: SeedVariant[]
}

export class CatalogError extends Error {
  constructor(readonly problems: string[]) {
    super(`主資料有 ${problems.length} 個問題：\n${problems.map(p => `  - ${p}`).join('\n')}`)
  }
}

/**
 * variant id：{categoryId}-{type}-{color}；同一個 type 內同色多款時，第二款起加 -2、-3。
 * 第一款不加序號，日後在最後追加同色款時既有的 id 不變。
 */
export const variantIds = (categoryId: string, type: string, colors: readonly ColorCode[]): string[] => {
  const seen = new Map<ColorCode, number>()
  return colors.map((color) => {
    const n = (seen.get(color) ?? 0) + 1
    seen.set(color, n)
    const base = `${categoryId}-${type}-${color}`
    return n === 1 ? base : `${base}-${n}`
  })
}

/** 解析一或多個 YAML 檔（依傳入順序合併），並驗證 schema 無法表達的規則。有錯誤時一次列出全部。 */
export const parseCatalog = (sources: { name: string, content: string }[]): SeedCategory[] => {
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

  // id 全域唯一：category、variant 共用命名空間（例如 category「forest-acorn-red」會與 variant 撞名）
  const seen = new Map<string, string>()
  const claim = (id: string, where: string) => {
    const prev = seen.get(id)
    if (prev) errors.push(`id「${id}」重複：${prev} 與 ${where}`)
    else seen.set(id, where)
  }

  const result = raw.map((cat, ci): SeedCategory => {
    claim(cat.id, `category ${cat.id}`)
    const types = new Set<string>()
    const variants: SeedVariant[] = []
    for (const t of cat.types) {
      if (types.has(t.type)) errors.push(`category ${cat.id}: type「${t.type}」重複`)
      types.add(t.type)
      const ids = variantIds(cat.id, t.type, t.variants.map(v => v.color))
      t.variants.forEach((v, i) => {
        const id = ids[i]!
        if (!CatalogIdSchema.safeParse(id).success) {
          errors.push(`variant ${id}: 組成的 id 超過 ${CATALOG_ID_MAX_LENGTH} 字`)
        }
        claim(id, `category ${cat.id} 的 variant ${id}`)
        variants.push({
          id,
          type: t.type,
          kind: t.kind,
          color: v.color,
          imageUrl: v.image_url ?? null,
          sortOrder: variants.length + 1
        })
      })
    }
    if (!variants.some(v => v.kind === 'normal')) errors.push(`category ${cat.id}: 至少需要一個 normal 的 type`)
    return {
      id: cat.id,
      imageUrl: cat.image_url ?? null,
      potShowsType: cat.pot_shows_type ?? true,
      sortOrder: ci + 1,
      variants
    }
  })

  if (errors.length) throw new CatalogError(errors)
  return result
}

/** 讀取目錄下所有 *.yaml，依檔名排序後合併 */
export const loadCatalog = async (dir: string): Promise<SeedCategory[]> => {
  const files = (await readdir(dir)).filter(f => f.endsWith('.yaml')).sort()
  if (files.length === 0) throw new CatalogError([`${dir} 下沒有 *.yaml`])
  return parseCatalog(await Promise.all(files.map(async name => ({
    name,
    content: await readFile(join(dir, name), 'utf8')
  }))))
}
