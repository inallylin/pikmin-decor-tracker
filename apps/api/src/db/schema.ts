import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  foreignKey,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

// ---------- 主資料 ----------

export const pikminColors = pgTable('pikmin_colors', {
  id: smallint('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  sortOrder: smallint('sort_order').notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull(),
});

export const subcategoryRole = pgEnum('subcategory_role', ['normal', 'special']);

export const subcategories = pgTable(
  'subcategories',
  {
    id: serial('id').primaryKey(),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id),
    slug: text('slug').notNull(),
    /** 大類別只有一個 normal 時可為 NULL */
    name: text('name'),
    role: subcategoryRole('role').notNull().default('normal'),
    /** special 指向對應的一般小類別 */
    baseSubcategoryId: integer('base_subcategory_id').references(
      (): AnyPgColumn => subcategories.id,
    ),
    sortOrder: integer('sort_order').notNull(),
  },
  (t) => [
    unique('subcategories_category_id_slug_unique').on(t.categoryId, t.slug),
    check(
      'subcategories_base_only_for_special',
      sql`role = 'special' OR base_subcategory_id IS NULL`,
    ),
  ],
);

/** 主資料版本：seed 有任何變動就加一，/api/catalog 以此作為 ETag */
export const catalogMeta = pgTable(
  'catalog_meta',
  {
    id: boolean('id').primaryKey().default(true),
    version: integer('version').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  () => [check('catalog_meta_singleton', sql`id`)],
);

export const subcategoryColors = pgTable(
  'subcategory_colors',
  {
    subcategoryId: integer('subcategory_id')
      .notNull()
      .references(() => subcategories.id),
    colorId: smallint('color_id')
      .notNull()
      .references(() => pikminColors.id),
  },
  (t) => [primaryKey({ columns: [t.subcategoryId, t.colorId] })],
);

// ---------- 使用者 ----------

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  googleSub: text('google_sub').notNull().unique(),
  email: text('email'),
  displayName: text('display_name'),
  progressRev: bigint('progress_rev', { mode: 'number' }).notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable('sessions', {
  /** 隨機 token 的雜湊 */
  id: text('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

/** 稀疏儲存：沒有資料列 = 全部為 0 */
export const userProgress = pgTable(
  'user_progress',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    subcategoryId: integer('subcategory_id').notNull(),
    colorId: smallint('color_id').notNull(),
    potCount: integer('pot_count').notNull().default(0),
    sproutCount: integer('sprout_count').notNull().default(0),
    decorCount: integer('decor_count').notNull().default(0),
    /** 寫入時設為使用者新的 progress_rev */
    rev: bigint('rev', { mode: 'number' }).notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.subcategoryId, t.colorId] }),
    foreignKey({
      name: 'user_progress_subcategory_color_fk',
      columns: [t.subcategoryId, t.colorId],
      foreignColumns: [subcategoryColors.subcategoryId, subcategoryColors.colorId],
    }),
    check('user_progress_pot_count_nonneg', sql`pot_count >= 0`),
    check('user_progress_sprout_count_nonneg', sql`sprout_count >= 0`),
    check('user_progress_decor_count_nonneg', sql`decor_count >= 0`),
  ],
);

export const unlockSource = pgEnum('unlock_source', ['auto', 'manual']);

/**
 * 解鎖紀錄：一旦寫入即永久保留（除非使用者手動取消）。
 * 自動解鎖：ON CONFLICT DO UPDATE SET revoked = FALSE WHERE user_unlocks.revoked
 */
export const userUnlocks = pgTable(
  'user_unlocks',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id),
    source: unlockSource('source').notNull(),
    unlockedAt: timestamp('unlocked_at', { withTimezone: true }).notNull().defaultNow(),
    /** 手動取消用軟刪除，增量同步才能傳到其他裝置 */
    revoked: boolean('revoked').notNull().default(false),
    /** 與 user_progress 共用 progress_rev，供增量同步 */
    rev: bigint('rev', { mode: 'number' }).notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.categoryId] })],
);

/** 操作冪等性紀錄，定期清除 30 天前的資料 */
export const appliedOps = pgTable(
  'applied_ops',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    opId: uuid('op_id').notNull(),
    appliedAt: timestamp('applied_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.opId] })],
);
