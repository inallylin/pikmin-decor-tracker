import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// 與 wrangler dev 共用 .dev.vars；已設定環境變數時以環境變數為準
if (!process.env.DATABASE_URL && existsSync('.dev.vars')) process.loadEnvFile('.dev.vars');

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
  strict: true,
});
