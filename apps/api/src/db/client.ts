import { neon, Pool } from '@neondatabase/serverless';
import { drizzle as drizzleHttp } from 'drizzle-orm/neon-http';
import { drizzle as drizzleWs } from 'drizzle-orm/neon-serverless';
import * as schema from './schema';

/** 不需要交易的讀取路徑：HTTP driver，單次往返最快 */
export function createHttpDb(databaseUrl: string) {
  return drizzleHttp(neon(databaseUrl), { schema });
}
export type HttpDb = ReturnType<typeof createHttpDb>;

/**
 * 需要互動式交易的寫入路徑：Neon 的 HTTP driver 不支援，
 * 改用 WebSocket Pool，並且在每個請求內建立與關閉。
 */
export async function withPoolDb<T>(
  databaseUrl: string,
  fn: (db: PoolDb) => Promise<T>,
): Promise<T> {
  const pool = new Pool({ connectionString: databaseUrl });
  try {
    return await fn(drizzleWs(pool, { schema }));
  } finally {
    await pool.end();
  }
}
export type PoolDb = ReturnType<typeof drizzleWs<typeof schema>>;
