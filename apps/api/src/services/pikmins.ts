import { and, asc, eq, isNotNull, isNull, sql } from 'drizzle-orm'
import {
  causesLockBack,
  colorCodeOf,
  colorIdOf,
  isCategoryComplete,
  type CreatePikminBody,
  type Pikmin,
  type PikminFields,
  type PikminsResponse,
  type PikminWriteResponse,
  type UpdatePikminBody
} from '@pikmin/shared'
import type { HttpDb, PoolDb } from '../db/client'
import { pikmins, userUnlocks, users, variants } from '../db/schema'
import {
  CategoryLockedError,
  IdConflictError,
  NotFoundError,
  RarePikminsExistError,
  UnprocessableError
} from './errors'

type Tx = Parameters<Parameters<PoolDb['transaction']>[0]>[0]
type PikminRow = typeof pikmins.$inferSelect

const isoOrNull = (d: Date | null) => (d ? d.toISOString() : null)

export const toPikmin = (r: PikminRow): Pikmin => {
  return {
    id: r.id,
    categoryId: r.categoryId,
    color: r.colorId === null ? null : colorCodeOf(r.colorId),
    variantId: r.variantId,
    status: r.status,
    name: r.name,
    location: r.location,
    remark: r.remark,
    photoKey: r.photoKey,
    foundAt: r.foundAt.toISOString(),
    releasedAt: isoOrNull(r.releasedAt),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    deletedAt: isoOrNull(r.deletedAt)
  }
}

// ---------- 讀取 ----------

/** GET /api/pikmins：全部未刪除的 pikmin，依建立順序 */
export const listPikmins = async (db: HttpDb, userId: string): Promise<PikminsResponse> => {
  const rows = await db
    .select()
    .from(pikmins)
    .where(and(eq(pikmins.userId, userId), isNull(pikmins.deletedAt)))
    .orderBy(asc(pikmins.createdAt), asc(pikmins.id))
  return { pikmins: rows.map(toPikmin) }
}

// ---------- 寫入（皆在 Pool 交易內） ----------

/**
 * 進度版本加一並鎖住使用者列。所有寫入路徑都先做這一步，
 * 同一使用者的寫入因此依序執行，也確保鎖的順序一致、不會互相死結。
 * progress_rev 用於 GET /api/categories 的 ETag（寫入可能改變解鎖狀態）。
 */
const bumpProgress = async (tx: Tx, userId: string): Promise<void> => {
  const [row] = await tx
    .update(users)
    .set({ progressRev: sql`${users.progressRev} + 1` })
    .where(eq(users.id, userId))
    .returning({ id: users.id })
  if (!row) throw new NotFoundError('User not found')
}

interface CategoryContext {
  id: string
  variants: { id: string, rare: boolean, colorId: number }[]
  unlocked: boolean
}

const loadCategory = async (tx: Tx, userId: string, categoryId: string): Promise<CategoryContext> => {
  const vars = await tx
    .select({ id: variants.id, rare: variants.rare, colorId: variants.colorId })
    .from(variants)
    .where(eq(variants.categoryId, categoryId))
  // 每個 category 至少有一個 variant（seed 驗證），查不到即不存在
  if (vars.length === 0) throw new UnprocessableError(`Unknown category: ${categoryId}`)
  return { id: categoryId, variants: vars, unlocked: await isUnlocked(tx, userId, categoryId) }
}

const isUnlocked = async (tx: Tx, userId: string, categoryId: string): Promise<boolean> => {
  const [row] = await tx
    .select({ categoryId: userUnlocks.categoryId })
    .from(userUnlocks)
    .where(and(eq(userUnlocks.userId, userId), eq(userUnlocks.categoryId, categoryId)))
  return !!row
}

/** 已取得的 variant：至少一隻未刪除、status = decor 的 pikmin */
const acquiredVariants = async (tx: Tx, userId: string, categoryId: string): Promise<Set<string>> => {
  const rows = await tx
    .selectDistinct({ variantId: pikmins.variantId })
    .from(pikmins)
    .where(and(
      eq(pikmins.userId, userId),
      eq(pikmins.categoryId, categoryId),
      eq(pikmins.status, 'decor'),
      isNull(pikmins.deletedAt),
      isNotNull(pikmins.variantId)
    ))
  return new Set(rows.map(r => r.variantId!))
}

/**
 * 依一致性規則檢查並整理寫入的欄位（以寫入後的最終狀態判斷）：
 * - variantId 必須屬於該 category，color 以 variant 回寫（帶了不一致的 color 回 422）
 * - 沒有 variantId 時，color 必須是該 category 中存在的顏色
 * - status = decor 時必須有 variantId
 * - category 未解鎖時不可寫入 rare variant（409）
 */
const normalize = (ctx: CategoryContext, fields: PikminFields) => {
  let colorId = fields.color === null ? null : colorIdOf(fields.color)

  if (fields.variantId !== null) {
    const variant = ctx.variants.find(v => v.id === fields.variantId)
    if (!variant) throw new UnprocessableError(`Variant ${fields.variantId} does not belong to category ${ctx.id}`)
    if (colorId !== null && colorId !== variant.colorId) {
      throw new UnprocessableError(`color does not match variant ${variant.id}`)
    }
    if (variant.rare && !ctx.unlocked) throw new CategoryLockedError(ctx.id)
    colorId = variant.colorId
  } else if (colorId !== null && !ctx.variants.some(v => v.colorId === colorId)) {
    throw new UnprocessableError(`Category ${ctx.id} has no ${fields.color} variant`)
  }

  if (fields.status === 'decor' && fields.variantId === null) {
    throw new UnprocessableError('variantId is required when status is decor')
  }

  return {
    colorId,
    variantId: fields.variantId,
    status: fields.status,
    name: fields.name,
    location: fields.location,
    remark: fields.remark,
    foundAt: new Date(fields.foundAt),
    releasedAt: fields.releasedAt === null ? null : new Date(fields.releasedAt)
  }
}

/**
 * 寫入後判定解鎖與鎖回，回傳該 category 是否為鎖定：
 * - 已解鎖，且某個非 rare variant 由已取得變成未取得 → 鎖回；但仍有 rare pikmin 時拒絕（409）
 * - 未解鎖，且 category 已完成 → 解鎖
 * - 其他情況不改變（野放、遊戲更新新增 variant 等）
 */
const settleUnlock = async (
  tx: Tx,
  userId: string,
  ctx: CategoryContext,
  before: ReadonlySet<string>
): Promise<boolean> => {
  const after = await acquiredVariants(tx, userId, ctx.id)

  if (ctx.unlocked) {
    if (!causesLockBack(ctx, before, after)) return false
    const rare = await tx
      .select({ id: pikmins.id })
      .from(pikmins)
      .innerJoin(variants, eq(variants.id, pikmins.variantId))
      .where(and(
        eq(pikmins.userId, userId),
        eq(pikmins.categoryId, ctx.id),
        isNull(pikmins.deletedAt),
        eq(variants.rare, true)
      ))
      .orderBy(asc(pikmins.id))
    if (rare.length) throw new RarePikminsExistError(ctx.id, rare.map(r => r.id))
    await tx
      .delete(userUnlocks)
      .where(and(eq(userUnlocks.userId, userId), eq(userUnlocks.categoryId, ctx.id)))
    return true
  }

  if (!isCategoryComplete(ctx, after)) return true
  await tx.insert(userUnlocks).values({ userId, categoryId: ctx.id }).onConflictDoNothing()
  return false
}

/** 鎖回判定只需要寫入前的狀態；未解鎖時用不到，省下一次查詢 */
const acquiredBefore = (tx: Tx, userId: string, ctx: CategoryContext) =>
  ctx.unlocked ? acquiredVariants(tx, userId, ctx.id) : Promise.resolve(new Set<string>())

/**
 * POST /api/pikmins：id 由前端產生。
 * id 已存在（不論屬於誰、是否已刪除）一律 409 id_conflict，且優先於其他檢查：
 * 前端重送時收到此錯誤，代表上次的請求其實已成功，應重新取得列表。
 */
export const createPikmin = async (
  tx: Tx,
  userId: string,
  body: CreatePikminBody
): Promise<PikminWriteResponse> => {
  await bumpProgress(tx, userId)

  const [existing] = await tx.select({ id: pikmins.id }).from(pikmins).where(eq(pikmins.id, body.id))
  if (existing) throw new IdConflictError()

  const ctx = await loadCategory(tx, userId, body.categoryId)
  const values = normalize(ctx, body)
  const before = await acquiredBefore(tx, userId, ctx)
  const [row] = await tx
    .insert(pikmins)
    .values({ id: body.id, userId, categoryId: ctx.id, ...values })
    .onConflictDoNothing()
    .returning()
  // 上面已確認不存在且使用者列已鎖住，衝突只可能來自其他使用者同時使用同一個 id
  if (!row) throw new IdConflictError()

  const locked = await settleUnlock(tx, userId, ctx, before)
  return { pikmin: toPikmin(row), category: { id: ctx.id, locked } }
}

/** PUT /api/pikmins/:id：整筆取代可編輯的欄位，categoryId 不可修改 */
export const updatePikmin = async (
  tx: Tx,
  userId: string,
  id: string,
  body: UpdatePikminBody
): Promise<PikminWriteResponse> => {
  await bumpProgress(tx, userId)

  const [existing] = await tx
    .select()
    .from(pikmins)
    .where(and(eq(pikmins.id, id), eq(pikmins.userId, userId), isNull(pikmins.deletedAt)))
  if (!existing) throw new NotFoundError(`Pikmin ${id} not found`)
  if (body.categoryId !== undefined && body.categoryId !== existing.categoryId) {
    throw new UnprocessableError('categoryId cannot be changed')
  }

  const ctx = await loadCategory(tx, userId, existing.categoryId)
  const values = normalize(ctx, body)
  const before = await acquiredBefore(tx, userId, ctx)
  const [row] = await tx
    .update(pikmins)
    .set({ ...values, updatedAt: sql`now()` })
    .where(eq(pikmins.id, id))
    .returning()

  const locked = await settleUnlock(tx, userId, ctx, before)
  return { pikmin: toPikmin(row!), category: { id: ctx.id, locked } }
}

/** DELETE /api/pikmins/:id：軟刪除；已刪除時同樣回成功（重送安全） */
export const deletePikmin = async (tx: Tx, userId: string, id: string): Promise<PikminWriteResponse> => {
  await bumpProgress(tx, userId)

  // 不存在、已刪除或屬於其他使用者一律 404（與 PUT 一致）
  const [existing] = await tx
    .select()
    .from(pikmins)
    .where(and(eq(pikmins.id, id), eq(pikmins.userId, userId), isNull(pikmins.deletedAt)))
  if (!existing) throw new NotFoundError(`Pikmin ${id} not found`)

  const ctx = await loadCategory(tx, userId, existing.categoryId)
  const before = await acquiredBefore(tx, userId, ctx)
  const [row] = await tx
    .update(pikmins)
    .set({ deletedAt: sql`now()`, updatedAt: sql`now()` })
    .where(eq(pikmins.id, id))
    .returning()

  const locked = await settleUnlock(tx, userId, ctx, before)
  return { pikmin: toPikmin(row!), category: { id: ctx.id, locked } }
}
