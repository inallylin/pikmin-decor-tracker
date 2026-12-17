import { z } from 'zod'

/** GET /api/me：目前登入的使用者 */
export const MeResponseSchema = z.object({
  id: z.uuid(),
  email: z.string().nullable(),
  displayName: z.string().nullable()
})
export type MeResponse = z.infer<typeof MeResponseSchema>
