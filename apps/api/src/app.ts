import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv } from './env';
import { authRoutes } from './routes/auth';
import { catalogRoutes } from './routes/catalog';
import { meRoutes } from './routes/me';

/**
 * 與執行環境無關的 Hono app。Workers 入口在 index.ts；
 * 搬到 Node 時改用 @hono/node-server 啟動同一個 app。
 */
export function createApp() {
  const app = new Hono<AppEnv>();

  app.use('/api/*', async (c, next) =>
    cors({ origin: c.env.WEB_ORIGIN, credentials: true })(c, next),
  );

  app.onError((err, c) => {
    if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
    console.error(err);
    return c.json({ error: 'Internal Server Error' }, 500);
  });

  const routes = app
    .route('/api/auth', authRoutes)
    .route('/api/catalog', catalogRoutes)
    .route('/api/me', meRoutes);

  return routes;
}

export type AppType = ReturnType<typeof createApp>;
