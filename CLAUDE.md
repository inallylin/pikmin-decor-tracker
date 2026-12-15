# 皮克敏飾品收藏追蹤器

追蹤 Pikmin Bloom 飾品皮克敏的收集進度。需要多裝置同步、多使用者，進度一律存在後端。

> **規格變更進行中**：進度已改為逐隻記錄的 pikmin、移除 decorType（改為 variant 的 `type` / `rare`）、API 改為 RESTful，但程式碼仍是舊設計。待辦清單見文末「規格變更：程式碼待改」。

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
| variant | `variants` | `variants` | `Variant` |
| type（variant 的分組名稱） | `type` | `variants.type` | `Variant.type` |
| rare（稀有 variant） | `rare` | `variants.rare` | `Variant.rare` |
| pikmin（使用者擁有的一隻） | — | `pikmins` | `Pikmin` |
| pikmin 的階段 | — | `pikmin_status`：`pot` / `sprout` / `decor` | `PikminStatus` |

- `decor` 專指 pikmin 的第三階段（裝飾），不可用來稱呼 variant；指向 variant 的欄位一律叫 `variantId`。
- `type` 只是顯示用的分組文字（例如「橡栗」「稀有-橡栗」），不是實體、沒有 id。舊設計的 decorType 已移除。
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
  src/stores      Pinia store（auth、categories、pikmin 同步引擎）
  src/lib         IndexedDB 存取、樂觀更新的純函式
  src/components  元件；src/pages 頁面
apps/api        Hono 後端（Workers）
  src/routes      路由（只負責驗證輸入與開交易）
  src/services    商業邏輯（pikmin、解鎖）與錯誤類別
  drizzle/        migration（由 schema 產生）
packages/shared Zod schema、型別、顏色常數、完成判定
seed/           主資料 YAML 與 seed 腳本
```

## 開發

- 機密：`apps/api/.dev.vars`（`DATABASE_URL`、`GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`）、`seed/.env`（`DATABASE_URL`）。修改 `.dev.vars` 後需重啟 wrangler。
- 啟動：`pnpm dev:api`（wrangler，:8787）、`pnpm dev:web`（Vite，:5173，`/api` 轉給 wrangler）。
- 資料庫：`pnpm db:generate`（改 schema 後產生 migration）、`pnpm db:migrate`、`pnpm seed`。
- 檢查：`pnpm lint`、`pnpm typecheck`、`pnpm test`。

## 領域規則

- 兩層結構：category → variant，深度固定不擴充。
  - 一個 category 有一到多個 variant；variant 是最小收集單位（圖鑑的一格）。
  - variant 以 `type`（可為 NULL 的文字）分組顯示，例如森林的「橡栗」「鍬形蟲」。遊戲中沒有細分的 category（例如壽司餐廳）`type` 為 NULL。
  - `rare = true` 的 variant 是 category 完成後解鎖的稀有款式，例如「稀有-橡栗」。一個 category 可以有零到多個。
- 皮克敏顏色固定 8 種：紅 red、黃 yellow、藍 blue、紫 purple、白 white、粉 pink、灰 gray、冰 ice。
- 每個 variant 恰有一個顏色。同一個 category（或同一個 type）內可以有多個同色 variant，也可以缺某些顏色。
- variant 的 `name` 是可為 NULL 的短文字，不做任何檢查。
- 進度以 pikmin 逐隻記錄，見下方「pikmin」。

### 範例

- 森林：type「橡栗」「鍬形蟲」各有八色各一款；完成後解鎖 rare 的「稀有-橡栗」「稀有-鍬形蟲」。
- 麵包店：type「法國麵包」「糕點」；完成後只有 rare 的「稀有-法國麵包」，目前沒有「稀有-糕點」。原本沒有細分（`type` 為 NULL），遊戲更新後才拆成兩組（見主資料範例）。
- 壽司餐廳：`type` 為 NULL，七款各一色（缺冰）。
- 學院：`type` 為 NULL，三款（紅、黃、藍）。
- 雨天：`type` 為 NULL，三款都是藍色。
- 公園：type「三葉草」「四葉草」。
- 電器行：type「電池」六款、「仙女燈」兩款，全部是黃色。

### 主資料會隨遊戲更新變動

以下情況都只需修改 seed，不改 schema：

- 新增 category、variant（包含新增 rare variant，例如麵包店日後追加「稀有-糕點」）。
- 修改 category 的 name、圖片；修改 variant 的 type、rare、顏色、name、圖片。
- 調整任何一層的順序。

不允許（seed 報錯，交由人工處理）：

- 修改任何 id。
- 移除 category 或 variant。
- 把 variant 搬到其他 category。

### 分組顯示

- variant 依 `type` 分組，組的順序依該組第一個 variant 的順序；`type` 為 NULL 的 variant 不顯示組名。
- 非 rare 的組在前，rare 的組另外顯示在「稀有」區塊。
- category 中所有非 rare variant 的 `type` 都是同一個值（或都是 NULL）時，直接展開，不顯示組名。
- 遊戲更新時，原本沒有細分的 category 可能被拆成多組：在 seed 中替原本的 variant 補上 `type`，id 不變，使用者進度保留。

### pikmin

使用者擁有的每一隻皮克敏一筆紀錄，可建立、修改、刪除（刪除用於修正加錯，資料庫為軟刪除）。

- 階段 `status`：盆 `pot` → 苗 `sprout` → 裝飾 `decor`。遊戲中不會倒退，但允許使用者任意修改（修正標錯），往回改的確認由前端處理。萬步盆沒有苗階段，直接從盆變裝飾。
- 野放：`releasedAt` 有值即為已野放，任何階段都可以野放，與 `status` 無關。
- 拿到盆時能確定的資訊不一，因此只有 `categoryId` 必填，`color`、`variantId` 逐步補上：

  | 情況 | category | 顏色 | variant |
  |---|---|---|---|
  | 森林（盆上看得出 type 與顏色，同組同色只有一款） | 確定 | 確定 | 可推得，由前端建立時帶入 |
  | 雨天（三款都是藍色） | 確定 | 確定 | 裝飾時才知道 |
  | 公園（三葉草、四葉草） | 確定 | 確定 | 裝飾時才知道 |
  | 萬步盆（前端以「只有 category」判定） | 確定 | 裝飾時才知道 | 裝飾時才知道 |

- 一致性規則（後端以寫入後的最終狀態檢查，違反回 422）：
  - `categoryId` 建立後不可修改（加錯 category 就刪除重建）。
  - `variantId` 有值時必須屬於該 category；後端以 variant 回寫 `color`（請求另外帶了不一致的 `color` 則回 422）。
  - `variantId` 有值時，`color` 只能透過更換 variant 改變；`variantId` 為空時 `color` 可自由修改（或為空），但必須是該 category 中存在的顏色。
  - `status = decor` 時 `variantId` 必填。
  - 清空 `variantId` 允許（修正手誤），`color` 保留。
  - rare variant 不論 category 是否解鎖都可以寫入，由前端顯示鎖定狀態。
- 文字欄位 `name`（50 字）、`location`（200 字）、`remark`（1000 字）不可為 NULL，預設空字串。
- `foundAt` 必填（前端預設為當下）；`createdAt`、`updatedAt` 由伺服器寫入。
- 照片：資料庫預留 `photo_key`（R2 物件 key，可為 NULL），上傳流程尚未設計，API 暫不開放寫入。
- 不記錄各階段的發生時間；日後需要時以 log 處理。

### 完成判定（即時計算，不存欄位）

- variant 已取得 = 有至少一隻未刪除、`status = decor`、`variant_id` 為該 variant 的 pikmin（野放不影響）。
- category 完成 = 所有非 rare variant 都已取得。
- 各 variant 的盆、苗、裝飾數量不另存，由未刪除的 pikmin 即時統計。

### 解鎖判定（只由系統自動判定，不開放手動）

- 解鎖以 category 為單位，記錄在 `user_unlocks`（有資料列 = 已解鎖）。rare variant 解鎖 = 所屬 category 已解鎖；日後新增的 rare variant 在已解鎖的 category 中直接視為已解鎖。
- 解鎖：寫入 pikmin 後，該 category 完成且目前為鎖定 → 新增解鎖紀錄。
- 鎖回：寫入前後比較，某個非 rare variant 的已取得狀態由「是」變「否」（改 status、刪除、更換 variant 皆可能造成）→ 刪除該 category 的解鎖紀錄。
- 其他情況一律不改變解鎖狀態：
  - 野放（不影響 status）。
  - 遊戲更新新增 variant（category 因此不再完成，但仍維持解鎖，與遊戲一致）。
  - 更換 variant 但舊 variant 仍有其他裝飾。
- 每個寫入請求各自判定，在同一個交易內完成。

| 情境 | 結果 |
|---|---|
| 每個非 rare variant 都有裝飾 | 解鎖 |
| 已解鎖，把某 variant 唯一的裝飾改回盆或苗、或刪除 | 鎖回 |
| 已解鎖，改回的 variant 還有其他裝飾 | 不變 |
| 森林唯一的紅色橡栗裝飾改成黃色橡栗 | 紅色橡栗失去最後一隻 → 鎖回 |
| 野放 | 不變 |
| 遊戲更新新增 variant | 不變 |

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

CREATE TABLE variants (
  id TEXT PRIMARY KEY,            -- seed 指定，例如 'forest-acorn-red'
  category_id TEXT NOT NULL REFERENCES categories(id),
  type TEXT,                      -- 分組名稱，例如 '橡栗'；不細分時為 NULL
  rare BOOLEAN NOT NULL DEFAULT FALSE,
  name TEXT,                      -- 短文字，不檢查
  color_id SMALLINT NOT NULL REFERENCES pikmin_colors(id),
  image_url TEXT,
  sort_order INT NOT NULL         -- category 內的順序
);
-- 由 seed 腳本驗證：每個 category 至少一個非 rare variant

-- 主資料版本：seed 有任何變動就加一，/api/categories 的 ETag 以此與使用者的 progress_rev 組成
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

CREATE TYPE pikmin_status AS ENUM ('pot', 'sprout', 'decor');

CREATE TABLE pikmins (
  id UUID PRIMARY KEY,                       -- 前端產生
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id),   -- 建立後不可修改
  color_id SMALLINT REFERENCES pikmin_colors(id),
  variant_id TEXT REFERENCES variants(id),
  status pikmin_status NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  remark TEXT NOT NULL DEFAULT '',
  photo_key TEXT,                            -- R2 物件 key，上傳流程待設計
  found_at TIMESTAMPTZ NOT NULL,
  released_at TIMESTAMPTZ,                   -- 有值 = 已野放
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,                    -- 軟刪除，增量同步才能傳到其他裝置
  rev BIGINT NOT NULL,                       -- 寫入時設為使用者新的 progress_rev
  CHECK (variant_id IS NULL OR color_id IS NOT NULL),
  CHECK (status <> 'decor' OR variant_id IS NOT NULL)
);
CREATE INDEX ON pikmins (user_id, rev);
-- 其餘一致性規則（variant 屬於該 category、顏色存在等）由服務層檢查

-- 解鎖紀錄：只由系統自動寫入；鎖回時刪除資料列
CREATE TABLE user_unlocks (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id),
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, category_id)
);
```

## 同步策略

- pikmin 以 RESTful API 寫入（見「API」），每個請求都可安全重送（冪等），不需要操作紀錄表：
  - `POST /api/pikmins`：`id` 由前端產生。同一使用者已有該 `id` 時視為已建立，回傳現有資料；被其他使用者使用時回 409。
  - `PUT /api/pikmins/:id`：整筆取代可編輯的欄位，以最後寫入為準，不做樂觀鎖。
  - `DELETE /api/pikmins/:id`：設定 `deleted_at`；已刪除時同樣回成功。
- 寫入前先將 `users.progress_rev` 加一（同時鎖住該使用者列），同一使用者的寫入因此依序執行、鎖的順序一致。寫入的 pikmin 的 `rev` 設為新的值。
- 解鎖與鎖回在同一個交易內判定（見「解鎖判定」），寫入回應帶有該 category 最新的 `locked`。
- 其他裝置的變動：前端在 `visibilitychange` 時以 `GET /api/pikmins?since=<rev>` 取 pikmin 增量（含已刪除），並以 ETag 重新取得 `GET /api/categories`（沒有變動時回 304）。
- 注意：Neon 的 HTTP driver 不支援互動式交易，需要交易的路徑使用 Neon 的 WebSocket Pool（每個請求內建立與關閉）。

### 前端同步（`apps/web/src/stores/progress.ts`，待依新設計改寫）

- 樂觀更新：畫面顯示「伺服器狀態 + 佇列中尚未確認的請求」，按下即更新。
- 寫入請求先存入 IndexedDB 佇列（依使用者區分），依序送出；重新整理或 API 連不上時不會遺失。
- 送出失敗：網路或 5xx 以指數退避重試（2 秒至 30 秒）；401 保留佇列並提示重新登入；404 / 409 / 422 丟棄該筆並通知，繼續送出其餘請求；400 丟棄該筆並重新全量同步。
- 增量游標只由 `GET /api/pikmins` 推進。寫入回應的 `rev` 不可當作游標，因為中間可能有其他裝置的變動。
- 合併資料列時只接受 `rev` 不小於本機的資料，避免晚到的回應覆蓋較新的狀態。
- 多分頁：以 Web Locks 確保同一時間只有一個分頁送出，以 BroadcastChannel 通知其他分頁重新讀取佇列與拉取。
- 伺服器狀態快照存在 IndexedDB，API 連不上時使用；categories 與登入者資訊也有本機快取。完全離線時重新整理需要 Service Worker（尚未實作，見下方）。
- IndexedDB 結構不相容時升級資料庫版本並清除舊資料（佇列、快照、快取）；其他分頁持有舊版連線時，舊分頁讓出連線並重新整理。
- 完成度在前端以 shared 的判定函式即時計算；category 達成完成條件但伺服器尚未確認時，顯示為「已解鎖（待同步）」。

### 前端顯示

- variant 格子保留顏色邊框；有 `image_url` 時顯示圖片，下方顯示 name 與統計數量。
- 沒有圖片或圖片載入失敗時，退回顯示顏色與 name（name 為 NULL 時顯示顏色名稱）。
- 圖片延遲載入（`loading="lazy"`）。
- category 有 `image_url` 時顯示在標題旁。
- rare variant 依 `locked` 決定是否顯示或顯示為鎖定。

## API

路徑一律用複數名詞，集合與單筆共用（`/api/pikmins`、`/api/pikmins/:id`）。使用者一律從 session 取得，不放在路徑中；`/api/me` 只代表帳號本身。

```
GET    /api/auth/google?returnTo=/path  導向 Google 登入（PKCE、state、nonce 暫存於短效 cookie）
GET    /api/auth/google/callback        登入完成：建立或更新 users、建立 session、導回前端
POST   /api/auth/logout                 登出（刪除 session）
GET    /api/me                          目前登入者（id、email、displayName）
DELETE /api/me                          刪除帳號（連同所有資料）
GET    /api/categories                  主資料與解鎖狀態（未登入時全部 locked）
GET    /api/pikmins?since=rev           pikmin 列表（省略 since 為全部未刪除；有 since 時為增量，含已刪除）
POST   /api/pikmins                     建立 pikmin
PUT    /api/pikmins/:id                 更新 pikmin（整筆取代，不可改 categoryId）
DELETE /api/pikmins/:id                 刪除 pikmin（軟刪除）
GET    /api/export                      匯出 JSON（pikmin 列表，以主資料 id 識別）
POST   /api/import                      匯入 JSON
```

`GET /api/categories` 回應（陣列依 `sort_order`；ETag 由主資料版本與使用者的 `progress_rev` 組成）：

```ts
type CategoriesResponse = {
  id: string
  name: string
  imageUrl: string | null
  locked: boolean            // 沒有 rare variant 的 category 也照實回傳
  variants: {
    id: string
    name: string | null
    type: string | null
    rare: boolean
    color: ColorCode
    imageUrl: string | null
  }[]                        // 一律包含 rare variant，是否顯示由前端依 locked 決定
}[]
```

- `GET /api/pikmins` 回應 `{ rev, full, pikmins }`。
- 寫入回應 `{ rev, pikmin, category: { id, locked } }`（`POST` 新建時 201，其餘 200）。

錯誤碼：400 輸入驗證失敗、401 未登入、404 pikmin 不存在或已刪除（`PUT`）／不存在（`DELETE`）、409 `id` 已被其他使用者使用、422 違反一致性規則或 category / variant 不存在。

登入相關：
- 前端與 API 同源（開發時由 Vite proxy，正式環境預計由 Pages 轉送 `/api`），callback 網址為 `${WEB_ORIGIN}/api/auth/google/callback`。
- session cookie 為 `sid`；`WEB_ORIGIN` 為 https 時改用 `__Host-sid` 並加上 Secure。session 有效 30 天。
- 只儲存 Google 確認過（`email_verified`）的 email。

## 安全規則

- `user_id` 一律從 session 取得，絕不從請求內容讀取。
- 所有輸入以 Zod 驗證。
- 寫入類 API 加速率限制。
- 提供帳號刪除（連同所有資料）。

## 主資料

- 以 `seed/*.yaml` 維護，可拆成多個檔案（依檔名排序後合併，順序影響 `sort_order`）。seed 腳本以 id 做 upsert，可重複執行。
- 每個 variant 都要明確寫出，沒有省略捷徑；`type` 寫在每個 variant 上（不細分的 category 省略即為 NULL），`rare` 省略為 false。
- id 規則：
  - 整份主資料內全域唯一（category、variant 共用同一個命名空間）。
  - 只能使用小寫英數字與連字號，例如 `forest-acorn-red`。
  - 一經使用永久不變，也不可重複使用已移除的 id。
- 順序依 YAML 中的排列。
- `image_url` 可省略；有填時必須是 `https://` 開頭。不檢查網址是否有效（前端統一處理載入失敗）。
- 換圖時上傳成新檔名再更新網址，不要覆蓋同名檔案（避免瀏覽器與 CDN 快取舊圖）。
- 違反「主資料會隨遊戲更新變動」中不允許的變更（改 id、移除、搬移）時 seed 報錯，不可靜默處理。
- seed 偵測到任何變動時，`catalog_meta.version` 加一。
- 修改 variant 的顏色時，seed 一併更新已指定該 variant 的 pikmin 的 `color_id`（理論上不會發生，但保持一致）。

```yaml
colors: [red, yellow, blue, purple, white, pink, gray, ice]

categories:
  - id: forest
    name: 森林
    image_url: https://pub-xxxx.r2.dev/categories/forest.webp
    variants:
      - { id: forest-acorn-red, type: 橡栗, color: red, name: 紅, image_url: https://pub-xxxx.r2.dev/variants/forest-acorn-red.webp }
      - { id: forest-acorn-yellow, type: 橡栗, color: yellow, name: 黃 }
      # ...其餘六色
      - { id: forest-stag-beetle-red, type: 鍬形蟲, color: red, name: 紅 }
      # ...
      - { id: forest-rare-acorn-red, type: 稀有-橡栗, rare: true, color: red, name: 紅 }
      # ...

  # 麵包店的兩個特別之處：
  # 1. 原本沒有細分（variant 都沒有 type），遊戲更新後拆成兩組：
  #    原本的 variant 補上 type「法國麵包」（id 不變，進度保留），另外新增「糕點」。
  #    更新前的寫法：
  #      variants:
  #        - { id: bakery-main-red, color: red, name: 紅 }
  # 2. 完成後只有「稀有-法國麵包」；「稀有-糕點」目前沒有。
  - id: bakery
    name: 麵包店
    variants:
      - { id: bakery-main-red, type: 法國麵包, color: red, name: 紅 }   # 早期 id 保留不變，只補上 type
      # ...
      - { id: bakery-pastry-red, type: 糕點, color: red, name: 紅 }
      # ...
      - { id: bakery-rare-baguette-red, type: 稀有-法國麵包, rare: true, color: red, name: 紅 }
      # ...
      # 稀有-糕點：遊戲尚未推出，推出後在此新增（type: 稀有-糕點, rare: true）

  - id: weather-rainy
    name: 雨天
    variants:                           # 沒有 type：不細分
      - { id: rainy-a, color: blue, name: 款式A }
      - { id: rainy-b, color: blue, name: 款式B }
      - { id: rainy-c, color: blue, name: 款式C }

  - id: electronics
    name: 電器行
    variants:
      - { id: battery-1, type: 電池, color: yellow, name: 電池1 }
      # ...共六款
      - { id: fairy-lights-1, type: 仙女燈, color: yellow, name: 仙女燈1 }
      - { id: fairy-lights-2, type: 仙女燈, color: yellow, name: 仙女燈2 }
```

`colors` 為固定的顏色清單，只用於驗證，必須等於上述 8 色且順序相同（順序即 `pikmin_colors.id`）。

## 部署與限制

- Workers Free：每日 100,000 次請求（UTC 午夜重置），每請求 CPU 10ms（等待資料庫不計），超量回 Error 1027。
- Neon Free：1 GB 儲存，閒置 5 分鐘縮到零，首次請求有冷啟動。
- Worker 與新加坡資料庫有距離：減少每個請求的查詢次數，考慮啟用 Smart Placement。
- R2 的 `r2.dev` 網址有速率限制（超過回 429），只用於開發；正式環境需要自訂網域（網域 DNS 需在 Cloudflare）。
- 升級路線：Workers 付費版（US$5/月），或將 Hono 程式碼搬到 Fly.io。

## 待決定

- 主資料完整內容（所有 category、variant 與圖片）
- 正式環境的網域配置：前後端是否同源（Pages 轉送 `/api`，或改用跨站 cookie 與 CORS）、R2 圖片的自訂網域

## 規格變更：程式碼待改

本次規格變更（pikmin 取代數量、移除 decorType、RESTful API）尚未套用到程式碼。現有使用者資料不保留：

- 資料庫：移除 `decor_types`、`decor_type_role`、`user_progress`、`unlock_source`、`applied_ops`；`variants` 改為 `category_id` + `type` + `rare`；新增 `pikmins`、`pikmin_status`；`user_unlocks` 只留 `unlocked_at`。刪除舊 migration 重新產生，清空資料庫後重新 migrate 與 seed。
- seed：改為 category → variant 結構（每個 variant 寫 `type`、`rare`），移除 decorType 相關驗證；修改 variant 顏色時回寫 pikmin 的 `color_id`。
- shared：categories 回應、pikmin schema（建立、更新）、列表與寫入回應、export 格式；完成判定改為由 pikmin 統計；移除 decorType、`Counts`、`MAX_COUNT`、ops 相關 schema 與函式。
- API：新增 `GET /api/categories`、`/api/pikmins` 的 CRUD、一致性檢查、解鎖與鎖回判定；移除 `/api/catalog`、`/api/me/progress`、`/api/me/ops`、`/api/me/summary`、`/api/me/unlocks`。
- 前端：本次不改（改完 API 後舊畫面暫時無法使用），下一輪再設計 pikmin 的介面與同步。

## 尚未實作

- 寫入類 API 的速率限制
- `GET /api/export`、`POST /api/import`、`DELETE /api/me`
- 過期 session、已軟刪除一段時間的 pikmin 的定期清除（例如 Workers Cron Trigger）
- pikmin 照片上傳（R2，`photo_key`）
- session 使用中自動延長
- PWA（Service Worker 快取 HTML、JS 與圖片），讓完全離線時也能開啟
