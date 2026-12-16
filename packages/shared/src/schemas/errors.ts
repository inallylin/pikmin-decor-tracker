import { z } from 'zod'
import { CatalogIdSchema } from './common'

/** 409：POST 的 pikmin id 已存在（含已刪除的）。前端重送時收到代表上次已成功，應重新取得列表 */
export const IdConflictErrorSchema = z.object({
  error: z.literal('id_conflict'),
  message: z.string()
})

/** 409：寫入會造成鎖回，但該 category 還有 rare pikmin（需先移除才能操作） */
export const RarePikminsExistErrorSchema = z.object({
  error: z.literal('rare_pikmins_exist'),
  categoryId: CatalogIdSchema,
  pikminIds: z.array(z.uuid())
})

/** 409：category 未解鎖時寫入 rare pikmin */
export const CategoryLockedErrorSchema = z.object({
  error: z.literal('category_locked'),
  categoryId: CatalogIdSchema
})

export const ConflictErrorSchema = z.discriminatedUnion('error', [
  IdConflictErrorSchema,
  RarePikminsExistErrorSchema,
  CategoryLockedErrorSchema
])
export type ConflictError = z.infer<typeof ConflictErrorSchema>
