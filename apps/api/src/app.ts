import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { HTTPException } from 'hono/http-exception'
import type { OpConflictResponse, SetProgressConflictResponse } from '@pikmin/shared'
import type { AppEnv } from './env'
import { authRoutes } from './routes/auth'
import { catalogRoutes } from './routes/catalog'
import { meRoutes } from './routes/me'
import {
  NotFoundError,
  OpConflictError,
  ProgressConflictError,
  UnprocessableError
} from './services/errors'

/**
 * 與執行環境無關的 Hono app。Workers 入口在 index.ts；
 * 搬到 Node 時改用 @hono/node-server 啟動同一個 app。
 */
export function createApp() {
  const app = new Hono<AppEnv>()

  app.use('/api/*', async (c, next) =>
    cors({ origin: c.env.WEB_ORIGIN, credentials: true })(c, next))

  app.onError((err, c) => {
    if (err instanceof HTTPException) return c.json({ error: err.message }, err.status)
    if (err instanceof NotFoundError) return c.json({ error: err.message }, 404)
    if (err instanceof UnprocessableError) return c.json({ error: err.message }, 422)
    if (err instanceof OpConflictError) {
      return c.json({ error: 'conflict', opId: err.opId, reason: 'insufficient' } satisfies OpConflictResponse, 409)
    }
    if (err instanceof ProgressConflictError) {
      return c.json({ error: 'conflict', current: err.current } satisfies SetProgressConflictResponse, 409)
    }
    console.error(err)
    return c.json({ error: 'Internal Server Error' }, 500)
  })

  const routes = app
    .route('/api/auth', authRoutes)
    .route('/api/catalog', catalogRoutes)
    .route('/api/me', meRoutes)

  return routes
}

export type AppType = ReturnType<typeof createApp>
