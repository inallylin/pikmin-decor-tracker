import { z } from 'zod';
import {
  ColorCodeSchema,
  CountsSchema,
  RevSchema,
  UnlockSourceSchema,
} from './common';

export const ProgressQuerySchema = z.object({
  /** 省略時回傳全部進度 */
  since: z.coerce.number().int().min(0).optional(),
});

export const ProgressRowSchema = CountsSchema.extend({
  subcategoryId: z.number().int(),
  color: ColorCodeSchema,
  rev: RevSchema,
});
export type ProgressRow = z.infer<typeof ProgressRowSchema>;

export const UnlockRowSchema = z.object({
  categoryId: z.number().int(),
  source: UnlockSourceSchema,
  revoked: z.boolean(),
  unlockedAt: z.iso.datetime({ offset: true }),
  rev: RevSchema,
});
export type UnlockRow = z.infer<typeof UnlockRowSchema>;

export const ProgressResponseSchema = z.object({
  rev: RevSchema,
  /** true 表示全量（未帶 since），前端應整份取代本地資料 */
  full: z.boolean(),
  progress: z.array(ProgressRowSchema),
  unlocks: z.array(UnlockRowSchema),
});
export type ProgressResponse = z.infer<typeof ProgressResponseSchema>;

/** PUT /api/me/progress/:subId/:color：樂觀鎖，expected 與目前值不一致回 409 */
export const SetProgressBodySchema = z.object({
  expected: CountsSchema,
  value: CountsSchema,
});
export type SetProgressBody = z.infer<typeof SetProgressBodySchema>;
