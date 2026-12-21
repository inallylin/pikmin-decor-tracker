import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid
} from 'drizzle-orm/pg-core'
import { PIKMIN_STATUSES, VARIANT_KINDS } from '@pikmin/shared'

// ---------- 主資料（id 由 seed 指定或組成，所有環境一致；顯示文字由前端翻譯）----------

export const pikminColors = pgTable('pikmin_colors', {
  id: smallint('id').primaryKey(),
  code: text('code').notNull().unique(),
  sortOrder: smallint('sort_order').notNull()
})

export const categories = pgTable('categories', {
  id: text('id').primaryKey(),
  imageUrl: text('image_url'),
  /** 一般盆上能否看出 type（公園、神社為 false）；決定 batch 新增可輸入的列 */
  potShowsType: boolean('pot_shows_type').notNull().default(true),
  sortOrder: integer('sort_order').notNull()
})

export const variantKind = pgEnum('variant_kind', VARIANT_KINDS)

export const variants = pgTable('variants', {
  id: text('id').primaryKey(),
  categoryId: text('category_id')
    .notNull()
    .references(() => categories.id),
  /** 分組 key（官方名稱，例如 'acorn'）；是 variant id 與翻譯 key 的一部分 */
  type: text('type').notNull(),
  /** normal / rare / event，同一個 type 內一致 */
  kind: variantKind('kind').notNull(),
  colorId: smallint('color_id')
    .notNull()
    .references(() => pikminColors.id),
  imageUrl: text('image_url'),
  /** category 內的順序 */
  sortOrder: integer('sort_order').notNull()
})

/** 主資料版本：seed 有任何變動就加一；/api/categories 的 ETag 以此與使用者的 progress_rev 組成 */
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

/** 一台裝置（一次登入）一筆；刪除資料列 = 撤銷 */
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    /** 隨機 token 的 SHA-256（資料庫外洩時無法直接使用） */
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** 每次換發更新；超過 REFRESH_TOKEN_IDLE_DAYS 未使用即失效 */
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [index('refresh_tokens_user_idx').on(t.userId)]
)

// ---------- 使用者資料 ----------

export const pikminStatus = pgEnum('pikmin_status', PIKMIN_STATUSES)

/** 使用者擁有的每一隻皮克敏；刪除為軟刪除（deleted_at），增量同步才能傳到其他裝置 */
export const pikmins = pgTable(
  'pikmins',
  {
    /** 前端產生 */
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** 建立後不可修改 */
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id),
    /** normal 或 event type；variant_id 有值時與 variant 一致（由服務層回寫）。type 沒有獨立的表，不設外鍵 */
    type: text('type'),
    /** variant_id 有值時與 variant 的顏色一致（由服務層回寫） */
    colorId: smallint('color_id').references(() => pikminColors.id),
    variantId: text('variant_id').references(() => variants.id),
    status: pikminStatus('status').notNull(),
    name: text('name').notNull().default(''),
    location: text('location').notNull().default(''),
    remark: text('remark').notNull().default(''),
    /** R2 物件 key，上傳流程待設計 */
    photoKey: text('photo_key'),
    foundAt: timestamp('found_at', { withTimezone: true }).notNull(),
    /** 有值 = 已野放 */
    releasedAt: timestamp('released_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true })
  },
  t => [
    index('pikmins_user_category_idx').on(t.userId, t.categoryId),
    check('pikmins_variant_has_type_color', sql`variant_id IS NULL OR (color_id IS NOT NULL AND type IS NOT NULL)`),
    check('pikmins_decor_has_variant', sql`status <> 'decor' OR variant_id IS NOT NULL`)
  ]
)

/** 解鎖紀錄：只由系統自動寫入；有資料列 = 已解鎖，鎖回時刪除 */
export const userUnlocks = pgTable(
  'user_unlocks',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id),
    unlockedAt: timestamp('unlocked_at', { withTimezone: true }).notNull().defaultNow()
  },
  t => [primaryKey({ columns: [t.userId, t.categoryId] })]
)
