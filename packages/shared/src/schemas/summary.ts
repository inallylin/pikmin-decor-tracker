import { z } from 'zod'
import { ProgressRowSchema, UnlockRowSchema } from './progress'
import { CatalogIdSchema, RevSchema, UnlockSourceSchema } from './common'

export const CategoryStatusSchema = z.object({
  categoryId: CatalogIdSchema,
  complete: z.boolean(),
  unlocked: z.boolean(),
  unlockSource: UnlockSourceSchema.nullable(),
  completedNormalDecorTypes: z.number().int(),
  totalNormalDecorTypes: z.number().int()
})
export type CategoryStatus = z.infer<typeof CategoryStatusSchema>

export const SummaryResponseSchema = z.object({
  rev: RevSchema,
  categories: z.array(CategoryStatusSchema)
})
export type SummaryResponse = z.infer<typeof SummaryResponseSchema>

/** 寫入類 API 的共同回應：新的 rev、受影響資料列、受影響 category 的最新狀態 */
export const WriteResponseSchema = z.object({
  rev: RevSchema,
  progress: z.array(ProgressRowSchema),
  unlocks: z.array(UnlockRowSchema),
  categories: z.array(CategoryStatusSchema)
})
export type WriteResponse = z.infer<typeof WriteResponseSchema>
