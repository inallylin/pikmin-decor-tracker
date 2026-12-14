import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { z } from 'zod';
import { COLOR_CODES, ColorCodeSchema, SubcategoryRoleSchema, type ColorCode } from '@pikmin/shared';

const SlugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'slug 只能用小寫英數與連字號');

const SubcategoryYaml = z.strictObject({
  slug: SlugSchema,
  name: z.string().min(1).optional(),
  role: SubcategoryRoleSchema.default('normal'),
  base: SlugSchema.optional(),
  colors: z.array(ColorCodeSchema).min(1).optional(),
  renamed_from: SlugSchema.optional(),
});

const CategoryYaml = z.strictObject({
  slug: SlugSchema,
  name: z.string().min(1),
  /** 撰寫捷徑：只在省略 subcategories 時套用到自動建立的未命名小類別 */
  colors: z.array(ColorCodeSchema).min(1).optional(),
  subcategories: z.array(SubcategoryYaml).min(1).optional(),
});

const CatalogYaml = z.strictObject({
  colors: z.array(ColorCodeSchema),
  categories: z.array(CategoryYaml),
});

export interface SeedSubcategory {
  slug: string;
  name: string | null;
  role: 'normal' | 'special';
  base: string | null;
  colors: ColorCode[];
  renamedFrom: string | null;
  sortOrder: number;
}

export interface SeedCategory {
  slug: string;
  name: string;
  sortOrder: number;
  subcategories: SeedSubcategory[];
}

export const DEFAULT_SUBCATEGORY_SLUG = 'main';

/** 解析 YAML、展開預設值，並驗證 schema 無法表達的規則。有錯誤時一次列出全部。 */
export function parseCatalog(source: string): SeedCategory[] {
  const raw = CatalogYaml.parse(parse(source));
  const errors: string[] = [];

  if (raw.colors.join() !== COLOR_CODES.join()) {
    errors.push(`colors 必須是 [${COLOR_CODES.join(', ')}]（顏色固定 8 種，順序即 id）`);
  }

  const seenCategories = new Set<string>();
  const result = raw.categories.map((cat, ci): SeedCategory => {
    const where = `categories.${cat.slug}`;
    if (seenCategories.has(cat.slug)) errors.push(`${where}: slug 重複`);
    seenCategories.add(cat.slug);

    if (cat.subcategories && cat.colors) {
      errors.push(`${where}: 有 subcategories 時 colors 必須寫在各小類別上`);
    }

    const subsYaml = cat.subcategories ?? [
      { slug: DEFAULT_SUBCATEGORY_SLUG, role: 'normal' as const, colors: cat.colors },
    ];

    const subs = subsYaml.map(
      (s, si): SeedSubcategory => ({
        slug: s.slug,
        name: s.name ?? null,
        role: s.role,
        base: s.base ?? null,
        colors: dedupe(s.colors ?? [...COLOR_CODES], `${where}.${s.slug}`, errors),
        renamedFrom: s.renamed_from ?? null,
        sortOrder: si + 1,
      }),
    );

    const slugs = new Set<string>();
    for (const s of subs) {
      if (slugs.has(s.slug)) errors.push(`${where}.${s.slug}: slug 重複`);
      slugs.add(s.slug);
    }
    for (const s of subs) {
      if (s.renamedFrom && slugs.has(s.renamedFrom)) {
        errors.push(`${where}.${s.slug}: renamed_from "${s.renamedFrom}" 仍是現有的小類別 slug`);
      }
    }
    if (new Set(subs.flatMap((s) => (s.renamedFrom ? [s.renamedFrom] : []))).size !==
        subs.filter((s) => s.renamedFrom).length) {
      errors.push(`${where}: 多個小類別使用同一個 renamed_from`);
    }

    const normals = subs.filter((s) => s.role === 'normal');
    if (normals.length === 0) errors.push(`${where}: 至少需要一個 normal 小類別`);
    if (normals.length >= 2) {
      for (const s of normals) {
        if (!s.name) errors.push(`${where}.${s.slug}: 大類別有兩個以上 normal 時必須有 name`);
      }
    }

    for (const s of subs) {
      const w = `${where}.${s.slug}`;
      if (s.role === 'special') {
        if (!s.name) errors.push(`${w}: special 必須有 name`);
        if (!s.base) {
          errors.push(`${w}: special 必須以 base 指定對應的一般小類別`);
        } else if (!normals.some((n) => n.slug === s.base)) {
          errors.push(`${w}: base "${s.base}" 必須是同一個大類別的 normal 小類別`);
        }
      } else if (s.base) {
        errors.push(`${w}: 只有 special 可以設定 base`);
      }
    }

    return { slug: cat.slug, name: cat.name, sortOrder: ci + 1, subcategories: subs };
  });

  if (errors.length) throw new CatalogError(errors);
  return result;
}

export async function loadCatalog(path: string): Promise<SeedCategory[]> {
  return parseCatalog(await readFile(path, 'utf8'));
}

export class CatalogError extends Error {
  constructor(readonly problems: string[]) {
    super(`主資料有 ${problems.length} 個問題：\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  }
}

function dedupe(colors: ColorCode[], where: string, errors: string[]): ColorCode[] {
  if (new Set(colors).size !== colors.length) errors.push(`${where}: colors 有重複`);
  return [...new Set(colors)];
}
