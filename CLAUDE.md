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
| 圖片 | Cloudflare R2，手動上傳後把網址寫進 seed（開發用 `r2.dev`，正式環境改自訂網域） |
| 套件管理 | pnpm workspace |
| Lint | ESLint flat config（根目錄 `eslint.config.js`，全 monorepo 共用） |

不使用 Fastify：Workers 不是 Node.js 環境。後端程式碼應保持可攜，日後可能搬到 Node 主機（Fly.io），避免依賴 Workers 專屬 API 到無法替換的程度。

- 登入使用 `openid-client` 而非 Better Auth 等框架：只負責取得 Google 身分，`users`、`sessions` 維持本文件的設計。
- TypeScript 固定 6.x（`pnpm-workspace.yaml` overrides）：vue-tsc 尚不支援 TypeScript 7。

## 用語

討論與程式碼一律使用資料的實際名稱，不另取中文用語。

| 名稱 | YAML | 資料庫 | TypeScript |
|---|---|---|---|
| category | `categories` | `categories` | `Category` |
| decorType | `types` | `decor_types` | `DecorType` |
| variant | `variants` | `variants` | `Variant` |
| 進度階段 | — | `pot_count` / `sprout_count` / `decor_count` | `pot` / `sprout` / `decor` |

- `decor` 專指進度的第三階段（裝飾），不可用來稱呼 variant 或 decorType。
- 不用 `type` 單獨當識別字（與 `op.type`、TypeScript `type`、SQL `CREATE TYPE` 混淆），程式中一律寫 `decorType`。
- 不用 `style` 稱呼 variant（Vue 的 `style` 屬性不能當 prop 名稱）。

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

- 三層結構：category → decorType → variant，深度固定不擴充。
  - 一個 category 有一到多個 decorType；一個 decorType 有一到多個 variant。
  - variant 是最小收集單位，進度以（使用者, variant）記錄。
- decorType 以 `role` 區分角色（不是 decorType 本身的種類，數量不受限）：
  - `normal`：一般 decorType，例如森林的「橡栗」「鍬形蟲」。遊戲中沒有細分的 category（例如壽司餐廳）也有一個 normal decorType，name 為 NULL。
  - `special`：category 完成後解鎖的特殊 decorType，例如「稀有-橡栗」。一個 category 可以有零到多個，以 `base_decor_type_id` 指向對應的 normal decorType。
- 皮克敏顏色固定 8 種：紅 red、黃 yellow、藍 blue、紫 purple、白 white、粉 pink、灰 gray、冰 ice。
- 每個 variant 恰有一個顏色。同一個 decorType 內可以有多個同色 variant，也可以缺某些顏色。
- variant 的 `name` 是可為 NULL 的短文字，不做任何檢查。
- 每個（使用者, variant）記錄三個數量：盆 pot、苗 sprout、裝飾 decor。狀態推進：盆 → 苗 → 裝飾。

### 範例

- 森林：normal「橡栗」「鍬形蟲」各有八色各一款；兩者完成後解鎖 special「稀有-橡栗」「稀有-鍬形蟲」。
- 麵包店：normal「法國麵包」「糕點」；完成後只解鎖「稀有-法國麵包」，目前沒有「稀有-糕點」。原本只有一個未命名的 decorType，遊戲更新後才拆成兩個（見「只有一個 normal decorType 的 category」與主資料範例）。
- 壽司餐廳：只有一個未命名的 normal decorType，七款各一色（缺冰）。
- 學院：只有一個未命名的 normal decorType，三款（紅、黃、藍）。
- 雨天：只有一個未命名的 normal decorType，三款都是藍色。
- 電器行：normal「電池」六款、「仙女燈」兩款，全部是黃色。

### 主資料會隨遊戲更新變動

以下情況都只需修改 seed，不改 schema：

- 新增 category、decorType、variant（包含新增 special decorType，例如麵包店日後追加「稀有-糕點」）。
- 修改 category 的 name、圖片；修改 decorType 的 name；修改 variant 的顏色、name、圖片。
- 調整任何一層的順序。

不允許（seed 報錯，交由人工處理）：

- 修改任何 id。
- 移除 category、decorType 或 variant。
- 把 variant 搬到其他 decorType、把 decorType 搬到其他 category。

### 只有一個 normal decorType 的 category

- 前端判斷：category 下只有一個 normal decorType 時，直接展開並且不顯示 decorType 名稱（special 不列入計算，另外顯示）。
- 遊戲更新時，原本唯一的 decorType 可能被命名成正式的 decorType。例如麵包店原本只有一個未命名 decorType，新增「糕點」後，原本的被命名為「法國麵包」：在 seed 中替原本的 decorType 補上 name 即可，id 不變，使用者進度保留。

### 完成判定（即時計算，不存欄位）

- decorType 完成 = 每個 variant 的 `decor_count >= 1`
- category 完成 = 所有 `normal` decorType 都完成

### 解鎖判定（永久記錄）

- 遊戲規則：一旦解鎖就永久維持，遊戲更新新增 decorType 或 variant 時不會重新鎖住。
- 解鎖以 category 為單位，記錄在 `user_unlocks`。special decorType 解鎖 = 所屬 category 有解鎖紀錄。
- 日後新增的 special decorType，在已解鎖的 category 中直接視為已解鎖。
- 每次寫入進度（ops、直接設定、匯入）時，在同一個交易內檢查受影響的 category 是否完成，完成即寫入 `user_unlocks`（`source = 'auto'`）。
- 降低數量導致 category 不再完成時，不移除解鎖紀錄。
- 使用者可手動解鎖（遊戲中已解鎖但資料未達新條件）或取消解鎖（修正手誤），`source = 'manual'`。
- 未解鎖的 special decorType：後端仍允許寫入進度，由前端顯示鎖定狀態。

## 資料模型

主資料的 id 是 seed 中手動指定的文字，直接作為主鍵，所有環境一致。

```sql
CREATE TABLE pikmin_colors (
  id SMALLINT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  sort_order SMALLINT NOT NULL
);

CREATE TABLE categories (
  id TEXT PRIMARY KEY,            -- seed 指定，例如 'forest'
  name TEXT NOT NULL,
  image_url TEXT,
  sort_order INT NOT NULL
);

CREATE TYPE decor_type_role AS ENUM ('normal', 'special');

CREATE TABLE decor_types (
  id TEXT PRIMARY KEY,            -- seed 指定，例如 'forest-acorn'
  category_id TEXT NOT NULL REFERENCES categories(id),
  name TEXT,                      -- category 只有一個 normal 時可為 NULL
  role decor_type_role NOT NULL DEFAULT 'normal',
  base_decor_type_id TEXT REFERENCES decor_types(id),  -- special 指向對應的 normal decorType
  sort_order INT NOT NULL,        -- category 內的順序
  CHECK (role = 'special' OR base_decor_type_id IS NULL)
);

CREATE TABLE variants (
  id TEXT PRIMARY KEY,            -- seed 指定，例如 'forest-acorn-red'
  decor_type_id TEXT NOT NULL REFERENCES decor_types(id),
  name TEXT,                      -- 短文字，不檢查
  color_id SMALLINT NOT NULL REFERENCES pikmin_colors(id),
  image_url TEXT,
  sort_order INT NOT NULL         -- decorType 內的順序
);
-- 由 seed 腳本驗證：
--   base_decor_type_id 必須屬於同一個 category 且 role 為 normal
--   category 有兩個以上 normal 時，每個 normal 都必須有 name
--   special 一律必須有 name
--   每個 category 至少一個 normal decorType；每個 decorType 至少一個 variant

-- 主資料版本：seed 有任何變動就加一，/api/catalog 以此作為 ETag
CREATE TABLE catalog_meta (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  version INT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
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
  variant_id TEXT NOT NULL REFERENCES variants(id),
  pot_count INT NOT NULL DEFAULT 0 CHECK (pot_count >= 0),
  sprout_count INT NOT NULL DEFAULT 0 CHECK (sprout_count >= 0),
  decor_count INT NOT NULL DEFAULT 0 CHECK (decor_count >= 0),
  rev BIGINT NOT NULL DEFAULT 0,  -- 寫入時設為使用者新的 progress_rev
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, variant_id)
);

-- 解鎖紀錄：一旦寫入即永久保留（除非使用者手動取消）
CREATE TYPE unlock_source AS ENUM ('auto', 'manual');

CREATE TABLE user_unlocks (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id),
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

- 前端送出「操作」（增減、推進），不送絕對值，避免多裝置互相覆蓋。操作以 `variantId` 指定對象。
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
- 操作先寫入 IndexedDB 佇列（依使用者區分），短暫合併後批次送出；重新整理或 API 連不上時不會遺失。
- 送出失敗：網路或 5xx 以指數退避重試（2 秒至 30 秒）；401 保留佇列並提示重新登入；409 丟棄該筆並通知；400 / 422 丟棄該批並重新全量同步。
- 增量游標只由 `GET /api/me/progress` 推進。寫入回應的 `rev` 不可當作游標，因為中間可能有其他裝置的變動。
- 合併資料列時只接受 `rev` 不小於本機的資料，避免晚到的回應覆蓋較新的狀態。
- 多分頁：以 Web Locks 確保同一時間只有一個分頁送出，以 BroadcastChannel 通知其他分頁重新讀取佇列與拉取。
- 伺服器狀態快照存在 IndexedDB，API 連不上時使用；主資料與登入者資訊也有本機快取。完全離線時重新整理需要 Service Worker（尚未實作，見下方）。
- IndexedDB 結構不相容時升級資料庫版本並清除舊資料（佇列、快照、主資料快取）。
- 輸入框輸入絕對值時轉成相對的增減操作送出，不使用 `PUT /api/me/progress`。
- 完成度在前端以 shared 的判定函式即時計算；category 達成完成條件但伺服器尚未確認時，顯示為「已解鎖（待同步）」。

### 前端顯示

- variant 格子保留顏色邊框；有 `image_url` 時顯示圖片，下方顯示 name 與三個數量。
- 沒有圖片或圖片載入失敗時，退回顯示顏色與 name（name 為 NULL 時顯示顏色名稱）。
- 圖片延遲載入（`loading="lazy"`）。
- category 有 `image_url` 時顯示在標題旁；decorType 沒有圖片。

## API

```
GET  /api/auth/google?returnTo=/path  導向 Google 登入（PKCE、state、nonce 暫存於短效 cookie）
GET  /api/auth/google/callback        登入完成：建立或更新 users、建立 session、導回前端
POST /api/auth/logout                 登出（刪除 session）
GET  /api/catalog                     主資料（category → decorType → variant），以 catalog_meta.version 作為 ETag
GET  /api/me                          目前登入者（id、email、displayName）
DELETE /api/me                        刪除帳號（連同所有進度）
GET  /api/me/progress?since=rev       我的進度（全部或增量）
GET  /api/me/summary                  完成度與解鎖狀態
POST /api/me/ops                      批次增減與推進（冪等）
PUT  /api/me/progress/:variantId      直接設定數值（樂觀鎖）
PUT  /api/me/unlocks/:categoryId      手動解鎖
DELETE /api/me/unlocks/:categoryId    手動取消解鎖（軟刪除）
GET  /api/me/export                   匯出 JSON（以 variant id、category id 識別）
POST /api/me/import                   匯入 JSON
```

寫入類回應包含新的 `rev`、受影響資料列，以及受影響 category 的最新完成狀態。

錯誤碼：400 輸入驗證失敗、401 未登入、404 category 不存在、409 衝突（ops 數量不足附 `opId`；直接設定時附目前值 `current`）、422 variant 不存在。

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

- 以 `seed/*.yaml` 維護，可拆成多個檔案（依檔名排序後合併，順序影響 `sort_order`）。seed 腳本以 id 做 upsert，可重複執行。
- 所有層級一律明確寫出，沒有省略捷徑：category 必須寫 `types`，decorType 必須寫 `variants`，每個 variant 都要寫出來。
- id 規則：
  - 整份主資料內全域唯一（category、decorType、variant 共用同一個命名空間）。
  - 只能使用小寫英數字與連字號，例如 `forest-acorn-red`。
  - 一經使用永久不變，也不可重複使用已移除的 id。
- special decorType 以 `base` 指定同一個 category 內 normal decorType 的 id。
- 順序依 YAML 中的排列。
- `image_url` 可省略；有填時必須是 `https://` 開頭。不檢查網址是否有效（前端統一處理載入失敗）。
- 換圖時上傳成新檔名再更新網址，不要覆蓋同名檔案（避免瀏覽器與 CDN 快取舊圖）。
- 違反「主資料會隨遊戲更新變動」中不允許的變更（改 id、移除、搬移）時 seed 報錯，不可靜默處理。
- seed 偵測到任何變動時，`catalog_meta.version` 加一。

```yaml
colors: [red, yellow, blue, purple, white, pink, gray, ice]

categories:
  - id: forest
    name: 森林
    image_url: https://pub-xxxx.r2.dev/categories/forest.webp
    types:
      - id: forest-acorn
        name: 橡栗
        variants:
          - { id: forest-acorn-red, color: red, name: 紅, image_url: https://pub-xxxx.r2.dev/variants/forest-acorn-red.webp }
          - { id: forest-acorn-yellow, color: yellow, name: 黃 }
          # ...其餘六色
      - id: forest-stag-beetle
        name: 鍬形蟲
        variants:
          - { id: forest-stag-beetle-red, color: red, name: 紅 }
          # ...
      - id: forest-rare-acorn
        name: 稀有-橡栗
        role: special
        base: forest-acorn
        variants:
          - { id: forest-rare-acorn-red, color: red, name: 紅 }
          # ...

  # 麵包店的兩個特別之處：
  # 1. 原本只有一個未命名的 decorType（id: bakery-main），遊戲更新後拆成兩個：
  #    原本那個補上 name「法國麵包」（id 不變，進度保留），另外新增「糕點」。
  #    更新前的寫法：
  #      types:
  #        - id: bakery-main
  #          variants: [...]
  # 2. 兩個 normal 都完成後，只有「法國麵包」有對應的 special；「糕點」目前沒有。
  - id: bakery
    name: 麵包店
    types:
      - id: bakery-main                 # 早期 id 保留不變，只補上 name
        name: 法國麵包
        variants:
          - { id: bakery-main-red, color: red, name: 紅 }
          # ...
      - id: bakery-pastry
        name: 糕點
        variants:
          - { id: bakery-pastry-red, color: red, name: 紅 }
          # ...
      - id: bakery-rare-baguette
        name: 稀有-法國麵包
        role: special
        base: bakery-main
        variants:
          - { id: bakery-rare-baguette-red, color: red, name: 紅 }
          # ...
      # 稀有-糕點：遊戲尚未推出，推出後在此新增（role: special, base: bakery-pastry）

  - id: weather-rainy
    name: 雨天
    types:
      - id: weather-rainy-main          # 沒有 name：唯一的未命名 decorType
        variants:
          - { id: rainy-a, color: blue, name: 款式A }
          - { id: rainy-b, color: blue, name: 款式B }
          - { id: rainy-c, color: blue, name: 款式C }

  - id: electronics
    name: 電器行
    types:
      - id: electronics-battery
        name: 電池
        variants:
          - { id: battery-1, color: yellow, name: 電池1 }
          # ...共六款
      - id: electronics-fairy-lights
        name: 仙女燈
        variants:
          - { id: fairy-lights-1, color: yellow, name: 仙女燈1 }
          - { id: fairy-lights-2, color: yellow, name: 仙女燈2 }
```

`colors` 為固定的顏色清單，只用於驗證，必須等於上述 8 色且順序相同（順序即 `pikmin_colors.id`）。

## 部署與限制

- Workers Free：每日 100,000 次請求（UTC 午夜重置），每請求 CPU 10ms（等待資料庫不計），超量回 Error 1027。
- Neon Free：1 GB 儲存，閒置 5 分鐘縮到零，首次請求有冷啟動。
- Worker 與新加坡資料庫有距離：減少每個請求的查詢次數，考慮啟用 Smart Placement。
- R2 的 `r2.dev` 網址有速率限制（超過回 429），只用於開發；正式環境需要自訂網域（網域 DNS 需在 Cloudflare）。
- 升級路線：Workers 付費版（US$5/月），或將 Hono 程式碼搬到 Fly.io。

## 待決定

- 主資料完整內容（所有 category、decorType、variant 與圖片）
- 正式環境的網域配置：前後端是否同源（Pages 轉送 `/api`，或改用跨站 cookie 與 CORS）、R2 圖片的自訂網域

## 尚未實作

- 寫入類 API 的速率限制
- `GET /api/me/export`、`POST /api/me/import`、`DELETE /api/me`
- 過期 session 與 30 天前 `applied_ops` 的定期清除（例如 Workers Cron Trigger）
- session 使用中自動延長
- PWA（Service Worker 快取 HTML、JS 與圖片），讓完全離線時也能開啟
