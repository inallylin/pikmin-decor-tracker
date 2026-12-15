import { z } from 'zod'
import { COLOR_CODES } from '../colors'
import { ADVANCEABLE_STAGES, STAGES } from '../stages'

export const ColorCodeSchema = z.enum(COLOR_CODES)
export const StageSchema = z.enum(STAGES)
export const AdvanceableStageSchema = z.enum(ADVANCEABLE_STAGES)
export const DecorTypeRoleSchema = z.enum(['normal', 'special'])
export type DecorTypeRole = z.infer<typeof DecorTypeRoleSchema>
export const UnlockSourceSchema = z.enum(['auto', 'manual'])
export type UnlockSource = z.infer<typeof UnlockSourceSchema>

/**
 * 主資料 id（category、decorType、variant 共用命名空間）：seed 中手動指定，
 * 只能使用小寫英數字與連字號，一經使用永久不變。
 */
export const CATALOG_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const CATALOG_ID_MAX_LENGTH = 64
export const CatalogIdSchema = z.string().max(CATALOG_ID_MAX_LENGTH).regex(CATALOG_ID_PATTERN)
/** 單一數量上限，避免溢位（資料庫為 INT） */
export const MAX_COUNT = 99_999
export const CountSchema = z.number().int().min(0).max(MAX_COUNT)
/** rev 以字串以外的 number 傳遞；BIGINT 在可預見的範圍內不會超過 2^53 */
export const RevSchema = z.number().int().min(0)

export const CountsSchema = z.object({
  pot: CountSchema,
  sprout: CountSchema,
  decor: CountSchema
})
export type Counts = z.infer<typeof CountsSchema>

export const VariantIdParamsSchema = z.object({
  variantId: CatalogIdSchema
})

export const CategoryIdParamsSchema = z.object({
  categoryId: CatalogIdSchema
})
