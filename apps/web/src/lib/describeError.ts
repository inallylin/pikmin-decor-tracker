import { ApiError, NetworkError } from '@/api/client'

/** API 錯誤的簡短說明（顯示給使用者） */
export const describeError = (e: unknown): string => {
  if (e instanceof NetworkError) return '無法連線到伺服器'
  if (e instanceof ApiError) return `伺服器錯誤（${e.status}）`
  return String(e)
}
