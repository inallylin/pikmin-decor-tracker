import { and, eq, gt, sql } from 'drizzle-orm'
import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { createMiddleware } from 'hono/factory'
import { HTTPException } from 'hono/http-exception'
import { createHttpDb } from '../db/client'
import { sessions } from '../db/schema'
import type { AppEnv, Bindings } from '../env'

export const SESSION_TTL_DAYS = 30

/** 前端是 https 時才加 Secure；本機開發（http://localhost）不加 */
export function isSecure(env: Bindings): boolean {
  return env.WEB_ORIGIN.startsWith('https://')
}

/** 正式環境使用 __Host- 前綴：強制 Secure、Path=/、不可設定 Domain */
export function sessionCookieName(env: Bindings): string {
  return isSecure(env) ? '__Host-sid' : 'sid'
}

/** sessions.id 存的是 token 的 SHA-256，資料庫外洩時無法直接拿來登入 */
export async function hashSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

export function generateSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

export function setSessionCookie(c: Context<AppEnv>, token: string, expiresAt: Date) {
  setCookie(c, sessionCookieName(c.env), token, {
    httpOnly: true,
    secure: isSecure(c.env),
    sameSite: 'Lax',
    path: '/',
    expires: expiresAt
  })
}

export function clearSessionCookie(c: Context<AppEnv>) {
  deleteCookie(c, sessionCookieName(c.env), { path: '/', secure: isSecure(c.env) })
}

export function getSessionToken(c: Context<AppEnv>): string | undefined {
  return getCookie(c, sessionCookieName(c.env))
}

/** 從 cookie 取得有效 session 的 userId；沒有或已過期時回傳 null */
export async function findSessionUserId(c: Context<AppEnv>): Promise<string | null> {
  const token = getSessionToken(c)
  if (!token) return null
  const db = createHttpDb(c.env.DATABASE_URL)
  const [row] = await db
    .select({ userId: sessions.userId })
    .from(sessions)
    .where(and(eq(sessions.id, await hashSessionToken(token)), gt(sessions.expiresAt, sql`now()`)))
    .limit(1)
  if (!row) clearSessionCookie(c)
  return row?.userId ?? null
}

/** 必須登入：把 userId 放進 context；之後一律用 c.get('userId') */
export const requireSession = createMiddleware<AppEnv>(async (c, next) => {
  const userId = await findSessionUserId(c)
  if (!userId) throw new HTTPException(401, { message: 'Not signed in' })
  c.set('userId', userId)
  await next()
})
