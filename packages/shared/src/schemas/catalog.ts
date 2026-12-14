import { z } from 'zod';
import { ColorCodeSchema, SubcategoryRoleSchema } from './common';

export const CatalogSubcategorySchema = z.object({
  id: z.number().int(),
  slug: z.string(),
  /** 大類別只有一個 normal 小類別時可為 null */
  name: z.string().nullable(),
  role: SubcategoryRoleSchema,
  /** special 指向對應的一般小類別 */
  baseSubcategoryId: z.number().int().nullable(),
  sortOrder: z.number().int(),
  colors: z.array(ColorCodeSchema),
});
export type CatalogSubcategory = z.infer<typeof CatalogSubcategorySchema>;

export const CatalogCategorySchema = z.object({
  id: z.number().int(),
  slug: z.string(),
  name: z.string(),
  sortOrder: z.number().int(),
  subcategories: z.array(CatalogSubcategorySchema),
});
export type CatalogCategory = z.infer<typeof CatalogCategorySchema>;

export const CatalogSchema = z.object({
  version: z.number().int(),
  categories: z.array(CatalogCategorySchema),
});
export type Catalog = z.infer<typeof CatalogSchema>;
