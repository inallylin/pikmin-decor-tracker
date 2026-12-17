import { existsSync } from 'node:fs'

/** 與 wrangler dev 共用 .dev.vars；已設定環境變數時以環境變數為準 */
const devVar = (name: string): string => {
  if (!process.env[name] && existsSync('.dev.vars')) process.loadEnvFile('.dev.vars')
  const value = process.env[name]
  if (!value) throw new Error(`找不到 ${name}（apps/api/.dev.vars）`)
  return value
}

export const databaseUrl = () => devVar('DATABASE_URL')

/** smoke test 直接簽發 access token，需與 wrangler dev 使用同一把金鑰 */
export const jwtSecret = () => devVar('JWT_SECRET')
