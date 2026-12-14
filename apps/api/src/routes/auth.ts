import { eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { finishLogin, startLogin, type LoginState } from '../auth/google';
import { createHttpDb } from '../db/client';
import { sessions } from '../db/schema';
import type { AppEnv } from '../env';
import {
  SESSION_TTL_DAYS,
  clearSessionCookie,
  generateSessionToken,
  getSessionToken,
  hashSessionToken,
  isSecure,
  setSessionCookie,
} from '../middleware/session';

const LOGIN_COOKIE = 'oauth_google';
const LOGIN_COOKIE_PATH = '/api/auth/google';
const LOGIN_TTL_SECONDS = 10 * 60;

/** 只接受站內相對路徑，避免 open redirect */
function safeReturnTo(value: string | undefined): string {
  return value && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\')
    ? value
    : '/';
}

export const authRoutes = new Hono<AppEnv>()
  /** 導向 Google 登入頁。?returnTo=/path 指定登入後回到哪一頁 */
  .get('/google', async (c) => {
    const { url, loginState } = await startLogin(c.env, safeReturnTo(c.req.query('returnTo')));
    setCookie(c, LOGIN_COOKIE, JSON.stringify(loginState), {
      httpOnly: true,
      secure: isSecure(c.env),
      // 必須是 Lax：從 Google 導回來是跨站的頂層 GET 導覽
      sameSite: 'Lax',
      path: LOGIN_COOKIE_PATH,
      maxAge: LOGIN_TTL_SECONDS,
    });
    return c.redirect(url.href, 302);
  })

  .get('/google/callback', async (c) => {
    const fail = (reason: string) =>
      c.redirect(new URL(`/?login_error=${encodeURIComponent(reason)}`, c.env.WEB_ORIGIN).href, 302);

    const raw = getCookie(c, LOGIN_COOKIE);
    deleteCookie(c, LOGIN_COOKIE, { path: LOGIN_COOKIE_PATH, secure: isSecure(c.env) });

    // 使用者在 Google 頁面按取消
    if (c.req.query('error')) return fail(c.req.query('error') ?? 'denied');
    if (!raw) return fail('expired');

    let loginState: LoginState;
    try {
      loginState = JSON.parse(raw) as LoginState;
    } catch {
      return fail('invalid_state');
    }

    let identity;
    try {
      identity = await finishLogin(c.env, new URL(c.req.url), loginState);
    } catch (err) {
      console.error('Google login failed', err);
      return fail('verification_failed');
    }

    // 建立或更新使用者並建立 session：單一 SQL，一次往返
    const token = generateSessionToken();
    const sessionId = await hashSessionToken(token);
    const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
    const db = createHttpDb(c.env.DATABASE_URL);
    await db.execute(sql`
      WITH u AS (
        INSERT INTO users (google_sub, email, display_name)
        VALUES (${identity.sub}, ${identity.email}, ${identity.name})
        ON CONFLICT (google_sub) DO UPDATE
          SET email = EXCLUDED.email, display_name = EXCLUDED.display_name
        RETURNING id
      )
      INSERT INTO sessions (id, user_id, expires_at)
      SELECT ${sessionId}, u.id, ${expiresAt.toISOString()}::timestamptz FROM u
    `);

    setSessionCookie(c, token, expiresAt);
    return c.redirect(new URL(loginState.returnTo, c.env.WEB_ORIGIN).href, 302);
  })

  .post('/logout', async (c) => {
    const token = getSessionToken(c);
    if (token) {
      const db = createHttpDb(c.env.DATABASE_URL);
      await db.delete(sessions).where(eq(sessions.id, await hashSessionToken(token)));
    }
    clearSessionCookie(c);
    return c.body(null, 204);
  });
