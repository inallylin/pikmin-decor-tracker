import type { PoolClient } from 'pg';
import { PIKMIN_COLORS, colorCodeOf, colorIdOf } from '@pikmin/shared';
import { CatalogError, type SeedCategory } from './catalog';

interface CategoryRow { id: number; slug: string; name: string; sort_order: number }
interface SubcategoryRow {
  id: number;
  category_id: number;
  slug: string;
  name: string | null;
  role: 'normal' | 'special';
  base_subcategory_id: number | null;
  sort_order: number;
}

export interface ApplyResult {
  changed: boolean;
  version: number;
  log: string[];
}

/**
 * 在呼叫端開好的交易內，以 slug 對資料庫做 upsert。可重複執行。
 * 偵測到移除既有大類別、小類別或顏色時拋錯，交由人工處理既有進度。
 */
export async function applyCatalog(db: PoolClient, catalog: SeedCategory[]): Promise<ApplyResult> {
  const log: string[] = [];

  // 避免兩個 seed 同時執行
  await db.query(`SELECT pg_advisory_xact_lock(hashtext('pikmin-seed'))`);

  // ---------- 顏色 ----------
  for (const c of PIKMIN_COLORS) {
    const res = await db.query(
      `INSERT INTO pikmin_colors (id, code, name, sort_order) VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET code = EXCLUDED.code, name = EXCLUDED.name, sort_order = EXCLUDED.sort_order
       WHERE (pikmin_colors.code, pikmin_colors.name, pikmin_colors.sort_order)
             IS DISTINCT FROM (EXCLUDED.code, EXCLUDED.name, EXCLUDED.sort_order)`,
      [c.id, c.code, c.name, c.sortOrder],
    );
    if (res.rowCount) log.push(`color ${c.code}`);
  }

  // ---------- 讀取現況 ----------
  const existingCats = (await db.query<CategoryRow>(`SELECT * FROM categories`)).rows;
  const existingSubs = (await db.query<SubcategoryRow>(`SELECT * FROM subcategories`)).rows;
  const existingColors = (
    await db.query<{ subcategory_id: number; color_id: number }>(`SELECT * FROM subcategory_colors`)
  ).rows;

  const catBySlug = new Map(existingCats.map((c) => [c.slug, c]));
  const colorSet = new Set(existingColors.map((r) => `${r.subcategory_id}:${r.color_id}`));

  // ---------- 移除檢查 ----------
  const problems: string[] = [];
  const yamlCatSlugs = new Set(catalog.map((c) => c.slug));
  for (const c of existingCats) {
    if (!yamlCatSlugs.has(c.slug)) problems.push(`大類別 ${c.slug} 已從 YAML 移除`);
  }
  for (const cat of catalog) {
    const dbCat = catBySlug.get(cat.slug);
    if (!dbCat) continue;
    const dbSubs = existingSubs.filter((s) => s.category_id === dbCat.id);
    const kept = new Set(cat.subcategories.flatMap((s) => [s.slug, ...(s.renamedFrom ? [s.renamedFrom] : [])]));
    for (const s of dbSubs) {
      if (!kept.has(s.slug)) problems.push(`小類別 ${cat.slug}.${s.slug} 已從 YAML 移除`);
    }
    for (const s of cat.subcategories) {
      const dbSub = findExisting(dbSubs, s.slug, s.renamedFrom);
      if (dbSub && s.renamedFrom && dbSubs.some((x) => x.slug === s.slug) && dbSubs.some((x) => x.slug === s.renamedFrom)) {
        problems.push(`小類別 ${cat.slug}.${s.slug}: 新舊 slug（${s.renamedFrom}）同時存在於資料庫`);
      }
      if (!dbSub) continue;
      const yamlColorIds = new Set(s.colors.map(colorIdOf));
      for (const r of existingColors) {
        if (r.subcategory_id === dbSub.id && !yamlColorIds.has(r.color_id)) {
          problems.push(`小類別 ${cat.slug}.${s.slug} 移除了顏色 ${colorCodeOf(r.color_id)}`);
        }
      }
    }
  }
  if (problems.length) throw new CatalogError(problems);

  // ---------- 大類別 ----------
  const catIds = new Map<string, number>();
  for (const cat of catalog) {
    const dbCat = catBySlug.get(cat.slug);
    if (!dbCat) {
      const { rows } = await db.query<{ id: number }>(
        `INSERT INTO categories (slug, name, sort_order) VALUES ($1, $2, $3) RETURNING id`,
        [cat.slug, cat.name, cat.sortOrder],
      );
      catIds.set(cat.slug, rows[0]!.id);
      log.push(`+ category ${cat.slug}`);
    } else {
      catIds.set(cat.slug, dbCat.id);
      if (dbCat.name !== cat.name || dbCat.sort_order !== cat.sortOrder) {
        await db.query(`UPDATE categories SET name = $2, sort_order = $3 WHERE id = $1`, [
          dbCat.id, cat.name, cat.sortOrder,
        ]);
        log.push(`~ category ${cat.slug}`);
      }
    }
  }

  // ---------- 小類別：先 normal 再 special，special 才能解析 base ----------
  for (const cat of catalog) {
    const categoryId = catIds.get(cat.slug)!;
    const dbSubs = existingSubs.filter((s) => s.category_id === categoryId);
    const subIds = new Map<string, number>();
    const ordered = [...cat.subcategories].sort(
      (a, b) => Number(a.role === 'special') - Number(b.role === 'special'),
    );

    for (const s of ordered) {
      const baseId = s.base ? subIds.get(s.base)! : null;
      const dbSub = findExisting(dbSubs, s.slug, s.renamedFrom);
      let id: number;
      if (!dbSub) {
        const { rows } = await db.query<{ id: number }>(
          `INSERT INTO subcategories (category_id, slug, name, role, base_subcategory_id, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [categoryId, s.slug, s.name, s.role, baseId, s.sortOrder],
        );
        id = rows[0]!.id;
        log.push(`+ subcategory ${cat.slug}.${s.slug}`);
      } else {
        id = dbSub.id;
        if (
          dbSub.slug !== s.slug ||
          dbSub.name !== s.name ||
          dbSub.role !== s.role ||
          dbSub.base_subcategory_id !== baseId ||
          dbSub.sort_order !== s.sortOrder
        ) {
          await db.query(
            `UPDATE subcategories SET slug = $2, name = $3, role = $4, base_subcategory_id = $5, sort_order = $6
             WHERE id = $1`,
            [id, s.slug, s.name, s.role, baseId, s.sortOrder],
          );
          log.push(
            dbSub.slug !== s.slug
              ? `~ subcategory ${cat.slug}.${dbSub.slug} → ${s.slug}`
              : `~ subcategory ${cat.slug}.${s.slug}`,
          );
        }
      }
      subIds.set(s.slug, id);

      for (const code of s.colors) {
        const colorId = colorIdOf(code);
        if (colorSet.has(`${id}:${colorId}`)) continue;
        await db.query(`INSERT INTO subcategory_colors (subcategory_id, color_id) VALUES ($1, $2)`, [id, colorId]);
        log.push(`+ color ${cat.slug}.${s.slug}.${code}`);
      }
    }
  }

  // ---------- 版本 ----------
  const changed = log.length > 0;
  const { rows } = await db.query<{ version: number }>(
    changed
      ? `INSERT INTO catalog_meta (id, version) VALUES (TRUE, 1)
         ON CONFLICT (id) DO UPDATE SET version = catalog_meta.version + 1, updated_at = now()
         RETURNING version`
      : `INSERT INTO catalog_meta (id, version) VALUES (TRUE, 1)
         ON CONFLICT (id) DO UPDATE SET version = catalog_meta.version
         RETURNING version`,
  );
  return { changed, version: rows[0]!.version, log };
}

function findExisting(
  dbSubs: SubcategoryRow[],
  slug: string,
  renamedFrom: string | null,
): SubcategoryRow | undefined {
  return (
    dbSubs.find((s) => s.slug === slug) ??
    (renamedFrom ? dbSubs.find((s) => s.slug === renamedFrom) : undefined)
  );
}
