import { z } from 'zod'

/** GET /api/me：目前登入的使用者 */
export const MeResponseSchema = z.object({
  /** 用來區隔同一瀏覽器上不同使用者的本機資料（離線佇列、快照） */
  id: z.uuid(),
  email: z.string().nullable(),
  displayName: z.string().nullable()
})
export type MeResponse = z.infer<typeof MeResponseSchema>
