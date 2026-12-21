import { z } from 'zod'
import { CatalogIdSchema, ColorCodeSchema, DateTimeSchema, PikminStatusSchema } from './common'

export const PIKMIN_NAME_MAX = 50
export const PIKMIN_LOCATION_MAX = 200
export const PIKMIN_REMARK_MAX = 1000

/**
 * 可由使用者編輯的欄位。PUT 為整筆取代：省略的欄位回到預設值。
 * variantId 有值時，後端以 variant 回寫 type、color（帶了不一致的值回 422）。
 * variantId 為空時，type 只能是該 category 的 normal 或 event type（遊戲中沒有稀有盆）；event type 不可為 sprout。
 */
export const PikminFieldsSchema = z.object({
  type: CatalogIdSchema.nullable().default(null),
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
  type: CatalogIdSchema.nullable(),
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

// ---------- batch 新增 ----------

export const BATCH_COUNT_MAX = 99
export const BATCH_ITEMS_MAX = 100
export const BATCH_TOTAL_MAX = 500

const BatchCountSchema = z.number().int().min(0).max(BATCH_COUNT_MAX)

/**
 * 一個 key `(categoryId, type, color, variantId)` 的目標數量（「我現在有幾隻」，不是差值）。
 * 伺服器以未刪除、未野放的 pikmin 計算目前數量，建立 `目標 − 目前` 隻（為負時當成 0）。
 */
export const BatchCreateItemSchema = z
  .object({
    categoryId: CatalogIdSchema,
    type: CatalogIdSchema.nullable(),
    color: ColorCodeSchema.nullable(),
    variantId: CatalogIdSchema.nullable(),
    pot: BatchCountSchema,
    sprout: BatchCountSchema,
    decor: BatchCountSchema
  })
  .refine(i => i.variantId !== null || i.decor === 0, {
    message: 'decor requires variantId',
    path: ['decor']
  })
export type BatchCreateItem = z.infer<typeof BatchCreateItemSchema>

/** POST /api/pikmins/batch */
export const BatchCreateBodySchema = z
  .object({
    items: z.array(BatchCreateItemSchema).min(1).max(BATCH_ITEMS_MAX)
  })
  .refine(b => b.items.reduce((sum, i) => sum + i.pot + i.sprout + i.decor, 0) <= BATCH_TOTAL_MAX, {
    message: `total count must not exceed ${BATCH_TOTAL_MAX}`,
    path: ['items']
  })
export type BatchCreateBody = z.infer<typeof BatchCreateBodySchema>

/** POST /api/pikmins/batch 的回應：pikmins 只含這次新建的；categories 含 items 涉及的每個 category */
export const BatchCreateResponseSchema = z.object({
  pikmins: z.array(PikminSchema),
  categories: z.array(z.object({
    id: CatalogIdSchema,
    locked: z.boolean()
  }))
})
export type BatchCreateResponse = z.infer<typeof BatchCreateResponseSchema>
