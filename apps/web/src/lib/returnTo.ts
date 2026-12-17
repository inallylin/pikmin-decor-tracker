/**
 * 登入完成後導回的路徑：只接受站內相對路徑，避免 open redirect 與 javascript: URL。
 * - 必須以單一 `/` 開頭；第二個字元不可是 `/` 或 `\`（`//evil.com`、`/\evil.com` 會被當成其他網域）
 * - 不可含控制字元（瀏覽器會移除 tab、換行，`/\t/evil.com` 因此變成 `//evil.com`）
 * 不符合時回傳 `/`。導向一律用 router，不寫入 location.href。
 */
export const safeReturnTo = (value: unknown): string => {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/'
  if (value[1] === '/' || value[1] === '\\') return '/'
  if (/[\u0000-\u001f\u007f]/.test(value)) return '/'
  return value
}
