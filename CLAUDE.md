# 皮克敏飾品收藏追蹤器

追蹤 Pikmin Bloom 飾品皮克敏的收集進度。需要多裝置同步、多使用者，進度一律存在後端。

## 技術選型（已定案）

| 項目 | 選定 |
|---|---|
| 前端 | Vue 3 + TypeScript，部署於 Cloudflare Pages |
| 後端 | Hono（TypeScript），部署於 Cloudflare Workers Free |
| 資料庫 | PostgreSQL，Neon Free（新加坡區域） |
| ORM | Drizzle（搭配 Neon serverless driver） |
| 驗證 | Zod，schema 放在 `packages/shared`，前後端共用 |
| 登入 | Google OAuth + httpOnly / Secure / SameSite cookie session |
| 套件管理 | pnpm workspace |

不使用 Fastify：Workers 不是 Node.js 環境。後端程式碼應保持可攜，日後可能搬到 Node 主機（Fly.io），避免依賴 Workers 專屬 API 到無法替換的程度。

## 專案結構

```
apps/web        Vue 前端
apps/api        Hono 後端（Workers）
packages/shared Zod schema、型別、顏色常數、完成判定函式
seed/           主資料 YAML 與 seed 腳本
```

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
- 直接設定數值使用樂觀鎖：請求帶舊值，不一致回 409。
- 其他裝置以 `GET /api/me/progress?since=<rev>` 取增量（同時回傳 `user_progress` 與 `user_unlocks` 的變動）；前端在 `visibilitychange` 時拉取。
- 注意：Neon 的 HTTP driver 不支援互動式交易，需要交易的路徑使用 Neon 的 WebSocket Pool（每個請求內建立與關閉）。

## API

```
GET  /api/catalog                     主資料（含各小類別可用顏色），以 catalog_meta.version 作為 ETag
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

- Google OAuth 在 Hono 上使用的函式庫
- 前端狀態管理與離線操作佇列（IndexedDB）的實作方式
- 主資料完整內容（所有大類別、小類別、各自的可用顏色）