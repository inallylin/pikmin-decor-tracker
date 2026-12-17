import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import { HTTPException } from 'hono/http-exception'
import { verifyAccessToken } from '../auth/tokens'
import type { AppEnv } from '../env'

const unauthorized = () => new HTTPException(401, { message: 'Unauthorized' })

/**
 * 從 `Authorization: Bearer <accessToken>` 取得 userId。
 * 沒有帶 header 時回傳 null；有帶但無效或過期時丟 401（前端換發後重送）。
 */
export const findUserId = async (c: Context<AppEnv>): Promise<string | null> => {
  const header = c.req.header('Authorization')
  if (!header) return null
  const match = /^Bearer (\S+)$/.exec(header)
  if (!match) throw unauthorized()
  const userId = await verifyAccessToken(c.env.JWT_SECRET, match[1]!)
  if (!userId) throw unauthorized()
  return userId
}

/** 必須登入：把 userId 放進 context；之後一律用 c.get('userId') */
export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const userId = await findUserId(c)
  if (!userId) throw unauthorized()
  c.set('userId', userId)
  await next()
})
