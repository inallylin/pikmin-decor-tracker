import { zValidator } from '@hono/zod-validator'
import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import {
  CategoryIdParamsSchema,
  ExportFileSchema,
  OpsRequestSchema,
  ProgressKeyParamsSchema,
  ProgressQuerySchema,
  SetProgressBodySchema,
  type MeResponse
} from '@pikmin/shared'
import { createHttpDb, withPoolDb } from '../db/client'
import { users } from '../db/schema'
import type { AppEnv } from '../env'
import { requireSession } from '../middleware/session'
import { applyOps, getProgress, getSummary, setProgress, setUnlock } from '../services/progress'

const notImplemented = { error: 'Not implemented' } as const

// TODO: 寫入類 API 加速率限制
export const meRoutes = new Hono<AppEnv>()
  .use(requireSession)

  // 目前登入的使用者
  .get('/', async (c) => {
    const db = createHttpDb(c.env.DATABASE_URL)
    const [user] = await db
      .select({ id: users.id, email: users.email, displayName: users.displayName })
      .from(users)
      .where(eq(users.id, c.get('userId')))
    if (!user) return c.json({ error: 'Not signed in' }, 401)
    return c.json(user satisfies MeResponse)
  })

  // 我的進度（全部或增量），同時回傳 user_progress 與 user_unlocks 的變動
  .get('/progress', zValidator('query', ProgressQuerySchema), async (c) => {
    const { since } = c.req.valid('query')
    return c.json(await getProgress(createHttpDb(c.env.DATABASE_URL), c.get('userId'), since))
  })

  // 完成度與解鎖狀態
  .get('/summary', async (c) =>
    c.json(await getSummary(createHttpDb(c.env.DATABASE_URL), c.get('userId'))))

  // 批次增減與推進（冪等）：ops 與 applied_ops 寫入、解鎖檢查在同一個交易內
  .post('/ops', zValidator('json', OpsRequestSchema), async (c) => {
    const { ops } = c.req.valid('json')
    const result = await withPoolDb(c.env.DATABASE_URL, db =>
      db.transaction(tx => applyOps(tx, c.get('userId'), ops)))
    return c.json(result)
  })

  // 直接設定數值（樂觀鎖，不一致回 409）
  .put(
    '/progress/:subId/:color',
    zValidator('param', ProgressKeyParamsSchema),
    zValidator('json', SetProgressBodySchema),
    async (c) => {
      const { subId, color } = c.req.valid('param')
      const { expected, value } = c.req.valid('json')
      const result = await withPoolDb(c.env.DATABASE_URL, db =>
        db.transaction(tx =>
          setProgress(tx, c.get('userId'), { subcategoryId: subId, color }, expected, value)))
      return c.json(result)
    }
  )

  // 手動解鎖 / 取消解鎖（軟刪除）
  .put('/unlocks/:categoryId', zValidator('param', CategoryIdParamsSchema), async (c) => {
    const { categoryId } = c.req.valid('param')
    const result = await withPoolDb(c.env.DATABASE_URL, db =>
      db.transaction(tx => setUnlock(tx, c.get('userId'), categoryId, true)))
    return c.json(result)
  })
  .delete('/unlocks/:categoryId', zValidator('param', CategoryIdParamsSchema), async (c) => {
    const { categoryId } = c.req.valid('param')
    const result = await withPoolDb(c.env.DATABASE_URL, db =>
      db.transaction(tx => setUnlock(tx, c.get('userId'), categoryId, false)))
    return c.json(result)
  })

  // 匯出 / 匯入 JSON
  .get('/export', (c) => c.json(notImplemented, 501))
  .post('/import', zValidator('json', ExportFileSchema), (c) => c.json(notImplemented, 501))

  // 帳號刪除（連同所有進度，靠 ON DELETE CASCADE）
  .delete('/', (c) => c.json(notImplemented, 501))
