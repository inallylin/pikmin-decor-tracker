import { ApiError, NetworkError } from '@/api/client'
import { i18n } from '@/i18n'
import type { RareCheckError } from '@/lib/rareCheck'

const { t } = i18n.global

/** API 錯誤的簡短說明（顯示給使用者） */
export const describeError = (e: unknown): string => {
  if (e instanceof NetworkError) return t('errors.network')
  if (e instanceof ApiError) return t('errors.server', { status: e.status })
  return String(e)
}

/** rare 與解鎖的錯誤（本機檢查與伺服器 409 共用） */
export const rareErrorMessage = (code: RareCheckError): string =>
  t(code === 'rare_pikmins_exist' ? 'errors.rarePikminsExist' : 'errors.categoryLocked')

/** 寫入失敗的說明（見 CLAUDE.md「前端資料流」） */
export const describeWriteError = (e: unknown): string => {
  if (e instanceof ApiError) {
    const code = (e.body as { error?: string } | null)?.error
    if (code === 'rare_pikmins_exist' || code === 'category_locked') return rareErrorMessage(code)
    if (e.status === 404) return t('errors.notFound')
    if (e.status === 422) return t('errors.unprocessable')
  }
  if (e instanceof NetworkError || (e instanceof ApiError && e.status >= 500)) {
    return t('errors.retry', { message: describeError(e) })
  }
  return describeError(e)
}

/** 這些錯誤代表本機資料可能已過時，應重新載入 */
export const shouldReload = (e: unknown): boolean => e instanceof ApiError && [404, 409, 422].includes(e.status)
