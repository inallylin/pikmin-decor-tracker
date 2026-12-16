import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import type { MeResponse } from '@pikmin/shared'
import { createHttpDb } from '../db/client'
import { users } from '../db/schema'
import type { AppEnv } from '../env'
import { requireSession } from '../middleware/session'

/** 只代表帳號本身；使用者的資料放在各自的資源路徑（/api/pikmins 等） */
export const meRoutes = new Hono<AppEnv>()
  .use(requireSession)

  // 目前登入的使用者
  .get('/', async (c) => {
    const db = createHttpDb(c.env.DATABASE_URL)
    const [user] = await db
      .select({ id: users.id, email: users.email, displayName: users.displayName })
      .from(users)
      .where(eq(users.id, c.get('userId')))
    if (!user) return c.json({ error: 'unauthorized' }, 401)
    return c.json(user satisfies MeResponse)
  })

  // 帳號刪除（連同所有資料，靠 ON DELETE CASCADE）
  .delete('/', (c) => c.json({ error: 'not_implemented' }, 501))
