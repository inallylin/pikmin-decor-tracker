import { existsSync } from 'node:fs'

/** 與 wrangler dev 共用 .dev.vars；已設定環境變數時以環境變數為準 */
export function databaseUrl(): string {
  if (!process.env.DATABASE_URL && existsSync('.dev.vars')) process.loadEnvFile('.dev.vars')
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('找不到 DATABASE_URL（apps/api/.dev.vars）')
  return url
}
