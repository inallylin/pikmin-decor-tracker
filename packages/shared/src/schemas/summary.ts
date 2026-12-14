import { z } from 'zod';
import { ProgressRowSchema, UnlockRowSchema } from './progress';
import { RevSchema, UnlockSourceSchema } from './common';

export const CategoryStatusSchema = z.object({
  categoryId: z.number().int(),
  complete: z.boolean(),
  unlocked: z.boolean(),
  unlockSource: UnlockSourceSchema.nullable(),
  completedNormalSubcategories: z.number().int(),
  totalNormalSubcategories: z.number().int(),
});
export type CategoryStatus = z.infer<typeof CategoryStatusSchema>;

export const SummaryResponseSchema = z.object({
  rev: RevSchema,
  categories: z.array(CategoryStatusSchema),
});
export type SummaryResponse = z.infer<typeof SummaryResponseSchema>;

/** 寫入類 API 的共同回應：新的 rev、受影響資料列、受影響大類別的最新狀態 */
export const WriteResponseSchema = z.object({
  rev: RevSchema,
  progress: z.array(ProgressRowSchema),
  unlocks: z.array(UnlockRowSchema),
  categories: z.array(CategoryStatusSchema),
});
export type WriteResponse = z.infer<typeof WriteResponseSchema>;
