import { z } from 'zod'
import { CatalogIdSchema, ColorCodeSchema, DateTimeSchema, PikminStatusSchema } from './common'

export const PIKMIN_NAME_MAX = 50
export const PIKMIN_LOCATION_MAX = 200
export const PIKMIN_REMARK_MAX = 1000

/**
 * 可由使用者編輯的欄位。PUT 為整筆取代：省略的欄位回到預設值。
 * variantId 有值時，後端以 variant 回寫 color（帶了不一致的 color 回 422）。
 */
export const PikminFieldsSchema = z.object({
  color: ColorCodeSchema.nullable().default(null),
  variantId: CatalogIdSchema.nullable().default(null),
  status: PikminStatusSchema,
  name: z.string().max(PIKMIN_NAME_MAX).default(''),
  location: z.string().max(PIKMIN_LOCATION_MAX).default(''),
  remark: z.string().max(PIKMIN_REMARK_MAX).default(''),
  foundAt: DateTimeSchema,
  releasedAt: DateTimeSchema.nullable().default(null)
})
export type PikminFields = z.infer<typeof PikminFieldsSchema>

/** POST /api/pikmins：id 由前端產生 */
export const CreatePikminBodySchema = PikminFieldsSchema.extend({
  id: z.uuid(),
  categoryId: CatalogIdSchema
})
export type CreatePikminBody = z.infer<typeof CreatePikminBodySchema>

/** PUT /api/pikmins/:id：categoryId 不可修改，可省略；帶了就必須與原本相同 */
export const UpdatePikminBodySchema = PikminFieldsSchema.extend({
  categoryId: CatalogIdSchema.optional()
})
export type UpdatePikminBody = z.infer<typeof UpdatePikminBodySchema>

export const PikminIdParamsSchema = z.object({ id: z.uuid() })

export const PikminSchema = z.object({
  id: z.uuid(),
  categoryId: CatalogIdSchema,
  color: ColorCodeSchema.nullable(),
  variantId: CatalogIdSchema.nullable(),
  status: PikminStatusSchema,
  name: z.string(),
  location: z.string(),
  remark: z.string(),
  photoKey: z.string().nullable(),
  foundAt: DateTimeSchema,
  releasedAt: DateTimeSchema.nullable(),
  createdAt: DateTimeSchema,
  updatedAt: DateTimeSchema,
  /** 有值 = 已刪除（只出現在 DELETE 的回應） */
  deletedAt: DateTimeSchema.nullable()
})
export type Pikmin = z.infer<typeof PikminSchema>

/** GET /api/pikmins：全部未刪除的 pikmin */
export const PikminsResponseSchema = z.object({
  pikmins: z.array(PikminSchema)
})
export type PikminsResponse = z.infer<typeof PikminsResponseSchema>

/** POST / PUT / DELETE /api/pikmins 的回應 */
export const PikminWriteResponseSchema = z.object({
  pikmin: PikminSchema,
  category: z.object({
    id: CatalogIdSchema,
    locked: z.boolean()
  })
})
export type PikminWriteResponse = z.infer<typeof PikminWriteResponseSchema>
