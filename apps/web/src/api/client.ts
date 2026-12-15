import {
  CatalogSchema,
  MeResponseSchema,
  OpConflictResponseSchema,
  ProgressResponseSchema,
  WriteResponseSchema,
  type Catalog,
  type MeResponse,
  type Op,
  type ProgressResponse,
  type WriteResponse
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

/** 連不上伺服器（離線、DNS、CORS 等），應稍後重試 */
export class NetworkError extends Error {}

async function request(path: string, init?: RequestInit): Promise<Response> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, { credentials: 'include', ...init })
  } catch (e) {
    throw new NetworkError(e instanceof Error ? e.message : String(e))
  }
  if (!res.ok && res.status !== 304) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new ApiError(res.status, body?.error ?? res.statusText, body)
  }
  return res
}

function json(body: unknown): RequestInit {
  return { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
}

export async function fetchCatalog(): Promise<Catalog> {
  const res = await request('/api/catalog')
  return CatalogSchema.parse(await res.json())
}

/** 目前登入的使用者；未登入回傳 null */
export async function fetchMe(): Promise<MeResponse | null> {
  try {
    const res = await request('/api/me')
    return MeResponseSchema.parse(await res.json())
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null
    throw e
  }
}

/** 整頁導向後端開始 Google 登入，完成後回到目前頁面 */
export function login(): void {
  const returnTo = window.location.pathname + window.location.search
  window.location.href = `${BASE}/api/auth/google?returnTo=${encodeURIComponent(returnTo)}`
}

export async function logout(): Promise<void> {
  await request('/api/auth/logout', { method: 'POST' })
}

/** 我的進度；since 省略時取全部 */
export async function fetchProgress(since?: number): Promise<ProgressResponse> {
  const res = await request(since === undefined ? '/api/me/progress' : `/api/me/progress?since=${since}`)
  return ProgressResponseSchema.parse(await res.json())
}

export async function postOps(ops: Op[]): Promise<WriteResponse> {
  const res = await request('/api/me/ops', { method: 'POST', ...json({ ops }) })
  return WriteResponseSchema.parse(await res.json())
}

/** 若錯誤是「某個操作數量不足」的 409，回傳該 opId */
export function conflictingOpId(e: unknown): string | null {
  if (!(e instanceof ApiError) || e.status !== 409) return null
  const parsed = OpConflictResponseSchema.safeParse(e.body)
  return parsed.success ? parsed.data.opId : null
}

/** 手動解鎖（true）或取消解鎖（false） */
export async function setUnlock(categoryId: string, unlocked: boolean): Promise<WriteResponse> {
  const res = await request(`/api/me/unlocks/${encodeURIComponent(categoryId)}`, { method: unlocked ? 'PUT' : 'DELETE' })
  return WriteResponseSchema.parse(await res.json())
}
