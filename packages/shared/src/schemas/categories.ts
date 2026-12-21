import { z } from 'zod'
import { VARIANT_KINDS } from '../kinds'
import { CatalogIdSchema, ColorCodeSchema } from './common'

export const CategoryVariantSchema = z.object({
  id: CatalogIdSchema,
  /** 分組 key（官方名稱，翻譯 key 的一部分） */
  type: CatalogIdSchema,
  kind: z.enum(VARIANT_KINDS),
  color: ColorCodeSchema,
  imageUrl: z.string().nullable()
})
export type CategoryVariant = z.infer<typeof CategoryVariantSchema>

export const CategorySchema = z.object({
  id: CatalogIdSchema,
  imageUrl: z.string().nullable(),
  /** 一般盆上能否看出 type（公園、神社為 false）；決定 batch 新增可輸入的列 */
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
