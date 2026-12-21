import { ApiError, NetworkError } from '@/api/client'
import type { RareCheckError } from '@/lib/rareCheck'

/** API 錯誤的簡短說明（顯示給使用者） */
export const describeError = (e: unknown): string => {
  if (e instanceof NetworkError) return '無法連線到伺服器'
  if (e instanceof ApiError) return `伺服器錯誤（${e.status}）`
  return String(e)
}

/** rare 與解鎖的錯誤（本機檢查與伺服器 409 共用） */
export const RARE_ERROR_MESSAGES: Record<RareCheckError, string> = {
  rare_pikmins_exist: '更新導致稀有解鎖被取消，請先移除所有稀有 pikmin 再進行操作',
  category_locked: '此 category 尚未解鎖，無法使用稀有款式'
}

/** 寫入失敗的說明（見 CLAUDE.md「前端資料流」） */
export const describeWriteError = (e: unknown): string => {
  if (e instanceof ApiError) {
    const code = (e.body as { error?: string } | null)?.error
    if (code === 'rare_pikmins_exist' || code === 'category_locked') return RARE_ERROR_MESSAGES[code]
    if (e.status === 404) return '這隻 pikmin 已不存在（可能已在其他裝置刪除），已重新載入資料'
    if (e.status === 422) return '資料與伺服器不一致（可能已在其他裝置修改），已重新載入資料'
  }
  if (e instanceof NetworkError || (e instanceof ApiError && e.status >= 500)) {
    return `${describeError(e)}，請再試一次`
  }
  return describeError(e)
}

/** 這些錯誤代表本機資料可能已過時，應重新載入 */
export const shouldReload = (e: unknown): boolean => e instanceof ApiError && [404, 409, 422].includes(e.status)
