import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  check,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
  type AnyPgColumn
} from 'drizzle-orm/pg-core'

// ---------- 主資料（id 由 seed 指定，所有環境一致）----------

export const pikminColors = pgTable('pikmin_colors', {
  id: smallint('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  sortOrder: smallint('sort_order').notNull()
})

export const categories = pgTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  imageUrl: text('image_url'),
  sortOrder: integer('sort_order').notNull()
})

export const decorTypeRole = pgEnum('decor_type_role', ['normal', 'special'])

export const decorTypes = pgTable(
  'decor_types',
  {
    id: text('id').primaryKey(),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id),
    /** category 只有一個 normal 時可為 NULL */
    name: text('name'),
    role: decorTypeRole('role').notNull().default('normal'),
    /** special 指向對應的 normal decorType */
    baseDecorTypeId: text('base_decor_type_id').references((): AnyPgColumn => decorTypes.id),
    /** category 內的順序 */
    sortOrder: integer('sort_order').notNull()
  },
  () => [
    check('decor_types_base_only_for_special', sql`role = 'special' OR base_decor_type_id IS NULL`)
  ]
)

export const variants = pgTable('variants', {
  id: text('id').primaryKey(),
  decorTypeId: text('decor_type_id')
    .notNull()
    .references(() => decorTypes.id),
  /** 短文字，不檢查 */
  name: text('name'),
  colorId: smallint('color_id')
    .notNull()
    .references(() => pikminColors.id),
  imageUrl: text('image_url'),
  /** decorType 內的順序 */
  sortOrder: integer('sort_order').notNull()
})

/** 主資料版本：seed 有任何變動就加一，/api/catalog 以此作為 ETag */
export const catalogMeta = pgTable(
  'catalog_meta',
  {
    id: boolean('id').primaryKey().default(true),
    version: integer('version').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  () => [check('catalog_meta_singleton', sql`id`)]
)

// ---------- 使用者 ----------

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  googleSub: text('google_sub').notNull().unique(),
  email: text('email'),
  displayName: text('display_name'),
  progressRev: bigint('progress_rev', { mode: 'number' }).notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
})

export const sessions = pgTable('sessions', {
  /** 隨機 token 的雜湊 */
  id: text('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull()
})

/** 稀疏儲存：沒有資料列 = 全部為 0 */
export const userProgress = pgTable(
  'user_progress',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    variantId: text('variant_id')
      .notNull()
      .references(() => variants.id),
    potCount: integer('pot_count').notNull().default(0),
    sproutCount: integer('sprout_count').notNull().default(0),
    decorCount: integer('decor_count').notNull().default(0),
    /** 寫入時設為使用者新的 progress_rev */
    rev: bigint('rev', { mode: 'number' }).notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [
    primaryKey({ columns: [t.userId, t.variantId] }),
    check('user_progress_pot_count_nonneg', sql`pot_count >= 0`),
    check('user_progress_sprout_count_nonneg', sql`sprout_count >= 0`),
    check('user_progress_decor_count_nonneg', sql`decor_count >= 0`)
  ]
)

export const unlockSource = pgEnum('unlock_source', ['auto', 'manual'])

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
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id),
    source: unlockSource('source').notNull(),
    unlockedAt: timestamp('unlocked_at', { withTimezone: true }).notNull().defaultNow(),
    /** 手動取消用軟刪除，增量同步才能傳到其他裝置 */
    revoked: boolean('revoked').notNull().default(false),
    /** 與 user_progress 共用 progress_rev，供增量同步 */
    rev: bigint('rev', { mode: 'number' }).notNull().default(0)
  },
  (t) => [primaryKey({ columns: [t.userId, t.categoryId] })]
)

/** 操作冪等性紀錄，定期清除 30 天前的資料 */
export const appliedOps = pgTable(
  'applied_ops',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    opId: uuid('op_id').notNull(),
    appliedAt: timestamp('applied_at', { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [primaryKey({ columns: [t.userId, t.opId] })]
)
