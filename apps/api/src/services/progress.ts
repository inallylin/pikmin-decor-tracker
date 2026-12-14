import { sql, type SQL } from 'drizzle-orm'
import {
  colorCodeOf,
  colorIdOf,
  nextStage,
  type CategoryStatus,
  type ColorCode,
  type Counts,
  type Op,
  type ProgressResponse,
  type ProgressRow,
  type Stage,
  type SummaryResponse,
  type UnlockRow,
  type WriteResponse
} from '@pikmin/shared'
import type { HttpDb, PoolDb } from '../db/client'
import { NotFoundError, OpConflictError, ProgressConflictError, UnprocessableError } from './errors'

/** HTTP driver 與 Pool 交易都能執行的最小介面 */
interface Executor {
  execute: (query: SQL) => PromiseLike<{ rows: unknown[] }>
}
type Tx = Parameters<Parameters<PoolDb['transaction']>[0]>[0]

async function query<T>(db: Executor, q: SQL): Promise<T[]> {
  const res = await db.execute(q)
  return res.rows as T[]
}

/** 欄位名稱白名單，只用於組 SQL，不接受外部字串 */
const STAGE_COLUMN: Record<Stage, SQL> = {
  pot: sql.raw('pot_count'),
  sprout: sql.raw('sprout_count'),
  decor: sql.raw('decor_count')
}

const ZERO: Counts = { pot: 0, sprout: 0, decor: 0 }

export interface ProgressKey {
  subcategoryId: number
  color: ColorCode
}

const keyString = (k: ProgressKey) => `${k.subcategoryId}:${k.color}`

function uniqueKeys(keys: ProgressKey[]): ProgressKey[] {
  const map = new Map<string, ProgressKey>()
  for (const k of keys) map.set(keyString(k), { subcategoryId: k.subcategoryId, color: k.color })
  return [...map.values()]
}

const keyValues = (keys: ProgressKey[]) =>
  sql.join(keys.map(k => sql`(${k.subcategoryId}::int, ${colorIdOf(k.color)}::smallint)`), sql`, `)

const idList = (ids: number[]) => sql.join(ids.map(id => sql`${id}::int`), sql`, `)

// ---------- 資料列轉換 ----------

interface RawProgressRow {
  subcategory_id: number
  color_id: number
  pot: number
  sprout: number
  decor: number
  rev: string | number
}

const PROGRESS_COLUMNS = sql`subcategory_id, color_id, pot_count AS pot, sprout_count AS sprout, decor_count AS decor, rev`

function toProgressRow(r: RawProgressRow): ProgressRow {
  return {
    subcategoryId: r.subcategory_id,
    color: colorCodeOf(r.color_id),
    pot: r.pot,
    sprout: r.sprout,
    decor: r.decor,
    rev: Number(r.rev)
  }
}

interface RawUnlockRow {
  category_id: number
  source: 'auto' | 'manual'
  revoked: boolean
  unlocked_at: string
  rev: string | number
}

/** unlocked_at 在 SQL 內轉成 ISO 字串，不依賴各 driver 的日期解析 */
const UNLOCK_COLUMNS = sql`category_id, source, revoked,
  to_char(unlocked_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS unlocked_at, rev`

function toUnlockRow(r: RawUnlockRow): UnlockRow {
  return {
    categoryId: r.category_id,
    source: r.source,
    revoked: r.revoked,
    unlockedAt: r.unlocked_at,
    rev: Number(r.rev)
  }
}

// ---------- 讀取 ----------

function currentRevQuery(userId: string) {
  return sql`SELECT progress_rev AS rev FROM users WHERE id = ${userId}`
}

function progressQuery(userId: string, since?: number) {
  return sql`SELECT ${PROGRESS_COLUMNS} FROM user_progress
    WHERE user_id = ${userId} ${since === undefined ? sql`` : sql`AND rev > ${since}`}
    ORDER BY subcategory_id, color_id`
}

function unlocksQuery(userId: string, since?: number) {
  return sql`SELECT ${UNLOCK_COLUMNS} FROM user_unlocks
    WHERE user_id = ${userId} ${since === undefined ? sql`` : sql`AND rev > ${since}`}
    ORDER BY category_id`
}

/**
 * 大類別的完成與解鎖狀態，在 SQL 內即時計算（不存欄位）。
 * 小類別完成 = 每個可用顏色 decor >= 1；大類別完成 = 所有 normal 小類別完成。
 * categoryIds 省略時回傳全部大類別。
 */
function statusQuery(userId: string, categoryIds?: number[]) {
  const subFilter = categoryIds ? sql`AND s.category_id IN (${idList(categoryIds)})` : sql``
  const catFilter = categoryIds ? sql`WHERE c.id IN (${idList(categoryIds)})` : sql``
  return sql`
    WITH sub_status AS (
      SELECT s.category_id, s.id, bool_and(COALESCE(p.decor_count, 0) >= 1) AS complete
      FROM subcategories s
      JOIN subcategory_colors sc ON sc.subcategory_id = s.id
      LEFT JOIN user_progress p
        ON p.user_id = ${userId} AND p.subcategory_id = s.id AND p.color_id = sc.color_id
      WHERE s.role = 'normal' ${subFilter}
      GROUP BY s.category_id, s.id
    )
    SELECT c.id AS category_id,
      count(ss.id)::int AS total,
      (count(*) FILTER (WHERE ss.complete))::int AS completed,
      (u.category_id IS NOT NULL AND NOT u.revoked) AS unlocked,
      u.source
    FROM categories c
    LEFT JOIN sub_status ss ON ss.category_id = c.id
    LEFT JOIN user_unlocks u ON u.user_id = ${userId} AND u.category_id = c.id
    ${catFilter}
    GROUP BY c.id, c.sort_order, u.category_id, u.revoked, u.source
    ORDER BY c.sort_order`
}

interface RawStatusRow {
  category_id: number
  total: number
  completed: number
  unlocked: boolean
  source: 'auto' | 'manual' | null
}

function toStatus(r: RawStatusRow): CategoryStatus {
  return {
    categoryId: r.category_id,
    complete: r.total > 0 && r.completed === r.total,
    unlocked: r.unlocked,
    unlockSource: r.unlocked ? r.source : null,
    completedNormalSubcategories: r.completed,
    totalNormalSubcategories: r.total
  }
}

async function categoryStatuses(db: Executor, userId: string, categoryIds: number[]) {
  if (categoryIds.length === 0) return []
  return (await query<RawStatusRow>(db, statusQuery(userId, categoryIds))).map(toStatus)
}

/** HTTP driver 的 batch：多個查詢一次往返，並在同一個交易內執行（一致的快照） */
async function runBatch(db: HttpDb, queries: [SQL, ...SQL[]]): Promise<unknown[][]> {
  const [first, ...rest] = queries.map(q => db.execute(q))
  const results = await db.batch([first!, ...rest])
  return results.map(r => r.rows)
}

const revOf = (rows: unknown[]) => Number((rows[0] as { rev: string } | undefined)?.rev ?? 0)

/** GET /api/me/progress：since 省略時回傳全部 */
export async function getProgress(db: HttpDb, userId: string, since?: number): Promise<ProgressResponse> {
  const [revRows, progressRows, unlockRows] = await runBatch(db, [
    currentRevQuery(userId),
    progressQuery(userId, since),
    unlocksQuery(userId, since)
  ])
  return {
    rev: revOf(revRows!),
    full: since === undefined,
    progress: (progressRows as RawProgressRow[]).map(toProgressRow),
    unlocks: (unlockRows as RawUnlockRow[]).map(toUnlockRow)
  }
}

/** GET /api/me/summary：所有大類別的完成度與解鎖狀態 */
export async function getSummary(db: HttpDb, userId: string): Promise<SummaryResponse> {
  const [revRows, statusRows] = await runBatch(db, [currentRevQuery(userId), statusQuery(userId)])
  return {
    rev: revOf(revRows!),
    categories: (statusRows as RawStatusRow[]).map(toStatus)
  }
}

// ---------- 寫入（皆在 Pool 交易內） ----------

/**
 * 進度版本加一並鎖住使用者列。所有寫入路徑都先做這一步，
 * 同一使用者的寫入因此依序執行，也確保鎖的順序一致、不會互相死結。
 */
async function bumpRev(tx: Tx, userId: string): Promise<number> {
  const [row] = await query<{ rev: string }>(
    tx,
    sql`UPDATE users SET progress_rev = progress_rev + 1 WHERE id = ${userId} RETURNING progress_rev AS rev`
  )
  if (!row) throw new NotFoundError('User not found')
  return Number(row.rev)
}

async function currentRev(tx: Tx, userId: string): Promise<number> {
  const [row] = await query<{ rev: string }>(tx, currentRevQuery(userId))
  return Number(row?.rev ?? 0)
}

/** 驗證（小類別, 顏色）都存在，並回傳各自所屬的大類別 */
async function resolveCategories(tx: Tx, keys: ProgressKey[]): Promise<Map<string, number>> {
  const rows = await query<{ subcategory_id: number, color_id: number, category_id: number }>(
    tx,
    sql`SELECT sc.subcategory_id, sc.color_id, s.category_id
      FROM subcategory_colors sc
      JOIN subcategories s ON s.id = sc.subcategory_id
      WHERE (sc.subcategory_id, sc.color_id) IN (${keyValues(keys)})`
  )
  const map = new Map<string, number>()
  for (const r of rows) {
    map.set(keyString({ subcategoryId: r.subcategory_id, color: colorCodeOf(r.color_id) }), r.category_id)
  }
  const missing = keys.filter(k => !map.has(keyString(k)))
  if (missing.length) {
    throw new UnprocessableError(
      `Unknown subcategory/color: ${missing.map(k => `${k.subcategoryId}/${k.color}`).join(', ')}`
    )
  }
  return map
}

async function readRows(tx: Tx, userId: string, keys: ProgressKey[]): Promise<ProgressRow[]> {
  if (keys.length === 0) return []
  const rows = await query<RawProgressRow>(
    tx,
    sql`SELECT ${PROGRESS_COLUMNS} FROM user_progress
      WHERE user_id = ${userId} AND (subcategory_id, color_id) IN (${keyValues(keys)})
      ORDER BY subcategory_id, color_id`
  )
  return rows.map(toProgressRow)
}

/**
 * 受影響的大類別若已完成就寫入解鎖紀錄（source = 'auto'）。
 * 已有紀錄則不動；先前被手動取消的會重新解鎖。數量降低時不移除解鎖。
 */
async function autoUnlock(tx: Tx, userId: string, categoryIds: number[], rev: number): Promise<UnlockRow[]> {
  if (categoryIds.length === 0) return []
  const rows = await query<RawUnlockRow>(
    tx,
    sql`INSERT INTO user_unlocks (user_id, category_id, source, rev)
      SELECT ${userId}::uuid, c.id, 'auto', ${rev}
      FROM categories c
      WHERE c.id IN (${idList(categoryIds)})
        AND EXISTS (SELECT 1 FROM subcategories s WHERE s.category_id = c.id AND s.role = 'normal')
        AND NOT EXISTS (
          SELECT 1
          FROM subcategories s
          JOIN subcategory_colors sc ON sc.subcategory_id = s.id
          LEFT JOIN user_progress p
            ON p.user_id = ${userId} AND p.subcategory_id = s.id AND p.color_id = sc.color_id
          WHERE s.category_id = c.id AND s.role = 'normal' AND COALESCE(p.decor_count, 0) < 1
        )
      ON CONFLICT (user_id, category_id) DO UPDATE
        SET revoked = FALSE, source = 'auto', unlocked_at = now(), rev = EXCLUDED.rev
        WHERE user_unlocks.revoked
      RETURNING ${UNLOCK_COLUMNS}`
  )
  return rows.map(toUnlockRow)
}

/** 套用單一操作；數量不足時回傳 false */
async function applyOp(tx: Tx, userId: string, op: Op, rev: number): Promise<boolean> {
  const colorId = colorIdOf(op.color)
  const where = sql`user_id = ${userId} AND subcategory_id = ${op.subcategoryId} AND color_id = ${colorId}`

  if (op.type === 'advance') {
    const from = STAGE_COLUMN[op.from]
    const to = STAGE_COLUMN[nextStage(op.from)]
    const res = await tx.execute(sql`UPDATE user_progress
      SET ${from} = ${from} - 1, ${to} = ${to} + 1, rev = ${rev}, updated_at = now()
      WHERE ${where} AND ${from} > 0`)
    return (res.rowCount ?? 0) > 0
  }

  const col = STAGE_COLUMN[op.stage]
  if (op.delta > 0) {
    await tx.execute(sql`INSERT INTO user_progress (user_id, subcategory_id, color_id, ${col}, rev)
      VALUES (${userId}, ${op.subcategoryId}, ${colorId}, ${op.delta}, ${rev})
      ON CONFLICT (user_id, subcategory_id, color_id) DO UPDATE
        SET ${col} = user_progress.${col} + EXCLUDED.${col}, rev = EXCLUDED.rev, updated_at = now()`)
    return true
  }

  const res = await tx.execute(sql`UPDATE user_progress
    SET ${col} = ${col} + ${op.delta}, rev = ${rev}, updated_at = now()
    WHERE ${where} AND ${col} + ${op.delta} >= 0`)
  return (res.rowCount ?? 0) > 0
}

/**
 * POST /api/me/ops：批次增減與推進。
 * 以 applied_ops 去重（已套用過的 opId 直接略過），其餘依序套用；
 * 任一操作數量不足則拋出 OpConflictError，整批回滾。
 */
export async function applyOps(tx: Tx, userId: string, ops: Op[]): Promise<WriteResponse> {
  const keys = uniqueKeys(ops)
  const categoryByKey = await resolveCategories(tx, keys)

  const opIdValues = sql.join(ops.map(o => sql`(${userId}::uuid, ${o.opId}::uuid)`), sql`, `)
  const inserted = await query<{ op_id: string }>(
    tx,
    sql`INSERT INTO applied_ops (user_id, op_id) VALUES ${opIdValues}
      ON CONFLICT DO NOTHING RETURNING op_id`
  )
  const fresh = new Set(inserted.map(r => r.op_id))
  // Set.delete 只有第一次回傳 true：同一批內重複的 opId 也只套用一次
  const toApply = ops.filter(o => fresh.delete(o.opId.toLowerCase()))

  let rev: number
  let unlocks: UnlockRow[] = []
  if (toApply.length === 0) {
    rev = await currentRev(tx, userId)
  } else {
    rev = await bumpRev(tx, userId)
    for (const op of toApply) {
      if (!(await applyOp(tx, userId, op, rev))) throw new OpConflictError(op.opId)
    }
    const touched = [...new Set(toApply.map(o => categoryByKey.get(keyString(o))!))]
    unlocks = await autoUnlock(tx, userId, touched, rev)
  }

  const categoryIds = [...new Set(keys.map(k => categoryByKey.get(keyString(k))!))]
  return {
    rev,
    progress: await readRows(tx, userId, keys),
    unlocks,
    categories: await categoryStatuses(tx, userId, categoryIds)
  }
}

const sameCounts = (a: Counts, b: Counts) => a.pot === b.pot && a.sprout === b.sprout && a.decor === b.decor

/** PUT /api/me/progress/:subId/:color：樂觀鎖，expected 與目前值不一致時拋出 ProgressConflictError */
export async function setProgress(
  tx: Tx,
  userId: string,
  key: ProgressKey,
  expected: Counts,
  value: Counts
): Promise<WriteResponse> {
  const categoryId = (await resolveCategories(tx, [key])).get(keyString(key))!
  const rev = await bumpRev(tx, userId)
  const colorId = colorIdOf(key.color)

  const [cur] = await query<Counts>(
    tx,
    sql`SELECT pot_count AS pot, sprout_count AS sprout, decor_count AS decor
      FROM user_progress
      WHERE user_id = ${userId} AND subcategory_id = ${key.subcategoryId} AND color_id = ${colorId}
      FOR UPDATE`
  )
  const current = cur ?? ZERO
  if (!sameCounts(current, expected)) throw new ProgressConflictError(current)

  await tx.execute(sql`INSERT INTO user_progress (user_id, subcategory_id, color_id, pot_count, sprout_count, decor_count, rev)
    VALUES (${userId}, ${key.subcategoryId}, ${colorId}, ${value.pot}, ${value.sprout}, ${value.decor}, ${rev})
    ON CONFLICT (user_id, subcategory_id, color_id) DO UPDATE
      SET pot_count = EXCLUDED.pot_count, sprout_count = EXCLUDED.sprout_count,
          decor_count = EXCLUDED.decor_count, rev = EXCLUDED.rev, updated_at = now()`)

  return {
    rev,
    progress: await readRows(tx, userId, [key]),
    unlocks: await autoUnlock(tx, userId, [categoryId], rev),
    categories: await categoryStatuses(tx, userId, [categoryId])
  }
}

/** PUT / DELETE /api/me/unlocks/:categoryId：手動解鎖或取消解鎖（軟刪除），source = 'manual' */
export async function setUnlock(
  tx: Tx,
  userId: string,
  categoryId: number,
  unlocked: boolean
): Promise<WriteResponse> {
  const [cat] = await query<{ id: number }>(tx, sql`SELECT id FROM categories WHERE id = ${categoryId}`)
  if (!cat) throw new NotFoundError(`Category ${categoryId} not found`)

  const rev = await bumpRev(tx, userId)
  const rows = await query<RawUnlockRow>(
    tx,
    unlocked
      ? sql`INSERT INTO user_unlocks (user_id, category_id, source, rev)
          VALUES (${userId}, ${categoryId}, 'manual', ${rev})
          ON CONFLICT (user_id, category_id) DO UPDATE
            SET revoked = FALSE, source = 'manual', unlocked_at = now(), rev = EXCLUDED.rev
            WHERE user_unlocks.revoked
          RETURNING ${UNLOCK_COLUMNS}`
      : sql`UPDATE user_unlocks SET revoked = TRUE, source = 'manual', rev = ${rev}
          WHERE user_id = ${userId} AND category_id = ${categoryId} AND NOT revoked
          RETURNING ${UNLOCK_COLUMNS}`
  )

  return {
    rev,
    progress: [],
    unlocks: rows.map(toUnlockRow),
    categories: await categoryStatuses(tx, userId, [categoryId])
  }
}
