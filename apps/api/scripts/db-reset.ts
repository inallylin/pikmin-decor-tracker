import pg from 'pg'
import { databaseUrl } from './env'

// 草稿階段不使用 migration：清空整個資料庫，再由 drizzle-kit push 依 schema 重建（見 package.json 的 db:reset）。
// 會刪除所有資料（包含使用者與 refresh token），執行後需重新 seed、重新登入。
const db = new pg.Client({ connectionString: databaseUrl() })
await db.connect()
try {
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS drizzle CASCADE;')
  console.log('資料庫已清空')
} finally {
  await db.end()
}
