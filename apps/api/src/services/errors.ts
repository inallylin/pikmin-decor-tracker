/** 服務層錯誤，由 app.onError 統一轉成 HTTP 回應，服務層本身不依賴 HTTP 框架 */

/** 400：Zod 無法檢查的輸入錯誤（例如 batch 的 key 以回寫後的值比較重複） */
export class InvalidRequestError extends Error {}

/** 404：pikmin 不存在、已刪除或屬於其他使用者 */
export class NotFoundError extends Error {}

/** 422：請求格式正確，但違反一致性規則或參照的主資料不存在 */
export class UnprocessableError extends Error {}

/** 409：POST 的 id 已被其他使用者使用 */
/** POST /api/pikmins 的 id 已存在（含已刪除、其他使用者的） */
export class IdConflictError extends Error {
  constructor() {
    super('id already exists')
  }
}

/** 409：寫入會造成鎖回，但該 category 還有 rare pikmin */
export class RarePikminsExistError extends Error {
  constructor(readonly categoryId: string, readonly pikminIds: string[]) {
    super(`Category ${categoryId} still has rare pikmins`)
  }
}

/** 409：category 未解鎖時寫入 rare pikmin */
export class CategoryLockedError extends Error {
  constructor(readonly categoryId: string) {
    super(`Category ${categoryId} is locked`)
  }
}
