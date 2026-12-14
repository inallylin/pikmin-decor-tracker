import { and, eq, gt, sql } from 'drizzle-orm';
import { getCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';
import { createHttpDb } from '../db/client';
import { sessions } from '../db/schema';
import type { AppEnv } from '../env';

export const SESSION_COOKIE = 'sid';
export const SESSION_TTL_DAYS = 30;

/** sessions.id 存的是 token 的 SHA-256，資料庫外洩時無法直接拿來登入 */
export async function hashSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/** 從 cookie 取得 session，把 userId 放進 context；之後一律用 c.get('userId') */
export const requireSession = createMiddleware<AppEnv>(async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) throw new HTTPException(401, { message: 'Not signed in' });

  const db = createHttpDb(c.env.DATABASE_URL);
  const [row] = await db
    .select({ userId: sessions.userId })
    .from(sessions)
    .where(and(eq(sessions.id, await hashSessionToken(token)), gt(sessions.expiresAt, sql`now()`)))
    .limit(1);
  if (!row) throw new HTTPException(401, { message: 'Session expired' });

  c.set('userId', row.userId);
  await next();
});
