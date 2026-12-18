import { Hono } from 'hono'
import {
  BatchCreateBodySchema,
  CreatePikminBodySchema,
  PikminIdParamsSchema,
  UpdatePikminBodySchema
} from '@pikmin/shared'
import { createHttpDb, withPoolDb } from '../db/client'
import type { AppEnv } from '../env'
import { validate } from '../lib/validate'
import { requireAuth } from '../middleware/auth'
import { createPikmin, createPikminsBatch, deletePikmin, listPikmins, updatePikmin } from '../services/pikmins'

// TODO: 寫入類 API 加速率限制
export const pikminsRoutes = new Hono<AppEnv>()
  .use(requireAuth)

  // 列表：全部未刪除
  .get('/', async (c) => c.json(await listPikmins(createHttpDb(c.env.DATABASE_URL), c.get('userId'))))

  // 建立：201；id 已存在（含已刪除）回 409 id_conflict
  .post('/', validate('json', CreatePikminBodySchema), async (c) => {
    const body = c.req.valid('json')
    const response = await withPoolDb(c.env.DATABASE_URL, db =>
      db.transaction(tx => createPikmin(tx, c.get('userId'), body)))
    return c.json(response, 201)
  })

  // batch 新增：送目標數量，伺服器建立差額（重送安全）；201
  .post('/batch', validate('json', BatchCreateBodySchema), async (c) => {
    const body = c.req.valid('json')
    const response = await withPoolDb(c.env.DATABASE_URL, db =>
      db.transaction(tx => createPikminsBatch(tx, c.get('userId'), body)))
    return c.json(response, 201)
  })

  // 更新：整筆取代，categoryId 不可修改
  .put('/:id', validate('param', PikminIdParamsSchema), validate('json', UpdatePikminBodySchema), async (c) => {
    const { id } = c.req.valid('param')
    const body = c.req.valid('json')
    const response = await withPoolDb(c.env.DATABASE_URL, db =>
      db.transaction(tx => updatePikmin(tx, c.get('userId'), id, body)))
    return c.json(response)
  })

  // 刪除：軟刪除，已刪除時回 404
  .delete('/:id', validate('param', PikminIdParamsSchema), async (c) => {
    const { id } = c.req.valid('param')
    const response = await withPoolDb(c.env.DATABASE_URL, db =>
      db.transaction(tx => deletePikmin(tx, c.get('userId'), id)))
    return c.json(response)
  })
