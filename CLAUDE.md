# 皮克敏飾品收藏追蹤器

追蹤 Pikmin Bloom 飾品皮克敏的收集進度。需要多裝置同步、多使用者，進度一律存在後端。

## 技術選型（已定案）

| 項目 | 選定 |
|---|---|
| 前端 | Vue 3 + TypeScript，部署於 Cloudflare Pages |
| UI 元件 | Naive UI（個別 import，不用自動 import 外掛） |
| 前端狀態 | Pinia |
| 離線佇列 | IndexedDB（`idb`） |
| 後端 | Hono（TypeScript），部署於 Cloudflare Workers Free |
| 資料庫 | PostgreSQL，Neon Free（新加坡區域） |
| ORM | Drizzle（搭配 Neon serverless driver） |
| 驗證 | Zod，schema 放在 `packages/shared`，前後端共用 |
| 登入 | Google OAuth（`openid-client` v6）+ httpOnly / Secure / SameSite cookie session |
| 套件管理 | pnpm workspace |
| Lint | ESLint flat config（根目錄 `eslint.config.js`，全 monorepo 共用） |

不使用 Fastify：Workers 不是 Node.js 環境。後端程式碼應保持可攜，日後可能搬到 Node 主機（Fly.io），避免依賴 Workers 專屬 API 到無法替換的程度。

- 登入使用 `openid-client` 而非 Better Auth 等框架：只負責取得 Google 身分，`users`、`sessions` 維持本文件的設計。
- TypeScript 固定 6.x（`pnpm-workspace.yaml` overrides）：vue-tsc 尚不支援 TypeScript 7。

## 程式碼慣例

- 風格依 ESLint：不加分號、單引號、無尾逗號、縮排 2。修改後執行 `pnpm lint`（可用 `pnpm lint:fix`）。
- `apps/web/src` 一律以 `@/` 絕對路徑 import，禁止 `./`、`../`（ESLint 強制）。
- `apps/api` 的 tsconfig 分為 `tsconfig.app.json`（Worker，無 Node 型別）與 `tsconfig.node.json`（`drizzle.config.ts`）。
- 服務層（`apps/api/src/services`）不依賴 HTTP 框架，以錯誤類別表示失敗，由 `app.onError` 統一轉成狀態碼。
- 寫入 IndexedDB 前一律轉成純資料（Vue reactive Proxy 無法 structured clone），集中在 `apps/web/src/lib/localdb.ts` 處理。

## 專案結構

```
apps/web        Vue 前端
  src/stores      Pinia store（auth、catalog、progress：同步引擎）
  src/lib         IndexedDB 存取、樂觀更新的純函式
  src/components  元件；src/pages 頁面
apps/api        Hono 後端（Workers）
  src/routes      路由（只負責驗證輸入與開交易）
  src/services    商業邏輯（進度、解鎖）與錯誤類別
  drizzle/        migration（由 schema 產生）
packages/shared Zod schema、型別、顏色常數、完成判定與操作套用函式
seed/           主資料 YAML 與 seed 腳本
```

## 開發

- 機密：`apps/api/.dev.vars`（`DATABASE_URL`、`GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`）、`seed/.env`（`DATABASE_URL`）。修改 `.dev.vars` 後需重啟 wrangler。
- 啟動：`pnpm dev:api`（wrangler，:8787）、`pnpm dev:web`（Vite，:5173，`/api` 轉給 wrangler）。
- 資料庫：`pnpm db:generate`（改 schema 後產生 migration）、`pnpm db:migrate`、`pnpm seed`。
- 檢查：`pnpm lint`、`pnpm typecheck`、`pnpm test`。

## 領域規則

- 兩層結構：大類別（category）→ 小類別（subcategory），深度固定不擴充。一個大類別可有任意多個小類別。
- 小類別以 `role` 欄位區分角色（注意：不是小類別本身的種類，小類別數量不受限）：
  - `normal`：一般小類別，例如森林的「橡栗」「鍬形蟲」。遊戲中沒有小類別的大類別（例如壽司餐廳），也有一個 normal 小類別，name 為 NULL
  - `special`：大類別完成後解鎖的特殊小類別，例如「稀有-橡栗」。一個大類別可以有零到多個，以 `base_subcategory_id` 指向對應的一般小類別
- 皮克敏顏色固定 8 種：紅 red、黃 yellow、藍 blue、紫 purple、白 white、粉 pink、灰 gray、冰 ice。
- 可用顏色跟著小類別，不跟著大類別。每個小類別可用的顏色不一定是 8 種，以 `subcategory_colors` 明確記錄。
- 每個（使用者, 小類別, 顏色）記錄三個數量：盆 pot、苗 sprout、裝飾 decor。狀態推進：盆 → 苗 → 裝飾。

### 主資料會隨遊戲更新變動

以下情況都只需修改 seed，不改 schema：

- 新增大類別、新增一般小類別
- 新增特殊小類別（例如麵包店日後追加「稀有-糕點」）
- 替小類別補上顏色（例如目前暫時沒有白色，之後追加）

### 範例

- 森林：一般「橡栗」「鍬形蟲」皆八色；兩者完成後解鎖特殊「稀有-橡栗」「稀有-鍬形蟲」
- 麵包店：一般「法國麵包」「糕點」；完成後只解鎖「稀有-法國麵包」，目前沒有「稀有-糕點」
- 壽司餐廳：只有一個未命名的 normal 小類別，七色（缺冰）
- 學院：只有一個未命名的 normal 小類別，三色（紅黃藍）

### 只有一個 normal 小類別的大類別

- 前端判斷：大類別下只有一個 normal 小類別時，直接展開並且不顯示小類別名稱（special 不列入計算，另外顯示）。
- 遊戲更新時，原本唯一的小類別可能被命名成正式的小類別。例如麵包店原本只有一個未命名小類別，新增「糕點」後，原本的小類別被命名為「法國麵包」。這是同一個小類別改名，id 不變，使用者進度自然保留。

### 完成判定（即時計算，不存欄位）

- 小類別完成 = 每個可用顏色的 `decor_count >= 1`
- 大類別完成 = 所有 `normal` 小類別都完成

### 解鎖判定（永久記錄）

- 遊戲規則：一旦解鎖就永久維持，遊戲更新新增小類別或顏色時不會重新鎖住。
- 解鎖以大類別為單位，記錄在 `user_unlocks`。特殊小類別解鎖 = 所屬大類別有解鎖紀錄。
- 日後新增的特殊小類別，在已解鎖的大類別中直接視為已解鎖。
- 每次寫入進度（ops、直接設定、匯入）時，在同一個交易內檢查受影響的大類別是否完成，完成即寫入 `user_unlocks`（`ON CONFLICT DO NOTHING`，`source = 'auto'`）。
- 降低數量導致大類別不再完成時，不移除解鎖紀錄。
- 使用者可手動解鎖（遊戲中已解鎖但資料未達新條件）或取消解鎖（修正手誤），`source = 'manual'`。
- 未解鎖的特殊小類別：後端仍允許寫入進度，由前端顯示鎖定狀態。

## 資料模型

```sql
CREATE TABLE pikmin_colors (
  id SMALLINT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  sort_order SMALLINT NOT NULL
);

CREATE TABLE categories (
  id SERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  sort_order INT NOT NULL
);

CREATE TYPE subcategory_role AS ENUM ('normal', 'special');

CREATE TABLE subcategories (
  id SERIAL PRIMARY KEY,
  category_id INT NOT NULL REFERENCES categories(id),
  slug TEXT NOT NULL,
  name TEXT,                      -- 大類別只有一個 normal 時可為 NULL
  role subcategory_role NOT NULL DEFAULT 'normal',
  base_subcategory_id INT REFERENCES subcategories(id),  -- special 指向對應的一般小類別
  sort_order INT NOT NULL,
  UNIQUE (category_id, slug),
  CHECK (role = 'special' OR base_subcategory_id IS NULL)
);
-- 由 seed 腳本驗證：
--   base_subcategory_id 必須屬於同一個大類別且 role 為 normal
--   大類別有兩個以上 normal 時，每個 normal 都必須有 name
--   special 一律必須有 name

-- 主資料版本：seed 有任何變動就加一，/api/catalog 以此作為 ETag
CREATE TABLE catalog_meta (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  version INT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE subcategory_colors (
  subcategory_id INT NOT NULL REFERENCES subcategories(id),
  color_id SMALLINT NOT NULL REFERENCES pikmin_colors(id),
  PRIMARY KEY (subcategory_id, color_id)
);

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub TEXT UNIQUE NOT NULL,
  email TEXT,
  display_name TEXT,
  progress_rev BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,            -- 隨機 token 的雜湊
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

-- 稀疏儲存：沒有資料列 = 全部為 0
CREATE TABLE user_progress (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subcategory_id INT NOT NULL,
  color_id SMALLINT NOT NULL,
  pot_count INT NOT NULL DEFAULT 0 CHECK (pot_count >= 0),
  sprout_count INT NOT NULL DEFAULT 0 CHECK (sprout_count >= 0),
  decor_count INT NOT NULL DEFAULT 0 CHECK (decor_count >= 0),
  rev BIGINT NOT NULL DEFAULT 0,  -- 寫入時設為使用者新的 progress_rev
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, subcategory_id, color_id),
  FOREIGN KEY (subcategory_id, color_id)
    REFERENCES subcategory_colors(subcategory_id, color_id)
);

-- 解鎖紀錄：一旦寫入即永久保留（除非使用者手動取消）
CREATE TYPE unlock_source AS ENUM ('auto', 'manual');

CREATE TABLE user_unlocks (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id INT NOT NULL REFERENCES categories(id),
  source unlock_source NOT NULL,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked BOOLEAN NOT NULL DEFAULT FALSE,  -- 手動取消用軟刪除，增量同步才能傳到其他裝置
  rev BIGINT NOT NULL DEFAULT 0,  -- 與 user_progress 共用 progress_rev，供增量同步
  PRIMARY KEY (user_id, category_id)
);
-- 自動解鎖：ON CONFLICT DO UPDATE SET revoked = FALSE WHERE user_unlocks.revoked
-- （取消後若資料再次達成完成條件，會自動重新解鎖）

-- 操作冪等性紀錄，定期清除 30 天前的資料
CREATE TABLE applied_ops (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  op_id UUID NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, op_id)
);
```

## 同步策略

- 前端送出「操作」（增減、推進），不送絕對值，避免多裝置互相覆蓋。
- 每個操作帶前端產生的 UUID `opId`，伺服器以 `applied_ops` 去重，重送安全。
- 一批操作與 `applied_ops` 寫入在同一個交易內完成。
- 推進操作：來源減一、目標加一，同一條 UPDATE，條件為來源 > 0；影響 0 列時回 409。
- 增減後小於 0 同樣回 409。一批中任一操作失敗則整批回滾，回應指出失敗的 `opId`；前端丟棄該筆後重送其餘操作。
- 寫入前先將 `users.progress_rev` 加一（同時鎖住該使用者列），同一使用者的寫入因此依序執行、鎖的順序一致。
- 數量與 `delta` 上限 99,999（`MAX_COUNT`），避免 INT 溢位。
- 數量歸零的資料列不刪除，增量同步才能把歸零傳到其他裝置。
- 直接設定數值使用樂觀鎖：請求帶舊值，不一致回 409。
- 其他裝置以 `GET /api/me/progress?since=<rev>` 取增量（同時回傳 `user_progress` 與 `user_unlocks` 的變動）；前端在 `visibilitychange` 時拉取。
- 注意：Neon 的 HTTP driver 不支援互動式交易，需要交易的路徑使用 Neon 的 WebSocket Pool（每個請求內建立與關閉）。

### 前端同步（`apps/web/src/stores/progress.ts`）

- 樂觀更新：畫面顯示「伺服器狀態 + 佇列中尚未確認的操作」，按下即更新。
- 操作先寫入 IndexedDB 佇列（依使用者區分），短暫合併後批次送出；離線或重新整理不會遺失。
- 送出失敗：網路或 5xx 以指數退避重試（2 秒至 30 秒）；401 保留佇列並提示重新登入；409 丟棄該筆並通知；400 / 422 丟棄該批並重新全量同步。
- 增量游標只由 `GET /api/me/progress` 推進。寫入回應的 `rev` 不可當作游標，因為中間可能有其他裝置的變動。
- 合併資料列時只接受 `rev` 不小於本機的資料，避免晚到的回應覆蓋較新的狀態。
- 多分頁：以 Web Locks 確保同一時間只有一個分頁送出，以 BroadcastChannel 通知其他分頁重新讀取佇列與拉取。
- 伺服器狀態快照存在 IndexedDB，離線開啟時使用；主資料與登入者資訊也有本機快取。
- 輸入框輸入絕對值時轉成相對的增減操作送出，不使用 `PUT /api/me/progress`。
- 完成度在前端以 shared 的判定函式即時計算；大類別達成完成條件但伺服器尚未確認時，顯示為「已解鎖（待同步）」。

## API

```
GET  /api/auth/google?returnTo=/path  導向 Google 登入（PKCE、state、nonce 暫存於短效 cookie）
GET  /api/auth/google/callback        登入完成：建立或更新 users、建立 session、導回前端
POST /api/auth/logout                 登出（刪除 session）
GET  /api/catalog                     主資料（含各小類別可用顏色），以 catalog_meta.version 作為 ETag
GET  /api/me                          目前登入者（id、email、displayName）
DELETE /api/me                        刪除帳號（連同所有進度）
GET  /api/me/progress?since=rev       我的進度（全部或增量）
GET  /api/me/summary                  完成度與解鎖狀態
POST /api/me/ops                      批次增減與推進（冪等）
PUT  /api/me/progress/:subId/:color   直接設定數值（樂觀鎖）
PUT  /api/me/unlocks/:categoryId      手動解鎖
DELETE /api/me/unlocks/:categoryId    手動取消解鎖（軟刪除）
GET  /api/me/export                   匯出 JSON
POST /api/me/import                   匯入 JSON
```

寫入類回應包含新的 `rev`、受影響資料列，以及受影響大類別的最新完成狀態。

錯誤碼：400 輸入驗證失敗、401 未登入、404 大類別不存在、409 衝突（ops 數量不足附 `opId`；直接設定時附目前值 `current`）、422 小類別沒有該顏色。

登入相關：
- 前端與 API 同源（開發時由 Vite proxy，正式環境預計由 Pages 轉送 `/api`），callback 網址為 `${WEB_ORIGIN}/api/auth/google/callback`。
- session cookie 為 `sid`；`WEB_ORIGIN` 為 https 時改用 `__Host-sid` 並加上 Secure。session 有效 30 天。
- 只儲存 Google 確認過（`email_verified`）的 email。

## 安全規則

- `user_id` 一律從 session 取得，絕不從請求內容讀取。
- 所有輸入以 Zod 驗證。
- 寫入類 API 加速率限制。
- 提供帳號刪除（連同所有進度）。

## 主資料

- 以 `seed/*.yaml` 維護，seed 腳本以 slug 做 upsert，可重複執行。
- 小類別省略 `colors` 時由 seed 展開為 8 色。
- 大類別省略 `subcategories` 時由 seed 自動建立一個未命名的 normal 小類別（slug 為 `main`）。
- slug 是 seed 的識別依據。小類別改 slug 時必須寫 `renamed_from: 舊slug`，seed 會更新該小類別而非新建，保留 id 與使用者進度；之後的版本可移除 `renamed_from`。
- 特殊小類別以 `base` 指定對應的一般小類別 slug。
- 移除既有顏色或小類別時 seed 應報錯，交由人工處理既有進度，不可靜默刪除。
- seed 偵測到任何變動時，`catalog_meta.version` 加一。

```yaml
colors: [red, yellow, blue, purple, white, pink, gray, ice]

categories:
  - slug: forest
    name: 森林
    subcategories:
      - { slug: acorn, name: 橡栗 }
      - { slug: stag-beetle, name: 鍬形蟲 }
      - { slug: rare-acorn, name: 稀有-橡栗, role: special, base: acorn }
      - { slug: rare-stag-beetle, name: 稀有-鍬形蟲, role: special, base: stag-beetle }

  - slug: bakery
    name: 麵包店
    subcategories:
      - { slug: baguette, name: 法國麵包, renamed_from: main }   # 原本是未命名的唯一小類別
      - { slug: pastry, name: 糕點 }
      - { slug: rare-baguette, name: 稀有-法國麵包, role: special, base: baguette }
      # 稀有-糕點：遊戲尚未推出，推出後在此新增

  - slug: sushi
    name: 壽司餐廳
    colors: [red, yellow, blue, purple, white, pink, gray]   # 只有一個未命名小類別，缺冰

  - slug: academy
    name: 學院
    colors: [red, yellow, blue]                              # 只有一個未命名小類別
```

大類別層級的 `colors` 只是撰寫捷徑，套用到自動建立的未命名小類別；資料庫中顏色永遠記錄在小類別上。

## 部署與限制

- Workers Free：每日 100,000 次請求（UTC 午夜重置），每請求 CPU 10ms（等待資料庫不計），超量回 Error 1027。
- Neon Free：1 GB 儲存，閒置 5 分鐘縮到零，首次請求有冷啟動。
- Worker 與新加坡資料庫有距離：減少每個請求的查詢次數，考慮啟用 Smart Placement。
- 升級路線：Workers 付費版（US$5/月），或將 Hono 程式碼搬到 Fly.io。

## 待決定

- 主資料完整內容（所有大類別、小類別、各自的可用顏色）
- 正式環境的前後端網域配置（Pages 轉送 `/api` 讓前後端同源，或改用跨站 cookie 與 CORS）

## 尚未實作

- 寫入類 API 的速率限制
- `GET /api/me/export`、`POST /api/me/import`、`DELETE /api/me`
- 過期 session 與 30 天前 `applied_ops` 的定期清除（例如 Workers Cron Trigger）
- session 使用中自動延長