import { z } from 'zod'
import { CatalogIdSchema, ColorCodeSchema, DateTimeSchema, PikminStatusSchema } from './common'
import { PIKMIN_LOCATION_MAX, PIKMIN_NAME_MAX, PIKMIN_REMARK_MAX } from './pikmin'

/**
 * 匯出格式以主資料 id 識別（所有環境一致），
 * 換資料庫或重建後仍可匯入。解鎖狀態不匯出，匯入後依 pikmin 重新判定。
 */
export const ExportFileSchema = z.object({
  format: z.literal('pikmin-decor-tracker'),
  version: z.literal(4),
  exportedAt: DateTimeSchema,
  pikmins: z.array(
    z.object({
      id: z.uuid(),
      category: CatalogIdSchema,
      type: CatalogIdSchema.nullable(),
      variant: CatalogIdSchema.nullable(),
      color: ColorCodeSchema.nullable(),
      status: PikminStatusSchema,
      name: z.string().max(PIKMIN_NAME_MAX),
      location: z.string().max(PIKMIN_LOCATION_MAX),
      remark: z.string().max(PIKMIN_REMARK_MAX),
      foundAt: DateTimeSchema,
      releasedAt: DateTimeSchema.nullable()
    })
  )
})
export type ExportFile = z.infer<typeof ExportFileSchema>
