import { z } from 'zod'
import { CatalogIdSchema, ColorCodeSchema, DecorTypeRoleSchema } from './common'

export const CatalogVariantSchema = z.object({
  id: CatalogIdSchema,
  /** 短文字，不檢查 */
  name: z.string().nullable(),
  color: ColorCodeSchema,
  imageUrl: z.string().nullable(),
  sortOrder: z.number().int()
})
export type CatalogVariant = z.infer<typeof CatalogVariantSchema>

export const CatalogDecorTypeSchema = z.object({
  id: CatalogIdSchema,
  /** category 只有一個 normal decorType 時可為 null */
  name: z.string().nullable(),
  role: DecorTypeRoleSchema,
  /** special 指向對應的 normal decorType */
  baseDecorTypeId: CatalogIdSchema.nullable(),
  sortOrder: z.number().int(),
  variants: z.array(CatalogVariantSchema)
})
export type CatalogDecorType = z.infer<typeof CatalogDecorTypeSchema>

export const CatalogCategorySchema = z.object({
  id: CatalogIdSchema,
  name: z.string(),
  imageUrl: z.string().nullable(),
  sortOrder: z.number().int(),
  decorTypes: z.array(CatalogDecorTypeSchema)
})
export type CatalogCategory = z.infer<typeof CatalogCategorySchema>

export const CatalogSchema = z.object({
  version: z.number().int(),
  categories: z.array(CatalogCategorySchema)
})
export type Catalog = z.infer<typeof CatalogSchema>
