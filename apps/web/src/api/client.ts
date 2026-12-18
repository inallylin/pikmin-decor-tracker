import {
  AccessTokenResponseSchema,
  BatchCreateResponseSchema,
  CategoriesResponseSchema,
  LoginResponseSchema,
  MeResponseSchema,
  PikminsResponseSchema,
  type AccessTokenResponse,
  type BatchCreateBody,
  type BatchCreateResponse,
  type CategoriesResponse,
  type GoogleLoginBody,
  type LoginResponse,
  type MeResponse,
  type PikminsResponse
} from '@pikmin/shared'

const BASE = import.meta.env.VITE_API_BASE ?? ''

/** 伺服器有回應但狀態碼不是成功 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body: unknown
  ) {
    super(message)
  }
}

/** 連不上伺服器（斷線、DNS、CORS 等） */
export class NetworkError extends Error {}

/** 由 auth store 提供：取得 access token、在 401 時換發（失敗回傳 null） */
export interface AuthHooks {
  getAccessToken(): Promise<string | null>
  refreshAccessToken(): Promise<string | null>
}

let authHooks: AuthHooks | null = null

/** auth store 建立時呼叫；client 不直接依賴 store，避免循環 import */
export const configureAuth = (hooks: AuthHooks): void => {
  authHooks = hooks
}

const send = async (path: string, init: RequestInit, token: string | null): Promise<Response> => {
  const headers = new Headers(init.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  try {
    return await fetch(`${BASE}${path}`, { ...init, headers })
  } catch (e) {
    throw new NetworkError(e instanceof Error ? e.message : String(e))
  }
}

/**
 * 呼叫 API。auth 為 true 時帶 access token；收到 401 時換發一次並重送原請求
 * （POST /api/pikmins 沿用同一個 id，重送安全）。換發失敗時由 auth store 清除登入狀態。
 */
const request = async (path: string, init: RequestInit = {}, { auth = true } = {}): Promise<Response> => {
  let token = auth && authHooks ? await authHooks.getAccessToken() : null
  let res = await send(path, init, token)
  if (res.status === 401 && token && authHooks) {
    token = await authHooks.refreshAccessToken()
    if (token) res = await send(path, init, token)
  }
  if (!res.ok && res.status !== 304) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new ApiError(res.status, body?.error ?? res.statusText, body)
  }
  return res
}

const json = (body: unknown): RequestInit => {
  return { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
}

// ---------- 登入（不帶 access token） ----------

export const postGoogleLogin = async (body: GoogleLoginBody): Promise<LoginResponse> => {
  const res = await request('/api/auth/google', json(body), { auth: false })
  return LoginResponseSchema.parse(await res.json())
}

export const postRefresh = async (refreshToken: string): Promise<AccessTokenResponse> => {
  const res = await request('/api/auth/refresh', json({ refreshToken }), { auth: false })
  return AccessTokenResponseSchema.parse(await res.json())
}

export const postLogout = async (refreshToken: string): Promise<void> => {
  await request('/api/auth/logout', json({ refreshToken }), { auth: false })
}

// ---------- 帳號 ----------

export const fetchMe = async (): Promise<MeResponse> => {
  const res = await request('/api/me')
  return MeResponseSchema.parse(await res.json())
}

// ---------- 主資料與 pikmin ----------

/**
 * 主資料與解鎖狀態（未登入也可呼叫，此時全部 locked）。
 * 伺服器回 `Cache-Control: private, no-cache` 與 ETag，瀏覽器會自動帶 If-None-Match 重新驗證，
 * 304 時由 HTTP 快取轉成 200 交給 fetch，這裡不必自行處理。
 */
export const fetchCategories = async (): Promise<CategoriesResponse> => {
  const res = await request('/api/categories')
  return CategoriesResponseSchema.parse(await res.json())
}

/** 全部未刪除的 pikmin */
export const fetchPikmins = async (): Promise<PikminsResponse> => {
  const res = await request('/api/pikmins')
  return PikminsResponseSchema.parse(await res.json())
}

/** 以目標數量批次新增（重送相同 body 不會重複建立） */
export const postPikminsBatch = async (body: BatchCreateBody): Promise<BatchCreateResponse> => {
  const res = await request('/api/pikmins/batch', json(body))
  return BatchCreateResponseSchema.parse(await res.json())
}
