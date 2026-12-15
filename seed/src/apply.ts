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
export async function applyCatalog(db: PoolClient, catalog: SeedCategory[]): Promise<ApplyResult> {
  const log: string[] = []

  // 避免兩個 seed 同時執行
  await db.query('SELECT pg_advisory_xact_lock(hashtext(\'pikmin-seed\'))')

  // ---------- 顏色 ----------
  const colors = await db.query(
    `INSERT INTO pikmin_colors (id, code, name, sort_order)
     SELECT * FROM unnest($1::smallint[], $2::text[], $3::text[], $4::smallint[])
     ON CONFLICT (id) DO UPDATE SET code = EXCLUDED.code, name = EXCLUDED.name, sort_order = EXCLUDED.sort_order
     WHERE (pikmin_colors.code, pikmin_colors.name, pikmin_colors.sort_order)
           IS DISTINCT FROM (EXCLUDED.code, EXCLUDED.name, EXCLUDED.sort_order)
     RETURNING code`,
    [
      PIKMIN_COLORS.map(c => c.id),
      PIKMIN_COLORS.map(c => c.code),
      PIKMIN_COLORS.map(c => c.name),
      PIKMIN_COLORS.map(c => c.sortOrder)
    ]
  )
  for (const r of colors.rows as { code: string }[]) log.push(`~ color ${r.code}`)

  const decorTypes = catalog.flatMap(c => c.decorTypes.map(t => ({ ...t, categoryId: c.id })))
  const variants = decorTypes.flatMap(t => t.variants.map(v => ({ ...v, decorTypeId: t.id })))

  // ---------- 不允許的變更：移除、搬移 ----------
  const problems: string[] = []
  const yamlCategories = new Set(catalog.map(c => c.id))
  const yamlDecorTypes = new Map(decorTypes.map(t => [t.id, t.categoryId]))
  const yamlVariants = new Map(variants.map(v => [v.id, v.decorTypeId]))

  const existingCategories = (await db.query<{ id: string }>('SELECT id FROM categories')).rows
  for (const { id } of existingCategories) {
    if (!yamlCategories.has(id)) problems.push(`category ${id} 已從 YAML 移除`)
  }
  const existingDecorTypes = (await db.query<{ id: string, category_id: string }>(
    'SELECT id, category_id FROM decor_types'
  )).rows
  for (const t of existingDecorTypes) {
    const cat = yamlDecorTypes.get(t.id)
    if (cat === undefined) problems.push(`decorType ${t.id} 已從 YAML 移除`)
    else if (cat !== t.category_id) problems.push(`decorType ${t.id} 不可從 category ${t.category_id} 搬到 ${cat}`)
  }
  const existingVariants = (await db.query<{ id: string, decor_type_id: string }>(
    'SELECT id, decor_type_id FROM variants'
  )).rows
  for (const v of existingVariants) {
    const type = yamlVariants.get(v.id)
    if (type === undefined) problems.push(`variant ${v.id} 已從 YAML 移除`)
    else if (type !== v.decor_type_id) problems.push(`variant ${v.id} 不可從 decorType ${v.decor_type_id} 搬到 ${type}`)
  }
  if (problems.length) throw new CatalogError(problems)

  // ---------- upsert：只有新增或內容不同的列會回傳 ----------
  const record = (kind: string) => (r: { id: string, inserted: boolean }) =>
    log.push(`${r.inserted ? '+' : '~'} ${kind} ${r.id}`)

  const cats = await db.query<{ id: string, inserted: boolean }>(
    `INSERT INTO categories (id, name, image_url, sort_order)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::int[])
     ON CONFLICT (id) DO UPDATE
       SET name = EXCLUDED.name, image_url = EXCLUDED.image_url, sort_order = EXCLUDED.sort_order
       WHERE (categories.name, categories.image_url, categories.sort_order)
             IS DISTINCT FROM (EXCLUDED.name, EXCLUDED.image_url, EXCLUDED.sort_order)
     RETURNING id, (xmax = 0) AS inserted`,
    [catalog.map(c => c.id), catalog.map(c => c.name), catalog.map(c => c.imageUrl), catalog.map(c => c.sortOrder)]
  )
  cats.rows.forEach(record('category'))

  // 自我參照（base）的外鍵在整個陳述式結束時才檢查，normal 與 special 可在同一批寫入
  const types = await db.query<{ id: string, inserted: boolean }>(
    `INSERT INTO decor_types (id, category_id, name, role, base_decor_type_id, sort_order)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::decor_type_role[], $5::text[], $6::int[])
     ON CONFLICT (id) DO UPDATE
       SET name = EXCLUDED.name, role = EXCLUDED.role,
           base_decor_type_id = EXCLUDED.base_decor_type_id, sort_order = EXCLUDED.sort_order
       WHERE (decor_types.name, decor_types.role, decor_types.base_decor_type_id, decor_types.sort_order)
             IS DISTINCT FROM (EXCLUDED.name, EXCLUDED.role, EXCLUDED.base_decor_type_id, EXCLUDED.sort_order)
     RETURNING id, (xmax = 0) AS inserted`,
    [
      decorTypes.map(t => t.id),
      decorTypes.map(t => t.categoryId),
      decorTypes.map(t => t.name),
      decorTypes.map(t => t.role),
      decorTypes.map(t => t.base),
      decorTypes.map(t => t.sortOrder)
    ]
  )
  types.rows.forEach(record('decorType'))

  const vars = await db.query<{ id: string, inserted: boolean }>(
    `INSERT INTO variants (id, decor_type_id, name, color_id, image_url, sort_order)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::smallint[], $5::text[], $6::int[])
     ON CONFLICT (id) DO UPDATE
       SET name = EXCLUDED.name, color_id = EXCLUDED.color_id,
           image_url = EXCLUDED.image_url, sort_order = EXCLUDED.sort_order
       WHERE (variants.name, variants.color_id, variants.image_url, variants.sort_order)
             IS DISTINCT FROM (EXCLUDED.name, EXCLUDED.color_id, EXCLUDED.image_url, EXCLUDED.sort_order)
     RETURNING id, (xmax = 0) AS inserted`,
    [
      variants.map(v => v.id),
      variants.map(v => v.decorTypeId),
      variants.map(v => v.name),
      variants.map(v => colorIdOf(v.color)),
      variants.map(v => v.imageUrl),
      variants.map(v => v.sortOrder)
    ]
  )
  vars.rows.forEach(record('variant'))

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
