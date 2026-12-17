import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { applyCatalog } from './apply'
import { CatalogError, loadCatalog } from './catalog'

const ENV_PATH = fileURLToPath(new URL('../.env', import.meta.url))
if (existsSync(ENV_PATH)) process.loadEnvFile(ENV_PATH)

/** seed/ 目錄下的所有 *.yaml */
const CATALOG_DIR = fileURLToPath(new URL('..', import.meta.url))

const main = async () => {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('請設定 DATABASE_URL（可放在 seed/.env）')

  const catalog = await loadCatalog(CATALOG_DIR)
  const pool = new pg.Pool({ connectionString: url })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await applyCatalog(client, catalog)
    await client.query('COMMIT')
    for (const line of result.log) console.log(line)
    console.log(
      result.changed
        ? `主資料已更新，catalog version = ${result.version}`
        : `主資料沒有變動，catalog version = ${result.version}`
    )
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
    await pool.end()
  }
}

main().catch((err) => {
  console.error(err instanceof CatalogError ? err.message : err)
  process.exit(1)
})
