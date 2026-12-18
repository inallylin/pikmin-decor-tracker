# 皮克敏飾品收藏追蹤器

追蹤 Pikmin Bloom 飾品皮克敏的收集進度。需要多裝置同步、多使用者，進度一律存在後端。

> **規格變更進行中**：資料庫、seed、shared、API 已改為 pikmin / RESTful 設計；主資料也已改為 types 格式（自動組成 variant id、移除 name、rock）；資料流改為完全線上（不做離線、`GET /api/pikmins` 不再有 since）。登入已改為不使用 cookie 的 refresh / access token（見「登入」），前後端皆完成。前端有登入、收藏列表（`CollectionList`）與 batch 新增（`POST /api/pikmins/batch`、`BatchCreateModal`）；單筆編輯介面待討論。待辦見文末「規格變更：程式碼待改」。

## 技術選型（已定案）

| 項目 | 選定 |
|---|---|
| 前端 | Vue 3 + TypeScript，部署於 Cloudflare Pages |
| UI 元件 | Naive UI（個別 import，不用自動 import 外掛） |
| Icon | `@tabler/icons-vue`（個別 import，例如 `IconPlant`） |
| 前端狀態 | Pinia |
| 前端路由 | Vue Router（`/`、`/auth/callback/google`） |
| 後端 | Hono（TypeScript），部署於 Cloudflare Workers Free |
| 資料庫 | PostgreSQL，Neon Free（新加坡區域） |
| ORM | Drizzle（搭配 Neon serverless driver） |
| 驗證 | Zod，schema 放在 `packages/shared`，前後端共用 |
| 登入 | Google OAuth（前端主導 PKCE，後端以 `openid-client` v6 換 token）+ refresh token（後端可撤銷）換短效 access JWT，以 `Authorization` header 傳送，不使用 cookie |
| 圖片 | Cloudflare R2，手動上傳後把網址寫進 seed（開發用 `r2.dev`，正式環境改自訂網域） |
| 套件管理 | pnpm workspace |
| Lint | ESLint flat config（根目錄 `eslint.config.js`，全 monorepo 共用） |

不使用 Fastify：Workers 不是 Node.js 環境。後端程式碼應保持可攜，日後可能搬到 Node 主機（Fly.io），避免依賴 Workers 專屬 API 到無法替換的程度。

- 登入使用 `openid-client` 而非 Better Auth 等框架：只負責取得 Google 身分，`users`、`refresh_tokens` 維持本文件的設計。
- 不使用 cookie：前後端不必同源、不受第三方 cookie 限制、免疫 CSRF，也方便日後其他 client 使用。代價是 token 由 JS 保存（XSS 風險，見「安全規則」）。
- TypeScript 固定 6.x（`pnpm-workspace.yaml` overrides）：vue-tsc 尚不支援 TypeScript 7。

## 用語

討論與程式碼一律使用資料的實際名稱，不另取中文用語。

| 名稱 | YAML | 資料庫 | TypeScript |
|---|---|---|---|
| category | `categories` | `categories` | `Category` |
| variant | `variants` | `variants` | `Variant` |
| type（variant 的分組 key） | `types[].type` | `variants.type`、`pikmins.type` | `Variant.type`、`Pikmin.type` |
| rare（稀有 variant） | `types[].rare` | `variants.rare` | `Variant.rare` |
| pikmin（使用者擁有的一隻） | — | `pikmins` | `Pikmin` |
| pikmin 的階段 | — | `pikmin_status`：`pot` / `sprout` / `decor` | `PikminStatus` |

- `decor` 專指 pikmin 的第三階段（裝飾），不可用來稱呼 variant；指向 variant 的欄位一律叫 `variantId`。
- `type` 是 variant 的分組 key（例如 `acorn`、`rare-acorn`、`default`），不是實體、沒有獨立的表；它是 variant id 的一部分，也是翻譯 key。舊設計的 decorType 已移除。
- 不用 `style` 稱呼 variant（Vue 的 `style` 屬性不能當 prop 名稱）。
- 主資料不存顯示文字（category、type、顏色的名稱），一律由前端翻譯處理（見「翻譯」）。

## 程式碼慣例

- 風格依 ESLint：不加分號、單引號、無尾逗號、縮排 2。修改後執行 `pnpm lint`（可用 `pnpm lint:fix`）。
- 函式一律寫成 arrow function：`const onLogout = async () => { ... }`，不用 `function` 宣告或 `const f = function () {}`（ESLint `func-style`、`no-restricted-syntax` 強制；generator 例外）。arrow function 不會 hoist，須先定義再於模組頂層呼叫。
- 函式括號前的空格依 Prettier 慣例：`async () =>` 的 `async` 後面加空格（ESLint `@stylistic/space-before-function-paren`）。
- Vue 單檔元件的區塊順序：`<script>` → `<template>` → `<style>`（ESLint `vue/block-order` 強制）。
- `<script setup>` 內的 import 分組、區段註解與區段順序見 skill `.claude/skills/vue-sfc-style/SKILL.md`。
- `apps/web/src` 一律以 `@/` 絕對路徑 import，禁止 `./`、`../`（ESLint 強制）。
- `apps/api` 的 tsconfig 分為 `tsconfig.app.json`（Worker，無 Node 型別）與 `tsconfig.node.json`（`drizzle.config.ts`）。
- 服務層（`apps/api/src/services`）不依賴 HTTP 框架，以錯誤類別表示失敗，由 `app.onError` 統一轉成狀態碼。

## 專案結構

```
apps/web        Vue 前端
  src/api         API 呼叫（帶 access token、401 換發後重送）
  src/stores      Pinia store（auth、categories、pikmins）
  src/lib         純函式（PKCE、returnTo 檢查、variant 分組、batch 表單的列）
  src/components  元件；src/pages 頁面；src/router.ts 路由
apps/api        Hono 後端（Workers）
  src/routes      路由（只負責驗證輸入與開交易）
  src/auth        Google 換 token、refresh / access token
  src/middleware  requireAuth（驗證 Authorization 的 JWT）
  src/services    商業邏輯（pikmin、解鎖）與錯誤類別
  scripts/        db-reset（重建資料庫）、smoke（API smoke test）
packages/shared Zod schema、型別、顏色常數、完成判定
seed/           主資料 YAML 與 seed 腳本
```

## 開發

- 機密：`apps/api/.dev.vars`（`DATABASE_URL`、`GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`、`JWT_SECRET`）、`seed/.env`（`DATABASE_URL`）。修改 `.dev.vars` 後需重啟 wrangler。前端 `apps/web/.env.local` 的 `VITE_GOOGLE_CLIENT_ID`（與 `GOOGLE_CLIENT_ID` 相同，不是機密）。
- 啟動：`pnpm dev:api`（wrangler，:8787）、`pnpm dev:web`（Vite，:5173，`/api` 轉給 wrangler）。
- 資料庫：草稿階段不使用 migration。改了 `apps/api/src/db/schema.ts` 後執行 `pnpm db:reset`：清空整個資料庫 → `drizzle-kit push` 依 schema 重建 → seed。所有資料（含使用者、refresh token）都會刪除，需重新登入。只改主資料時執行 `pnpm seed` 即可。正式上線前再改回 migration。
- API smoke test：先 `pnpm dev:api`，再 `pnpm smoke`（`apps/api/scripts/smoke.ts`）。在資料庫建立暫時使用者並於結束時刪除，依賴 `seed/catalog.yaml` 的範例主資料；改了後端行為時一併更新。
- 手動測試 API：`docs/insomnia.json`（說明見 `docs/insomnia.md`）。
- 檢查：`pnpm lint`、`pnpm typecheck`、`pnpm test`。

## 領域規則

- 兩層結構：category → variant，深度固定不擴充。
  - 一個 category 有一到多個 variant；variant 是最小收集單位（圖鑑的一格）。
  - variant 以 `type` 分組，例如森林的 `acorn`、`beetle`。`type` 必填，只能用小寫英數字與連字號；遊戲中沒有細分的 category（例如壽司餐廳）寫 `default`。
  - 同一個 type 內的 variant 的 `rare` 一致。`rare = true` 的 type 是 category 完成後解鎖的稀有款式，例如 `rare-acorn`。一個 category 可以有零到多個 rare type。
- 皮克敏顏色固定 8 種：red、yellow、blue、purple、white、pink、rock、ice。
- 每個 variant 恰有一個顏色。同一個 category（或同一個 type）內可以有多個同色 variant，也可以缺某些顏色。
- 顯示文字（category、type、顏色的名稱）不存在主資料中，由前端依 id 與語系翻譯（見「翻譯」）。
- 進度以 pikmin 逐隻記錄，見下方「pikmin」。

### 範例

- 森林：type `acorn`、`beetle` 各有八色各一款；完成後解鎖 rare 的 `rare-acorn`、`rare-beetle`。
- 麵包店：type `baguette`、`pastry`；完成後只有 rare 的 `rare-baguette`，目前沒有 `rare-pastry`。
- 壽司餐廳：`default`，七款各一色（缺冰）。
- 學院：`default`，三款（紅、黃、藍）。
- 雨天：`default`，三款都是藍色。
- 公園：type `clover`、`four-leaf-clover`。
- 電器行：type `battery` 六款、`fairy-lights` 兩款，全部是黃色。

### 主資料會隨遊戲更新變動

以下情況都只需修改 seed，不改 schema：

- 新增 category、type、variant（包含新增 rare type，例如麵包店日後追加 `rare-pastry`）。同色 variant 只能加在該 type 的同色款之後（見「主資料」的 id 規則）。
- 修改 category 的圖片與 `pot_shows_type`；修改 type 的 rare；修改 variant 的顏色、圖片。
- 調整 category、type 的順序，以及 type 內不同色 variant 的順序。

不允許（seed 報錯，交由人工處理）：

- 修改任何 id（包含修改 type：type 是 variant id 的一部分）。
- 移除 category 或 variant。
- 把 variant 搬到其他 category。

`type` 一經使用就不再改名：遊戲更新把原本沒有細分的 category 拆成多組時（例如麵包店原本不細分，更新後拆成 Baguette 與糕點），原本的 `default` 保留，只調整前端的顯示文字，使用者進度因此不受影響。真的無法相容時再另行討論。

### 分組顯示

- variant 依 `type` 分組，組的順序依 YAML 中 type 的順序。
- 非 rare 的組在前，rare 的組另外顯示在「稀有」區塊。
- category 中只有一個非 rare 的 type 時，直接展開，不顯示組名。

### 翻譯

- 前端提供 en / zh 兩種語系，翻譯檔放在前端，以 id 取得顯示文字：
  - category：`category.<categoryId>`
  - type：`type.<categoryId>.<type>`
  - 顏色：`color.<colorCode>`
- variant 的顯示文字由「type 名稱 + 顏色名稱」組成；同一個 type 內同色有多款時加上序號。
- 主資料新增 category 或 type 時，同時補上前端翻譯；缺翻譯時退回顯示 id。

### pikmin

使用者擁有的每一隻皮克敏一筆紀錄，可建立、修改、刪除（刪除用於修正加錯，資料庫為軟刪除）。

- 階段 `status`：盆 `pot` → 苗 `sprout` → 裝飾 `decor`。遊戲中不會倒退，但允許使用者任意修改（修正標錯），往回改的確認由前端處理。萬步盆沒有苗階段，直接從盆變裝飾。
- 野放：`releasedAt` 有值即為已野放，任何階段都可以野放，與 `status` 無關。
- 拿到盆時能確定的資訊不一，因此只有 `categoryId` 必填，`type`、`color`、`variantId` 逐步補上：

  | 情況 | category | type | 顏色 | variant |
  |---|---|---|---|---|
  | 森林（盆上看得出 type 與顏色，同 type 同色只有一款） | 確定 | 確定 | 確定 | 可推得 |
  | 雨天（只有 `default`，三款都是藍色） | 確定 | 確定 | 確定 | 裝飾時才知道 |
  | 電器行（全黃；盆看得出 battery / fairy-lights，battery 有六款） | 確定 | 確定 | 確定 | 裝飾時才知道 |
  | 公園（盆看不出三葉草或四葉草） | 確定 | 裝飾時才知道 | 確定 | 裝飾時才知道 |
  | 萬步盆 | 確定 | 裝飾時才知道 | 裝飾時才知道 | 裝飾時才知道 |

  - 一般盆上能否看出 type 無法由主資料推得，由 category 的 `pot_shows_type` 標記（見「主資料」；公園為 `false`）。
  - variant 可由盆推得 = `pot_shows_type` 為 `true`，且該 type 的該顏色只有一款非 rare variant。
  - 只能推得唯一值時可自動帶入：category 只有一個非 rare type 時帶入該 type（即使是萬步盆），只有一種顏色時帶入該顏色。batch 新增依此決定可輸入的列（見「batch 新增」）。

- 一致性規則（後端以寫入後的最終狀態檢查，違反回 422）：
  - `categoryId` 建立後不可修改（加錯 category 就刪除重建）。
  - `variantId` 有值時必須屬於該 category；後端以 variant 回寫 `type`、`color`（請求另外帶了不一致的 `type` 或 `color` 則回 422）。
  - `variantId` 有值時，`type`、`color` 只能透過更換 variant 改變。`variantId` 為空時兩者可自由修改（或為空），但：
    - `type` 必須是該 category 中存在的**非 rare** type（遊戲中沒有稀有盆）。
    - `color` 必須是該 category 中存在的顏色；`type` 也有值時，必須是該 type 中存在的顏色。
  - `status = decor` 時 `variantId` 必填。
  - 清空 `variantId` 允許（修正手誤），`type`、`color` 保留。
- rare 與解鎖的不變條件：**有未刪除的 rare pikmin（variant 為 rare）→ 該 category 一定已解鎖**。違反時回 409（見「解鎖判定」）。
  - 遊戲中沒有稀有盆：`variantId` 為空的 pikmin 一律視為非 rare，不受此限制。
- 文字欄位 `name`（50 字）、`location`（200 字）、`remark`（1000 字）不可為 NULL，預設空字串。
- `foundAt` 必填（前端預設為當下）；`createdAt`、`updatedAt` 由伺服器寫入。
- 照片：資料庫預留 `photo_key`（R2 物件 key，可為 NULL），上傳流程尚未設計，API 暫不開放寫入。
- 不記錄各階段的發生時間；日後需要時以 log 處理。

### 完成判定（即時計算，不存欄位）

- variant 已取得 = 有至少一隻未刪除、`status = decor`、`variant_id` 為該 variant 的 pikmin（野放不影響）。
- category 完成 = 所有非 rare variant 都已取得。
- 各 variant 的盆、苗、裝飾數量（庫存）不另存，由未刪除、未野放的 pikmin 即時統計（遊戲中野放後就不在庫存）。已取得的判定仍包含已野放的。

### 解鎖判定（只由系統自動判定，不開放手動）

- 解鎖以 category 為單位，記錄在 `user_unlocks`（有資料列 = 已解鎖）。rare variant 解鎖 = 所屬 category 已解鎖；日後新增的 rare variant 在已解鎖的 category 中直接視為已解鎖。
- 解鎖：寫入 pikmin 後，該 category 完成且目前為鎖定 → 新增解鎖紀錄。
- 鎖回：寫入前後比較，某個非 rare variant 的已取得狀態由「是」變「否」（改 status、刪除、更換 variant 皆可能造成）→ 刪除該 category 的解鎖紀錄。
- 其他情況一律不改變解鎖狀態：
  - 野放（不影響 status）。
  - 遊戲更新新增 variant（category 因此不再完成，但仍維持解鎖，與遊戲一致）。
  - 更換 variant 但舊 variant 仍有其他裝飾。
- 每個寫入請求各自判定，在同一個交易內完成。
- 維持「有 rare pikmin → 已解鎖」，以下寫入整筆拒絕（409，交易回滾）：
  - 會造成鎖回，但寫入後該 category 仍有未刪除的 rare pikmin → `rare_pikmins_exist`。使用者需先刪除或修改所有 rare pikmin 再操作。
  - category 未解鎖時，建立 rare pikmin 或把 pikmin 改成 rare variant → `category_locked`。
- 前端在送出前先以目前載入的資料做同樣的檢查並提早顯示錯誤；後端的檢查是最後防線（例如其他裝置剛新增、尚未重新載入的 rare pikmin）。

| 情境 | 結果 |
|---|---|
| 每個非 rare variant 都有裝飾 | 解鎖 |
| 已解鎖，把某 variant 唯一的裝飾改回盆或苗、或刪除 | 鎖回 |
| 已解鎖，改回的 variant 還有其他裝飾 | 不變 |
| 森林唯一的紅色橡栗裝飾改成黃色橡栗 | 紅色橡栗失去最後一隻 → 鎖回 |
| 會鎖回，但森林還有稀有-橡栗 pikmin | 拒絕（409 `rare_pikmins_exist`），不寫入 |
| 森林未解鎖，建立稀有-橡栗 pikmin | 拒絕（409 `category_locked`） |
| 野放 | 不變 |
| 遊戲更新新增 variant | 不變 |

## 資料模型

主資料的 id 是 seed 中的文字（category 手動指定，variant 由 seed 自動組成），直接作為主鍵，所有環境一致。顯示文字不存資料庫。

```sql
CREATE TABLE pikmin_colors (
  id SMALLINT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,      -- red、yellow、...、rock、ice
  sort_order SMALLINT NOT NULL
);

CREATE TABLE categories (
  id TEXT PRIMARY KEY,            -- seed 指定，例如 'forest'
  image_url TEXT,
  pot_shows_type BOOLEAN NOT NULL DEFAULT TRUE,   -- 一般盆上能否看出 type（見「pikmin」）
  sort_order INT NOT NULL
);

CREATE TABLE variants (
  id TEXT PRIMARY KEY,            -- seed 自動組成，例如 'forest-acorn-red'
  category_id TEXT NOT NULL REFERENCES categories(id),
  type TEXT NOT NULL,             -- 分組 key，例如 'acorn'；不細分時為 'default'
  rare BOOLEAN NOT NULL DEFAULT FALSE,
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
  progress_rev BIGINT NOT NULL DEFAULT 0,   -- 每次寫入 pikmin 加一（見「寫入與前端資料流」）
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 一台裝置（一次登入）一筆；刪除資料列 = 撤銷，之後無法再換 access token
CREATE TABLE refresh_tokens (
  id TEXT PRIMARY KEY,            -- 隨機 token 的 SHA-256（資料庫外洩時無法直接使用）
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT now()   -- 每次換發更新；超過 90 天未使用即失效
);
CREATE INDEX ON refresh_tokens (user_id);

CREATE TYPE pikmin_status AS ENUM ('pot', 'sprout', 'decor');

CREATE TABLE pikmins (
  id UUID PRIMARY KEY,                       -- 前端產生
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id),   -- 建立後不可修改
  type TEXT,                                 -- 非 rare type；variant 有值時由 variant 回寫（type 沒有獨立的表，不設外鍵）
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
  deleted_at TIMESTAMPTZ,                    -- 軟刪除（保留紀錄，日後定期清除）
  CHECK (variant_id IS NULL OR (color_id IS NOT NULL AND type IS NOT NULL)),
  CHECK (status <> 'decor' OR variant_id IS NOT NULL)
);
CREATE INDEX ON pikmins (user_id, category_id);
-- 其餘一致性規則（variant 屬於該 category、type 與顏色存在等）由服務層檢查

-- 解鎖紀錄：只由系統自動寫入；鎖回時刪除資料列
CREATE TABLE user_unlocks (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id),
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, category_id)
);
```

## 寫入與前端資料流

完全線上：不做離線佇列，資料以伺服器回應為準。

- pikmin 以 RESTful API 寫入（見「API」），不需要操作紀錄表：
  - `POST /api/pikmins`：`id`（uuid）由前端產生，不可重複。`id` 已存在時一律回 409 `id_conflict`，不論屬於哪個使用者、是否已刪除，且優先於其他檢查。訊號差、請求逾時後以同一個 `id` 重送時收到 `id_conflict`，代表上次其實已成功，前端應重新取得列表；不會建立兩隻。
  - `PUT /api/pikmins/:id`：整筆取代可編輯的欄位，以最後寫入為準，不做樂觀鎖。
  - `DELETE /api/pikmins/:id`：設定 `deleted_at`；已刪除時回 404（與 `PUT` 一致）。
  - `POST /api/pikmins/batch`：以目標數量一次新增多隻（見「batch 新增」）。
- 寫入前先將 `users.progress_rev` 加一（同時鎖住該使用者列），同一使用者的寫入因此依序執行，解鎖判定不會互相干擾；`progress_rev` 也用於 `GET /api/categories` 的 ETag。
- 解鎖與鎖回在同一個交易內判定（見「解鎖判定」），寫入回應帶有該 category 最新的 `locked`。
- 注意：Neon 的 HTTP driver 不支援互動式交易，需要交易的路徑使用 Neon 的 WebSocket Pool（每個請求內建立與關閉）。

### batch 新增

讓使用者快速把遊戲中的庫存同步進來。只新增，不編輯、不刪除。

`POST /api/pikmins/batch`：

```ts
{
  items: {
    categoryId: string
    type: string | null
    color: ColorCode | null
    variantId: string | null
    pot: number              // 目標數量，0 ~ 99
    sprout: number
    decor: number
  }[]                        // 1 ~ 100 筆；所有數量合計 ≤ 500
}
```

- 送的是**目標值**（「我現在有幾隻」），不是差值：伺服器以同一個 key `(categoryId, type, color, variantId)` 計算目前數量（未刪除、未野放），各 status 建立 `目標 − 目前` 隻；差值為負時當成 0，不刪除也不報錯。因此逾時重送是安全的（差值已為 0），不需要 `id_conflict` 機制；代價是另一台裝置剛好也新增了同一格時，兩邊的新增會合併而非疊加。
- `type`、`color`、`variantId` 的規則與單筆相同（見「pikmin」的一致性規則）：`variantId` 有值時 `type`、`color` 由後端回寫，比較 key 時使用回寫後的值。
- 驗證（400）：同一批的 key 重複（以回寫後的值比較）；`variantId` 為空但 `decor > 0`；數量超出範圍。
- 一致性（422）：違反「pikmin」的一致性規則（category / variant / type / 顏色不存在或不一致）。
- 解鎖：以**寫入前**的解鎖狀態檢查，會建立 rare pikmin 而 category 未解鎖 → 409 `category_locked`。寫入後各 category 照一般規則判定解鎖（新增不會造成鎖回）。
- 新增的 pikmin：`id` 由伺服器產生（batch 不適用前端產生 id 的規則），`foundAt` 為伺服器當下時間，文字欄位為空字串。
- 整批在同一個交易內完成：`progress_rev` 加一一次，任何錯誤整批回滾。
- 回應 201：`{ pikmins: Pikmin[], categories: { id, locked }[] }`。`pikmins` 只含這次新建的（可為空），`categories` 含 `items` 涉及的每個 category。
- 後端只檢查上述一般規則；下方表單的情境規則（哪些列、哪些欄可以填）只在前端限制。

前端表單（NModal）：

- 入口：`CategoryCard` 的 `#header-extra` 放 `IconPlus` 按鈕，category 由卡片帶入、不可改。
- 標題為 category；下方 type-selector 切換 type（只有一個可選的 type 時不顯示）。未解鎖時 rare type 不出現在 selector。切換 type 時保留已填的數字，存檔時一次送出所有 type 的變更。
- 表格：每列一個 key，欄為 pot / sprout / decor 的數字輸入。`type` 為 null 的列放在最上方，不隨 type 切換；其下是目前 type 的列（一般盆列在前，再來是 variant 列；依顏色順序，同色多款依原順序，翻譯完成前以 variant id 區分）。
- 輸入初始值為該 key 目前的庫存（未刪除、未野放），只能往上加，不可低於初始值。存檔時只送有變動的列；沒有任何變動時停用存檔按鈕。按鈕為「取消」「存檔」，靠右。
- 有哪些列、可填哪些欄由主資料推得（只看非 rare variant；停用的欄不可輸入；自動帶入與「可由盆推得」的定義見「pikmin」）：
  - **萬步盆列**（一列）：`variantId` 為 null，`type`、`color` 能自動帶入就帶入，否則為 null。只有 pot（萬步盆沒有苗階段）。
  - **一般盆列**（`variantId` 為 null，可填 pot、sprout）：
    - `pot_shows_type = true`：同 type 同色有兩款以上時，該「type + 顏色」一列。
    - `pot_shows_type = false`：每個顏色一列，`type` 自動帶入或為 null。
  - **variant 列**：可由盆推得時 pot、sprout、decor 都可填；否則只有 decor。rare variant 一律只有 decor。
  - 萬步盆列與某個一般盆列的 key 相同時合併為一列，可填 pot、sprout（例如雨天的 `default` + 藍：只有一種顏色時不區分萬步盆與一般盆）。

  | category | `type` 為 null 的列（最上方） | type 區塊內 |
  |---|---|---|
  | 森林 | 萬步盆：pot | variant 列：pot / sprout / decor |
  | 雨天 | （無；合併後的列帶有 type `default`） | 未知（`default` + 藍）：pot / sprout；variant 列：decor |
  | 電器行 | 萬步盆（黃）：pot | 一般盆（battery + 黃、fairy-lights + 黃）：pot / sprout；variant 列：decor |
  | 公園 | 萬步盆：pot；每個顏色的一般盆：pot / sprout | variant 列：decor |
  | 學院（只有 `default`，三色各一款） | （無） | 萬步盆（`default`）：pot；variant 列：pot / sprout / decor |

- 送出時顯示讀取中；成功後把回應的 `pikmins` 加進 pikmins store、以 `categories[].locked` 更新 categories store，關閉表單。
- 失敗時保留表單：網路錯誤或 5xx 可按「重試」（重送同一個 body，安全）；409 `category_locked`、404 / 422 依「前端資料流」處理。

### 前端資料流

- 資料只存在記憶體（Pinia）：登入後以 `GET /api/categories`、`GET /api/pikmins` 載入；不使用 IndexedDB 或 localStorage 快取。
- 寫入時等待伺服器回應（送出按鈕顯示讀取中），成功後以回應的 `pikmin` 與 `category.locked` 更新畫面；不做樂觀更新。
- 送出失敗時保留表單內容並顯示錯誤：
  - 網路錯誤或 5xx：可按「重試」重送同一個請求（`POST` 沿用同一個 `id`）。
  - 401：依「登入」的流程換發 access token 後重送一次；換發失敗則回到登入頁。
  - 409 `id_conflict`（重試建立時）：上次的請求其實已成功，關閉表單並重新取得列表。
  - 其他 409：依錯誤代碼顯示訊息，例如 `rare_pikmins_exist`：「更新導致稀有解鎖被取消，請先移除所有稀有 pikmin 再進行操作」。
  - 404 / 422：顯示錯誤並重新載入資料（可能是其他裝置已修改）。
- 寫入前先以目前載入的資料檢查 rare 與解鎖的不變條件，違反時直接顯示錯誤、不送出。
- 其他裝置的變動：`visibilitychange` 回到前景時重新取得 `GET /api/pikmins`（全部）與 `GET /api/categories`（ETag，沒有變動時回 304）。
- 斷線時顯示錯誤，連線恢復後重新載入。
- 完成度在前端以 shared 的判定函式即時計算；解鎖狀態以伺服器回傳的 `locked` 為準。

### 前端顯示

- variant 格子保留顏色邊框；有 `image_url` 時顯示圖片，下方顯示翻譯後的名稱與統計數量。
- 沒有圖片或圖片載入失敗時，退回顯示顏色與翻譯後的名稱。
- 圖片延遲載入（`loading="lazy"`）。
- category 有 `image_url` 時顯示在標題旁。
- rare variant 依 `locked` 決定是否顯示或顯示為鎖定。

## API

路徑一律用複數名詞，集合與單筆共用（`/api/pikmins`、`/api/pikmins/:id`）。使用者一律從 access token 取得，不放在路徑中；`/api/me` 只代表帳號本身。除了 `/api/auth/*` 與 `GET /api/categories`（未登入可用），其餘一律需要 `Authorization: Bearer <accessToken>`。

```
POST   /api/auth/google                 { code, codeVerifier, nonce } → 建立或更新 users、建立 refresh token
POST   /api/auth/refresh                { refreshToken } → 換發 access token
POST   /api/auth/logout                 { refreshToken } → 刪除該 refresh token（204）
GET    /api/me                          目前登入者（id、email、displayName）
DELETE /api/me                          刪除帳號（連同所有資料）
GET    /api/categories                  主資料與解鎖狀態（未登入時全部 locked）
GET    /api/pikmins                     pikmin 列表（全部未刪除）
POST   /api/pikmins                     建立 pikmin
POST   /api/pikmins/batch               以目標數量批次新增（見「batch 新增」）
PUT    /api/pikmins/:id                 更新 pikmin（整筆取代，不可改 categoryId）
DELETE /api/pikmins/:id                 刪除 pikmin（軟刪除）
GET    /api/export                      匯出 JSON（pikmin 列表，以主資料 id 識別）
POST   /api/import                      匯入 JSON
```

`GET /api/categories` 回應（陣列依 `sort_order`；ETag 由主資料版本與使用者的 `progress_rev` 組成）：

```ts
type CategoriesResponse = {
  id: string
  imageUrl: string | null
  potShowsType: boolean      // 一般盆上能否看出 type
  locked: boolean            // 沒有 rare variant 的 category 也照實回傳
  variants: {
    id: string
    type: string             // 不細分時為 'default'
    rare: boolean
    color: ColorCode
    imageUrl: string | null
  }[]                        // 一律包含 rare variant，是否顯示由前端依 locked 決定
}[]
```

- `GET /api/categories` 不論 `locked` 都回傳 rare variant：回應與主資料一致，前端可把未解鎖的稀有款顯示為鎖定，隱藏或顯示為鎖定由前端決定。
- `GET /api/pikmins` 回應 `{ pikmins }`。
- 寫入回應 `{ pikmin, category: { id, locked } }`（`POST` 201，其餘 200）。batch 的回應見「batch 新增」。`DELETE` 回應的 `pikmin.deletedAt` 有值。

錯誤碼：

| 狀態碼 | 情況 | 回應 |
|---|---|---|
| 400 | 輸入驗證失敗 | `{ error: 'invalid_request', ... }` |
| 401 | 未帶 access token、無效或過期；refresh token 已撤銷或閒置過期 | `{ error: 'unauthorized' }` |
| 404 | pikmin 不存在或已刪除（`PUT`、`DELETE`） | `{ error: 'not_found' }` |
| 409 | `POST` 的 `id` 已存在（含已刪除、其他使用者的） | `{ error: 'id_conflict', message }` |
| 409 | 會造成鎖回，但該 category 還有 rare pikmin | `{ error: 'rare_pikmins_exist', categoryId, pikminIds }` |
| 409 | category 未解鎖時寫入 rare pikmin | `{ error: 'category_locked', categoryId }` |
| 422 | 違反一致性規則，或 category / variant 不存在 | `{ error: 'unprocessable', message }` |

### 登入

不使用任何 cookie。refresh token 由後端管理（可撤銷、可拒絕換發），access token 為短效 JWT。

- access token：JWT（HS256，`JWT_SECRET`），只含 `sub`（userId）、`iat`、`exp`，效期 15 分鐘。後端只驗簽章與期限，不查資料庫；因此撤銷 refresh token 後，最晚在 access token 到期時被踢出。
- refresh token：32 bytes 隨機字串（base64url），資料庫只存 SHA-256（`refresh_tokens`）。一次登入（一台裝置）一支，不輪替（避免多分頁同時換發互相作廢）。沒有絕對期限，`last_used_at` 超過 90 天即失效（換發時檢查並刪除）；每次換發更新 `last_used_at`。
- 撤銷 = 刪除資料列：登出刪除該支；刪除帳號時連同刪除（cascade）。
- Google 登入由前端主導（PKCE），伺服器不暫存登入狀態：
  1. 前端產生 `code_verifier`、`state`、`nonce`，與 `returnTo` 一起存入 sessionStorage，導向 Google（scope `openid email profile`）。
  2. Google 導回前端頁面 `${WEB_ORIGIN}/auth/callback/google`（Google Console 的 redirect URI），前端檢查 `state`。callback 依登入方式分開（`/auth/callback/<provider>`），方便日後擴充其他登入方式。
  3. 前端呼叫 `POST /api/auth/google { code, codeVerifier, nonce }`；後端以 client secret 換 token、驗證 id_token 與 nonce，建立或更新 `users`、建立 refresh token，回應 `{ accessToken, expiresIn, refreshToken }`。失敗回 401。
  4. 前端清除 sessionStorage 的登入狀態，導向 `returnTo`（只接受站內相對路徑，檢查規則見「安全規則」的 XSS）。
- `POST /api/auth/refresh` 回應 `{ accessToken, expiresIn }`。
- 前端保存：refresh token 放 localStorage（重新整理、多分頁共用）；access token 只放記憶體，各分頁各自換發。
- 前端換發時機：啟動時（有 refresh token 就先換）、到期前約 1 分鐘、API 回 401 時換發一次並重送原請求（`POST /api/pikmins` 沿用同一個 `id`，重送安全）。換發回 401 → 清除 token、回到登入頁。
- 只儲存 Google 確認過（`email_verified`）的 email。

## 安全規則

- `user_id` 一律從 access token 取得，絕不從請求內容讀取。
- 所有輸入以 Zod 驗證。
- 寫入類 API 與 `POST /api/auth/*` 加速率限制。
- 不使用 cookie，因此不需要 CSRF 防護；CORS 只允許 `WEB_ORIGIN`（不需 credentials）。
- 提供帳號刪除（連同所有資料）。

### XSS

token 由 JS 保存，XSS 即可偷走 refresh token 並在別處長期使用，因此以下規則一律遵守：

- 不插入 HTML 字串：不使用 `v-html`、`innerHTML`、`outerHTML`、`insertAdjacentHTML`、`document.write`；不使用 `eval`、`new Function`、字串形式的 `setTimeout`；不在執行期把字串編譯成 template；不以使用者輸入決定 `<component :is>` 或 `h()` 的標籤。以上由 ESLint 強制（`vue/no-v-html`、`vue/no-v-text-v-html-on-component`、`no-eval`、`no-implied-eval`、`no-new-func`、`no-restricted-properties`）。
- 第三方套件同樣不可傳入 HTML 字串（例如圖表 tooltip 的 formatter、Markdown 渲染）；翻譯字串不含 HTML，也不把使用者輸入組進翻譯字串。
- 網址屬性：Vue 不檢查 `:href`、`:src` 的內容。使用者輸入的網址（日後若有）綁到 `:href` 前只允許 `https:` / `http:`。主資料的 `imageUrl` 已由 seed 限定 `https://`。
- `returnTo`：只接受以單一 `/` 開頭、第二個字元不是 `/` 或 `\`、不含控制字元的字串（擋 `javascript:`、`//evil.com`、`/\evil.com`；瀏覽器會移除 tab、換行，`/\t/evil.com` 會變成 `//evil.com`），不符合時改為 `/`（`src/lib/returnTo.ts`）；以 router 導向（callback 用 `replace`，不留在瀏覽紀錄），不寫入 `location.href`。
- `postMessage` 的接收端一律檢查 `event.origin`（目前沒有使用）。
- 照片上傳（日後實作）：只允許 jpeg / png / webp，`Content-Type` 由伺服器決定；放在與前端不同的網域（R2 自訂網域），避免上傳的 SVG / HTML 在前端網域執行。
- API 只回 JSON（`c.json`），不把輸入反射成 HTML。
- 供應鏈：保留 lockfile，定期 `pnpm audit`；不從外部 CDN 載入 script，也不加入分析或廣告 script。
- 正式環境加上 CSP（Pages 的 `_headers`），作為最後防線：

  ```
  default-src 'self';
  script-src 'self';
  connect-src 'self' <API 網域>;
  img-src 'self' <R2 網域> https://lh3.googleusercontent.com;
  object-src 'none';
  base-uri 'none';
  frame-ancestors 'none';
  require-trusted-types-for 'script'
  ```

  - `script-src 'self'`：禁止 inline script 與 eval（Vite 正式版 build 不需要 `unsafe-eval`）。
  - `connect-src`：即使被注入，也難以把 token 送往其他網域。
  - `require-trusted-types-for 'script'`：讓 `innerHTML` 等寫法直接失效（Chromium 系瀏覽器）。
  - Naive UI 在執行期插入 `<style>`，`style-src` 可能需要 `'unsafe-inline'` 或 nonce（只影響 CSS）。上線前實測，確認 Naive UI 與 Trusted Types 相容。

## 主資料

- 以 `seed/*.yaml` 維護，可拆成多個檔案（依檔名排序後合併，順序影響 `sort_order`）。seed 腳本以 id 做 upsert，可重複執行。
- category 可寫 `pot_shows_type`（一般盆上能否看出 type，省略為 `true`）。只有一個非 rare type 的 category 寫了也沒有作用。
- 結構：category → `types`（每組寫 `type`、`rare`，兩者必填）→ `variants`（每款寫 `color`，`image_url` 可省略）。每個 variant 都要逐筆寫出。
- id 規則：
  - category 的 id 手動指定；variant 的 id 由 seed 自動組成 `{categoryId}-{type}-{color}`，例如 `forest-acorn-red`、`sushi-default-red`。
  - 同一個 type 內同色有多款時，第一款不加序號，之後依出現順序加 `-2`、`-3`，例如 `weather-rainy-default-blue`、`weather-rainy-default-blue-2`、`weather-rainy-default-blue-3`。因此同色款只能加在最後，不可調整彼此的順序（id 對應的款式會互換，seed 無法偵測）。
  - category id 與 type 只能使用小寫英數字與連字號。
  - 整份主資料內全域唯一（category、variant 共用同一個命名空間），seed 檢查重複。
  - 一經使用永久不變，也不可重複使用已移除的 id。
- 同一個 category 內 type 不可重複。
- 順序依 YAML 中的排列（variant 的 `sort_order` 為 category 內攤平後的順序）。
- `image_url` 沒有圖片時寫 `~`（YAML 的 null）或省略；有填時必須是 `https://` 開頭。不檢查網址是否有效（前端統一處理載入失敗）。
- 換圖時上傳成新檔名再更新網址，不要覆蓋同名檔案（避免瀏覽器與 CDN 快取舊圖）。
- 違反「主資料會隨遊戲更新變動」中不允許的變更（改 id、移除、搬移）時 seed 報錯，不可靜默處理。
- seed 偵測到任何變動時，`catalog_meta.version` 加一。
- 修改 variant 的顏色時，seed 一併更新已指定該 variant 的 pikmin 的 `color_id`（理論上不會發生，但保持一致）。

```yaml
colors: [red, yellow, blue, purple, white, pink, rock, ice]

categories:
  - id: forest
    image_url: https://pub-xxxx.r2.dev/categories/forest.webp
    types:
      - type: acorn
        rare: false
        variants:
          - { color: red, image_url: https://pub-xxxx.r2.dev/variants/forest-acorn-red.webp }   # forest-acorn-red
          - { color: yellow }
          # ...其餘六色
      - type: beetle
        rare: false
        variants:
          - { color: red }
          # ...
      - type: rare-acorn
        rare: true
        variants:
          - { color: red }                    # forest-rare-acorn-red
          # ...

  # 完成後只有 rare-baguette；rare-pastry 遊戲尚未推出，推出後在此新增。
  - id: bakery
    types:
      - type: baguette
        rare: false
        variants:
          - { color: red }                    # bakery-baguette-red
          # ...
      - type: pastry
        rare: false
        variants:
          - { color: red }                    # bakery-pastry-red
          # ...
      - type: rare-baguette
        rare: true
        variants:
          - { color: red }                    # bakery-rare-baguette-red
          # ...

  - id: weather-rainy
    types:
      - type: default
        rare: false
        variants:
          - { color: blue }                   # weather-rainy-default-blue
          - { color: blue }                   # weather-rainy-default-blue-2
          - { color: blue }                   # weather-rainy-default-blue-3

  - id: electronics
    types:
      - type: battery
        rare: false
        variants:
          - { color: yellow }                 # electronics-battery-yellow
          - { color: yellow }                 # electronics-battery-yellow-2
          # ...共六款
      - type: fairy-lights
        rare: false
        variants:
          - { color: yellow }
          - { color: yellow }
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
- 正式環境的網域配置：前後端是否同源（Pages 轉送 `/api`，或分開網域並開 CORS；登入不使用 cookie，兩者皆可）、R2 圖片的自訂網域
- 多種登入方式（Apple、Facebook 等）：繼續自己做，或改用 Auth0（PKCE + JS 保存的 refresh token + JWT，結構與目前最接近；改用時移除 `refresh_tokens` 與 `/api/auth/*`，後端改以 JWKS 驗證，`users` 改以 Auth0 的使用者 id 識別）
- 帳號密碼登入（若自己做）：寄信（驗證信、忘記密碼）用 Resend，需要自己的網域（SPF / DKIM）；密碼雜湊超過 Workers Free 每請求 10ms CPU，需升級 Workers 付費版或搬到 Node 主機；`users.google_sub` 需改為可為 NULL 或拆出身分表

## 規格變更：程式碼待改

pikmin 設計、主資料格式變更、改為完全線上的資料庫、seed、shared、API、token 登入（前後端）、XSS 的 ESLint 規則與 `returnTo` 檢查已完成。

正式部署時：

- Google Console 加上正式環境的 redirect URI `${WEB_ORIGIN}/auth/callback/google`。
- CSP 加入 `_headers`。

剩下前端（下一輪討論介面後再改）：

- 改用 `GET /api/categories`（ETag）、`GET /api/pikmins`、`POST` / `PUT` / `DELETE /api/pikmins`，依「前端資料流」的規則處理回應與錯誤碼。
- 首頁已有唯讀的收藏列表：`CollectionList`（呼叫 `GET /api/categories`、`GET /api/pikmins`）→ `CategoryCard`（依 type 分組，rare 組在「稀有」區塊）→ `PikminVariants`（依顏色固定兩行：red ~ purple、white ~ ice，沒有的顏色不顯示）→ `PikminSummary`（一個 variant 的圖片或顏色與 pot / sprout / decor 數量）。資料放在 Pinia store `categories`、`pikmins`（換使用者時清空），讀取中與錯誤狀態由 `CollectionList` 處理。
- `visibilitychange` 回到前景時重新取得資料、斷線恢復後重新載入（auth 已處理 `online`）。
- 寫入前在本機檢查 rare 與解鎖的不變條件。
- 加入 en / zh 翻譯（見「翻譯」），取代主資料原本的 name。
- batch 新增已完成：`categories.pot_shows_type`、`pikmins.type`、`POST /api/pikmins/batch`（含 smoke test、Insomnia）；前端 `CategoryCard` 的 `IconPlus` → `BatchCreateModal`，列由 `src/lib/batchRows.ts` 推導。格子的數量（`countsByVariant`）已改為不計已野放的。
- 單筆 pikmin 的編輯、刪除介面。

## 尚未實作

- 寫入類 API 與 `POST /api/auth/*` 的速率限制
- `GET /api/export`、`POST /api/import`、`DELETE /api/me`
- 閒置過期的 refresh token、已軟刪除一段時間的 pikmin 的定期清除（例如 Workers Cron Trigger）
- pikmin 照片上傳（R2，`photo_key`）：`<img>` 無法帶 `Authorization` header，私人照片需改用簽章網址
- 裝置管理（列出、撤銷各裝置的 refresh token；`refresh_tokens` 已有所需欄位）
