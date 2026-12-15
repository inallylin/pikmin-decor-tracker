import { asc } from 'drizzle-orm'
import { Hono } from 'hono'
import { colorCodeOf, type Catalog, type CatalogCategory, type CatalogDecorType, type CatalogVariant } from '@pikmin/shared'
import { createHttpDb } from '../db/client'
import { catalogMeta, categories, decorTypes, variants } from '../db/schema'
import type { AppEnv } from '../env'

export const catalogRoutes = new Hono<AppEnv>().get('/', async (c) => {
  const db = createHttpDb(c.env.DATABASE_URL)

  const [meta] = await db.select({ version: catalogMeta.version }).from(catalogMeta)
  const version = meta?.version ?? 0
  const etag = `W/"catalog-${version}"`
  c.header('ETag', etag)
  c.header('Cache-Control', 'no-cache')
  if (c.req.header('If-None-Match') === etag) return c.body(null, 304)

  // 三個查詢以 batch 一次往返送出
  const [cats, types, vars] = await db.batch([
    db.select().from(categories).orderBy(asc(categories.sortOrder)),
    db.select().from(decorTypes).orderBy(asc(decorTypes.sortOrder)),
    db.select().from(variants).orderBy(asc(variants.sortOrder))
  ])

  const variantsByType = new Map<string, CatalogVariant[]>()
  for (const v of vars) {
    const list = variantsByType.get(v.decorTypeId) ?? []
    list.push({ id: v.id, name: v.name, color: colorCodeOf(v.colorId), imageUrl: v.imageUrl, sortOrder: v.sortOrder })
    variantsByType.set(v.decorTypeId, list)
  }

  const typesByCategory = new Map<string, CatalogDecorType[]>()
  for (const t of types) {
    const list = typesByCategory.get(t.categoryId) ?? []
    list.push({
      id: t.id,
      name: t.name,
      role: t.role,
      baseDecorTypeId: t.baseDecorTypeId,
      sortOrder: t.sortOrder,
      variants: variantsByType.get(t.id) ?? []
    })
    typesByCategory.set(t.categoryId, list)
  }

  const body: Catalog = {
    version,
    categories: cats.map((cat): CatalogCategory => ({
      id: cat.id,
      name: cat.name,
      imageUrl: cat.imageUrl,
      sortOrder: cat.sortOrder,
      decorTypes: typesByCategory.get(cat.id) ?? []
    }))
  }
  return c.json(body)
})
