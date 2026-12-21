import type { PoolClient } from 'pg'
import { colorIdOf, PIKMIN_COLORS } from '@pikmin/shared'
import { CatalogError, type SeedCategory } from './catalog'

export interface ApplyResult {
  changed: boolean
  version: number
  log: string[]
}

/**
 * 在呼叫端開好的交易內，以 id 對資料庫做 upsert。可重複執行。
 * 每張表一個批次查詢（unnest），主資料變多也不會變慢。
 * 偵測到改 id、移除或搬移時拋錯，交由人工處理。
 */
export const applyCatalog = async (db: PoolClient, catalog: SeedCategory[]): Promise<ApplyResult> => {
  const log: string[] = []

  // 避免兩個 seed 同時執行
  await db.query('SELECT pg_advisory_xact_lock(hashtext(\'pikmin-seed\'))')

  // ---------- 顏色 ----------
  const colors = await db.query(
    `INSERT INTO pikmin_colors (id, code, sort_order)
     SELECT * FROM unnest($1::smallint[], $2::text[], $3::smallint[])
     ON CONFLICT (id) DO UPDATE SET code = EXCLUDED.code, sort_order = EXCLUDED.sort_order
     WHERE (pikmin_colors.code, pikmin_colors.sort_order)
           IS DISTINCT FROM (EXCLUDED.code, EXCLUDED.sort_order)
     RETURNING code`,
    [
      PIKMIN_COLORS.map(c => c.id),
      PIKMIN_COLORS.map(c => c.code),
      PIKMIN_COLORS.map(c => c.sortOrder)
    ]
  )
  for (const r of colors.rows as { code: string }[]) log.push(`~ color ${r.code}`)

  const variants = catalog.flatMap(c => c.variants.map(v => ({ ...v, categoryId: c.id })))

  // ---------- 不允許的變更：移除、搬移 ----------
  const problems: string[] = []
  const yamlCategories = new Set(catalog.map(c => c.id))
  const yamlVariants = new Map(variants.map(v => [v.id, v.categoryId]))

  const existingCategories = (await db.query<{ id: string }>('SELECT id FROM categories')).rows
  for (const { id } of existingCategories) {
    if (!yamlCategories.has(id)) problems.push(`category ${id} 已從 YAML 移除`)
  }
  const existingVariants = (await db.query<{ id: string, category_id: string }>(
    'SELECT id, category_id FROM variants'
  )).rows
  for (const v of existingVariants) {
    const cat = yamlVariants.get(v.id)
    if (cat === undefined) problems.push(`variant ${v.id} 已從 YAML 移除`)
    else if (cat !== v.category_id) problems.push(`variant ${v.id} 不可從 category ${v.category_id} 搬到 ${cat}`)
  }
  if (problems.length) throw new CatalogError(problems)

  // ---------- upsert：只有新增或內容不同的列會回傳 ----------
  const record = (kind: string) => (r: { id: string, inserted: boolean }) =>
    log.push(`${r.inserted ? '+' : '~'} ${kind} ${r.id}`)

  const cats = await db.query<{ id: string, inserted: boolean }>(
    `INSERT INTO categories (id, image_url, pot_shows_type, sort_order)
     SELECT * FROM unnest($1::text[], $2::text[], $3::boolean[], $4::int[])
     ON CONFLICT (id) DO UPDATE
       SET image_url = EXCLUDED.image_url, pot_shows_type = EXCLUDED.pot_shows_type, sort_order = EXCLUDED.sort_order
       WHERE (categories.image_url, categories.pot_shows_type, categories.sort_order)
             IS DISTINCT FROM (EXCLUDED.image_url, EXCLUDED.pot_shows_type, EXCLUDED.sort_order)
     RETURNING id, (xmax = 0) AS inserted`,
    [catalog.map(c => c.id), catalog.map(c => c.imageUrl), catalog.map(c => c.potShowsType), catalog.map(c => c.sortOrder)]
  )
  cats.rows.forEach(record('category'))

  const vars = await db.query<{ id: string, inserted: boolean }>(
    `INSERT INTO variants (id, category_id, type, kind, color_id, image_url, sort_order)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::variant_kind[], $5::smallint[], $6::text[], $7::int[])
     ON CONFLICT (id) DO UPDATE
       SET type = EXCLUDED.type, kind = EXCLUDED.kind, color_id = EXCLUDED.color_id,
           image_url = EXCLUDED.image_url, sort_order = EXCLUDED.sort_order
       WHERE (variants.type, variants.kind, variants.color_id, variants.image_url, variants.sort_order)
             IS DISTINCT FROM
             (EXCLUDED.type, EXCLUDED.kind, EXCLUDED.color_id, EXCLUDED.image_url, EXCLUDED.sort_order)
     RETURNING id, (xmax = 0) AS inserted`,
    [
      variants.map(v => v.id),
      variants.map(v => v.categoryId),
      variants.map(v => v.type),
      variants.map(v => v.kind),
      variants.map(v => colorIdOf(v.color)),
      variants.map(v => v.imageUrl),
      variants.map(v => v.sortOrder)
    ]
  )
  vars.rows.forEach(record('variant'))

  // variant 改顏色時，已指定該 variant 的 pikmin 一併更新（保持「type、color 以 variant 為準」；type 不可改，僅保險）
  const recolored = await db.query<{ id: string }>(
    `UPDATE pikmins p SET color_id = v.color_id, type = v.type
     FROM variants v
     WHERE p.variant_id = v.id AND (p.color_id, p.type) IS DISTINCT FROM (v.color_id, v.type)
     RETURNING p.id`
  )
  if (recolored.rowCount) log.push(`~ ${recolored.rowCount} 隻 pikmin 的顏色依 variant 更新`)

  // ---------- 版本 ----------
  const changed = log.length > 0
  const { rows } = await db.query<{ version: number }>(
    changed
      ? `INSERT INTO catalog_meta (id, version) VALUES (TRUE, 1)
         ON CONFLICT (id) DO UPDATE SET version = catalog_meta.version + 1, updated_at = now()
         RETURNING version`
      : `INSERT INTO catalog_meta (id, version) VALUES (TRUE, 1)
         ON CONFLICT (id) DO UPDATE SET version = catalog_meta.version
         RETURNING version`
  )
  return { changed, version: rows[0]!.version, log }
}
