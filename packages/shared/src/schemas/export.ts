import { z } from 'zod';
import { ColorCodeSchema, CountsSchema, UnlockSourceSchema } from './common';

/**
 * 匯出格式以 slug 識別主資料，不依賴資料庫 id，
 * 換資料庫或重建主資料後仍可匯入。
 */
export const ExportFileSchema = z.object({
  format: z.literal('pikmin-decor-tracker'),
  version: z.literal(1),
  exportedAt: z.iso.datetime({ offset: true }),
  progress: z.array(
    CountsSchema.extend({
      category: z.string(),
      subcategory: z.string(),
      color: ColorCodeSchema,
    }),
  ),
  unlocks: z.array(
    z.object({
      category: z.string(),
      source: UnlockSourceSchema,
    }),
  ),
});
export type ExportFile = z.infer<typeof ExportFileSchema>;
