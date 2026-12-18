import { z } from 'zod'
import { CatalogIdSchema, ColorCodeSchema } from './common'

export const CategoryVariantSchema = z.object({
  id: CatalogIdSchema,
  /** 分組 key（翻譯 key 的一部分），不細分時為 'default' */
  type: CatalogIdSchema,
  rare: z.boolean(),
  color: ColorCodeSchema,
  imageUrl: z.string().nullable()
})
export type CategoryVariant = z.infer<typeof CategoryVariantSchema>

export const CategorySchema = z.object({
  id: CatalogIdSchema,
  imageUrl: z.string().nullable(),
  /** 一般盆上能否看出 type（公園為 false）；決定 batch 新增可輸入的列 */
  potShowsType: z.boolean(),
  /** 使用者是否尚未解鎖（未登入時一律 true） */
  locked: z.boolean(),
  /** 依顯示順序；一律包含 rare variant，是否顯示由前端依 locked 決定 */
  variants: z.array(CategoryVariantSchema)
})
export type Category = z.infer<typeof CategorySchema>

/** GET /api/categories */
export const CategoriesResponseSchema = z.array(CategorySchema)
export type CategoriesResponse = z.infer<typeof CategoriesResponseSchema>
