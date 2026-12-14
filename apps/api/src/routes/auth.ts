import { Hono } from 'hono';
import type { AppEnv } from '../env';

/**
 * Google OAuth 登入。
 * TODO: Hono 上使用的 OAuth 函式庫尚未決定（見 CLAUDE.md「待決定」）。
 * 登入成功後：upsert users（以 google_sub），建立 session（存 token 雜湊），
 * 設定 httpOnly / Secure / SameSite cookie。
 */
export const authRoutes = new Hono<AppEnv>()
  .get('/google', (c) => c.json({ error: 'Not implemented' }, 501))
  .get('/google/callback', (c) => c.json({ error: 'Not implemented' }, 501))
  .post('/logout', (c) => c.json({ error: 'Not implemented' }, 501));
