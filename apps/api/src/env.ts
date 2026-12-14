/**
 * 執行環境設定。刻意定義成一般介面而非 Workers 專屬型別，
 * 日後搬到 Node（Fly.io）時由 process.env 組出同樣的物件即可。
 */
export interface Bindings {
  DATABASE_URL: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  /** 前端網址，用於 CORS 與登入後導回 */
  WEB_ORIGIN: string;
}

export interface Variables {
  /** 由 requireSession 從 session 取得；絕不從請求內容讀取 user_id */
  userId: string;
}

export interface AppEnv {
  Bindings: Bindings;
  Variables: Variables;
}
