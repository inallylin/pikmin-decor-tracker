# Insomnia 測試

`docs/insomnia.json` 可直接匯入 Insomnia（Import → 選擇檔案），內含所有 API 請求與錯誤情境範例。

## 使用方式

1. 啟動後端：`pnpm dev:api`（wrangler，:8787）。
2. 選擇環境「local (wrangler)」。
3. 取得 token（授權碼需要前端以 PKCE 取得，無法在 Insomnia 單獨完成登入）：
   - `pnpm dev:web`，在 `http://localhost:5173` 以 Google 登入。
   - DevTools → Application → Local Storage，複製 `pikmin.refreshToken` 的值，貼到環境變數 `refresh_token`。
   - 送出 `auth` → 「換發 access token」，把回應的 `accessToken` 貼到環境變數 `access_token`（15 分鐘有效，過期後再換發一次）。
   - 每個需要登入的請求都會帶 `Authorization: Bearer {{ _.access_token }}`。
4. 依序送出 `pikmins` 資料夾中的請求（建立 → 更新 → 刪除）。

## 環境變數

| 變數 | 用途 |
|---|---|
| `base_url` | API 位址，預設 `http://localhost:8787` |
| `refresh_token` | 前端登入後 localStorage 的 `pikmin.refreshToken`（不要 commit 自己的值） |
| `access_token` | 「換發 access token」回應的 `accessToken`（不要 commit 自己的值） |
| `pikmin_id`、`pikmin_id_rainy`、`pikmin_id_walk` | 建立、更新、刪除共用的固定 id；同一個 id 第二次 `POST` 會回 409 `id_conflict`（含已刪除的），要重新建立請換一個 uuid |
| `etag` | 測試 304 用，貼上 `GET /api/categories` 回應的 `ETag` 標頭 |

錯誤情境的請求以 `{% uuid 'v4' %}` 每次產生新的 id。

## 注意

- 「登出」會撤銷 `refresh_token`，前端那台裝置也會一起登出。
- 請求會寫入你自己帳號的資料；測試完可用「刪除」請求移除，或留著當範例。刪除為軟刪除。
- 建立 rare pikmin 前，該 category 需已解鎖（所有非 rare variant 都有裝飾），否則回 409 `category_locked`。
- batch 新增送的是目標數量（「我現在有幾隻」），重送相同內容不會重複建立；要再新增請把數字調高。
