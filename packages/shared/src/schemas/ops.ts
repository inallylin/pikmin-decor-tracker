import { z } from 'zod'
import {
  AdvanceableStageSchema,
  ColorCodeSchema,
  CountsSchema,
  MAX_COUNT,
  StageSchema
} from './common'

const OpBase = z.object({
  /** 前端產生的 UUID，伺服器以 applied_ops 去重 */
  opId: z.uuid(),
  subcategoryId: z.number().int().positive(),
  color: ColorCodeSchema
})

/** 增減某一階段的數量 */
export const AdjustOpSchema = OpBase.extend({
  type: z.literal('adjust'),
  stage: StageSchema,
  delta: z
    .number()
    .int()
    .min(-MAX_COUNT)
    .max(MAX_COUNT)
    .refine((n) => n !== 0, 'delta 不可為 0')
})

/** 推進：from 減一、下一階段加一（pot → sprout、sprout → decor） */
export const AdvanceOpSchema = OpBase.extend({
  type: z.literal('advance'),
  from: AdvanceableStageSchema
})

export const OpSchema = z.discriminatedUnion('type', [AdjustOpSchema, AdvanceOpSchema])
export type Op = z.infer<typeof OpSchema>

export const MAX_OPS_PER_BATCH = 100

export const OpsRequestSchema = z.object({
  ops: z.array(OpSchema).min(1).max(MAX_OPS_PER_BATCH)
})
export type OpsRequest = z.infer<typeof OpsRequestSchema>

/**
 * POST /api/me/ops 的 409：某個操作無法套用（數量不足），整批回滾。
 * 前端應丟棄該 opId 後重送其餘操作。
 */
export const OpConflictResponseSchema = z.object({
  error: z.literal('conflict'),
  opId: z.uuid(),
  reason: z.literal('insufficient')
})
export type OpConflictResponse = z.infer<typeof OpConflictResponseSchema>

/** PUT /api/me/progress/:subId/:color 的 409：expected 與目前值不一致，附上目前值 */
export const SetProgressConflictResponseSchema = z.object({
  error: z.literal('conflict'),
  current: CountsSchema
})
export type SetProgressConflictResponse = z.infer<typeof SetProgressConflictResponseSchema>
