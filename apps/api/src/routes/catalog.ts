import { asc } from 'drizzle-orm';
import { Hono } from 'hono';
import { colorCodeOf, type Catalog, type CatalogCategory } from '@pikmin/shared';
import { createHttpDb } from '../db/client';
import { catalogMeta, categories, subcategories, subcategoryColors } from '../db/schema';
import type { AppEnv } from '../env';

export const catalogRoutes = new Hono<AppEnv>().get('/', async (c) => {
  const db = createHttpDb(c.env.DATABASE_URL);

  const [meta] = await db.select({ version: catalogMeta.version }).from(catalogMeta);
  const version = meta?.version ?? 0;
  const etag = `W/"catalog-${version}"`;
  c.header('ETag', etag);
  c.header('Cache-Control', 'no-cache');
  if (c.req.header('If-None-Match') === etag) return c.body(null, 304);

  // 三個查詢以 batch 一次往返送出
  const [cats, subs, colors] = await db.batch([
    db.select().from(categories).orderBy(asc(categories.sortOrder)),
    db.select().from(subcategories).orderBy(asc(subcategories.sortOrder)),
    db.select().from(subcategoryColors).orderBy(asc(subcategoryColors.colorId)),
  ]);

  const colorsBySub = new Map<number, ReturnType<typeof colorCodeOf>[]>();
  for (const sc of colors) {
    const list = colorsBySub.get(sc.subcategoryId) ?? [];
    list.push(colorCodeOf(sc.colorId));
    colorsBySub.set(sc.subcategoryId, list);
  }

  const byCategory = new Map<number, CatalogCategory>();
  for (const cat of cats) {
    byCategory.set(cat.id, { id: cat.id, slug: cat.slug, name: cat.name, sortOrder: cat.sortOrder, subcategories: [] });
  }
  for (const s of subs) {
    byCategory.get(s.categoryId)?.subcategories.push({
      id: s.id,
      slug: s.slug,
      name: s.name,
      role: s.role,
      baseSubcategoryId: s.baseSubcategoryId,
      sortOrder: s.sortOrder,
      colors: colorsBySub.get(s.id) ?? [],
    });
  }

  const body: Catalog = { version, categories: [...byCategory.values()] };
  return c.json(body);
});
