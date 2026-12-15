import { z } from 'zod'
import { CatalogIdSchema, CountsSchema, UnlockSourceSchema } from './common'

/**
 * 匯出格式以主資料 id 識別（所有環境一致），
 * 換資料庫或重建後仍可匯入。
 */
export const ExportFileSchema = z.object({
  format: z.literal('pikmin-decor-tracker'),
  version: z.literal(2),
  exportedAt: z.iso.datetime({ offset: true }),
  progress: z.array(CountsSchema.extend({ variant: CatalogIdSchema })),
  unlocks: z.array(
    z.object({
      category: CatalogIdSchema,
      source: UnlockSourceSchema
    })
  )
})
export type ExportFile = z.infer<typeof ExportFileSchema>
