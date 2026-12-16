import { Hono } from 'hono'
import { ExportFileSchema } from '@pikmin/shared'
import type { AppEnv } from '../env'
import { validate } from '../lib/validate'
import { requireSession } from '../middleware/session'

/**
 * 匯出 / 匯入 JSON（尚未實作）。掛在 /api 底下，
 * 所以 requireSession 放在個別路由上（用 .use 會套用到 /api/* 的所有路由）。
 */
export const transferRoutes = new Hono<AppEnv>()
  .get('/export', requireSession, (c) => c.json({ error: 'not_implemented' }, 501))
  .post('/import', requireSession, validate('json', ExportFileSchema), (c) =>
    c.json({ error: 'not_implemented' }, 501))
