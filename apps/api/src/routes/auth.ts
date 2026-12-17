import { and, eq, gt, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import {
  GoogleLoginBodySchema,
  RefreshTokenBodySchema,
  type AccessTokenResponse,
  type LoginResponse
} from '@pikmin/shared'
import { exchangeCode } from '../auth/google'
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_IDLE_DAYS,
  generateRefreshToken,
  hashRefreshToken,
  signAccessToken
} from '../auth/tokens'
import { createHttpDb } from '../db/client'
import { refreshTokens } from '../db/schema'
import type { AppEnv } from '../env'
import { validate } from '../lib/validate'

const unauthorized = () => new HTTPException(401, { message: 'Unauthorized' })

// TODO: 加速率限制
export const authRoutes = new Hono<AppEnv>()
  /** 前端以 PKCE 取得授權碼後呼叫：建立或更新使用者、建立 refresh token */
  .post('/google', validate('json', GoogleLoginBodySchema), async (c) => {
    let identity
    try {
      identity = await exchangeCode(c.env, c.req.valid('json'))
    } catch (err) {
      if (err instanceof HTTPException) throw err
      console.error('Google login failed', err)
      throw unauthorized()
    }

    // 建立或更新使用者並建立 refresh token：單一 SQL，一次往返
    const refreshToken = generateRefreshToken()
    const tokenId = await hashRefreshToken(refreshToken)
    const db = createHttpDb(c.env.DATABASE_URL)
    const result = await db.execute<{ user_id: string }>(sql`
      WITH u AS (
        INSERT INTO users (google_sub, email, display_name)
        VALUES (${identity.sub}, ${identity.email}, ${identity.name})
        ON CONFLICT (google_sub) DO UPDATE
          SET email = EXCLUDED.email, display_name = EXCLUDED.display_name
        RETURNING id
      )
      INSERT INTO refresh_tokens (id, user_id)
      SELECT ${tokenId}, u.id FROM u
      RETURNING user_id
    `)
    const userId = result.rows[0]!.user_id

    return c.json({
      accessToken: await signAccessToken(c.env.JWT_SECRET, userId),
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshToken
    } satisfies LoginResponse)
  })

  /** 換發 access token；refresh token 不輪替，只更新 last_used_at */
  .post('/refresh', validate('json', RefreshTokenBodySchema), async (c) => {
    const tokenId = await hashRefreshToken(c.req.valid('json').refreshToken)
    const db = createHttpDb(c.env.DATABASE_URL)
    const [row] = await db
      .update(refreshTokens)
      .set({ lastUsedAt: sql`now()` })
      .where(and(
        eq(refreshTokens.id, tokenId),
        gt(refreshTokens.lastUsedAt, sql`now() - make_interval(days => ${REFRESH_TOKEN_IDLE_DAYS})`)
      ))
      .returning({ userId: refreshTokens.userId })
    if (!row) {
      // 不存在（已撤銷）或閒置過期：過期的順便刪除
      await db.delete(refreshTokens).where(eq(refreshTokens.id, tokenId))
      throw unauthorized()
    }
    return c.json({
      accessToken: await signAccessToken(c.env.JWT_SECRET, row.userId),
      expiresIn: ACCESS_TOKEN_TTL_SECONDS
    } satisfies AccessTokenResponse)
  })

  /** 登出：刪除該 refresh token（不存在也回 204）；已簽出的 access token 到期後失效 */
  .post('/logout', validate('json', RefreshTokenBodySchema), async (c) => {
    const tokenId = await hashRefreshToken(c.req.valid('json').refreshToken)
    const db = createHttpDb(c.env.DATABASE_URL)
    await db.delete(refreshTokens).where(eq(refreshTokens.id, tokenId))
    return c.body(null, 204)
  })
