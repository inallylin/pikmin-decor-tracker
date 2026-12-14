import { z } from 'zod'
import { COLOR_CODES } from '../colors'
import { ADVANCEABLE_STAGES, STAGES } from '../stages'

export const ColorCodeSchema = z.enum(COLOR_CODES)
export const StageSchema = z.enum(STAGES)
export const AdvanceableStageSchema = z.enum(ADVANCEABLE_STAGES)
export const SubcategoryRoleSchema = z.enum(['normal', 'special'])
export const UnlockSourceSchema = z.enum(['auto', 'manual'])
export type UnlockSource = z.infer<typeof UnlockSourceSchema>

export const IdSchema = z.coerce.number().int().positive()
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

export const ProgressKeyParamsSchema = z.object({
  subId: IdSchema,
  color: ColorCodeSchema
})

export const CategoryIdParamsSchema = z.object({
  categoryId: IdSchema
})
