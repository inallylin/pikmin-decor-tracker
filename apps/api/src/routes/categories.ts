import { Hono } from 'hono'
import { createHttpDb } from '../db/client'
import type { AppEnv } from '../env'
import { findSessionUserId } from '../middleware/session'
import { getCategories } from '../services/categories'

/** 不需要登入：未登入時全部 locked */
export const categoriesRoutes = new Hono<AppEnv>().get('/', async (c) => {
  const userId = await findSessionUserId(c)
  const { etag, body } = await getCategories(createHttpDb(c.env.DATABASE_URL), userId)
  c.header('ETag', etag)
  // 每次都向伺服器確認（回應因使用者而異，不可被共用快取）
  c.header('Cache-Control', 'private, no-cache')
  if (c.req.header('If-None-Match') === etag) return c.body(null, 304)
  return c.json(body())
})
