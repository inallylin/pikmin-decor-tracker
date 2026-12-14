import type { Counts } from '@pikmin/shared'

/** 服務層錯誤，由 app.onError 統一轉成 HTTP 回應，服務層本身不依賴 HTTP 框架 */
export class NotFoundError extends Error {}

/** 請求內容合法，但對應的主資料不存在（例如小類別沒有該顏色） */
export class UnprocessableError extends Error {}

/** ops 中某個操作無法套用（數量不足），整批回滾 */
export class OpConflictError extends Error {
  constructor(readonly opId: string) {
    super(`Op ${opId} cannot be applied`)
  }
}

/** 直接設定數值時 expected 與目前值不一致 */
export class ProgressConflictError extends Error {
  constructor(readonly current: Counts) {
    super('Progress has changed')
  }
}
