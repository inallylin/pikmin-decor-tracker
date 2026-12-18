import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { HTTPException } from 'hono/http-exception'
import type { ConflictError } from '@pikmin/shared'
import type { AppEnv } from './env'
import { authRoutes } from './routes/auth'
import { categoriesRoutes } from './routes/categories'
import { meRoutes } from './routes/me'
import { pikminsRoutes } from './routes/pikmins'
import { transferRoutes } from './routes/transfer'
import {
  CategoryLockedError,
  IdConflictError,
  InvalidRequestError,
  NotFoundError,
  RarePikminsExistError,
  UnprocessableError
} from './services/errors'

const conflict = (body: ConflictError) => body

/**
 * 與執行環境無關的 Hono app。Workers 入口在 index.ts；
 * 搬到 Node 時改用 @hono/node-server 啟動同一個 app。
 */
export const createApp = () => {
  const app = new Hono<AppEnv>()

  // 不使用 cookie，不需 credentials；ETag 需公開，前端跨網域時才讀得到
  app.use('/api/*', async (c, next) =>
    cors({
      origin: c.env.WEB_ORIGIN,
      allowHeaders: ['Authorization', 'Content-Type', 'If-None-Match'],
      exposeHeaders: ['ETag']
    })(c, next))

  // 錯誤回應一律為 { error: '<代碼>', ... }，代碼見 CLAUDE.md「API」
  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      if (err.status === 401) return c.json({ error: 'unauthorized' }, 401)
      return c.json({ error: 'http_error', message: err.message }, err.status)
    }
    if (err instanceof InvalidRequestError) return c.json({ error: 'invalid_request', message: err.message }, 400)
    if (err instanceof NotFoundError) return c.json({ error: 'not_found', message: err.message }, 404)
    if (err instanceof UnprocessableError) return c.json({ error: 'unprocessable', message: err.message }, 422)
    if (err instanceof IdConflictError) return c.json(conflict({ error: 'id_conflict', message: err.message }), 409)
    if (err instanceof RarePikminsExistError) {
      return c.json(conflict({ error: 'rare_pikmins_exist', categoryId: err.categoryId, pikminIds: err.pikminIds }), 409)
    }
    if (err instanceof CategoryLockedError) {
      return c.json(conflict({ error: 'category_locked', categoryId: err.categoryId }), 409)
    }
    console.error(err)
    return c.json({ error: 'internal_error' }, 500)
  })

  app.notFound(c => c.json({ error: 'not_found' }, 404))

  const routes = app
    .route('/api/auth', authRoutes)
    .route('/api/me', meRoutes)
    .route('/api/categories', categoriesRoutes)
    .route('/api/pikmins', pikminsRoutes)
    .route('/api', transferRoutes)

  return routes
}

export type AppType = ReturnType<typeof createApp>
