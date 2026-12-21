import { asc, eq } from 'drizzle-orm'
import { colorCodeOf, type CategoriesResponse, type CategoryVariant } from '@pikmin/shared'
import type { HttpDb } from '../db/client'
import { catalogMeta, categories, userUnlocks, users, variants } from '../db/schema'

/** 未登入時代入，查不到任何使用者資料 */
const NO_USER = '00000000-0000-0000-0000-000000000000'

/**
 * GET /api/categories：主資料加上使用者的解鎖狀態（未登入時全部 locked）。
 * 一律包含 rare variant，是否顯示由前端依 locked 決定。
 *
 * ETag 由主資料版本、使用者與其 progress_rev 組成：解鎖狀態只會隨寫入改變，
 * 而每次寫入都會把 progress_rev 加一。包含 userId 是為了避免切換帳號時誤用快取。
 */
export const getCategories = async (
  db: HttpDb,
  userId: string | null
): Promise<{ etag: string, body: () => CategoriesResponse }> => {
  const uid = userId ?? NO_USER
  // 一次往返取得所有資料；主資料很小，304 時多傳的資料可以接受
  const [meta, rev, cats, vars, unlocks] = await db.batch([
    db.select({ version: catalogMeta.version }).from(catalogMeta),
    db.select({ rev: users.progressRev }).from(users).where(eq(users.id, uid)),
    db.select().from(categories).orderBy(asc(categories.sortOrder)),
    db.select().from(variants).orderBy(asc(variants.sortOrder)),
    db.select({ categoryId: userUnlocks.categoryId }).from(userUnlocks).where(eq(userUnlocks.userId, uid))
  ])

  const version = meta[0]?.version ?? 0
  const etag = userId
    ? `W/"categories-${version}-${userId}-${rev[0]?.rev ?? 0}"`
    : `W/"categories-${version}-anonymous"`

  const body = (): CategoriesResponse => {
    const unlocked = new Set(unlocks.map(u => u.categoryId))
    const byCategory = new Map<string, CategoryVariant[]>()
    for (const v of vars) {
      const list = byCategory.get(v.categoryId) ?? []
      list.push({
        id: v.id,
        type: v.type,
        kind: v.kind,
        color: colorCodeOf(v.colorId),
        imageUrl: v.imageUrl
      })
      byCategory.set(v.categoryId, list)
    }
    return cats.map(cat => ({
      id: cat.id,
      imageUrl: cat.imageUrl,
      potShowsType: cat.potShowsType,
      locked: !unlocked.has(cat.id),
      variants: byCategory.get(cat.id) ?? []
    }))
  }
  return { etag, body }
}
