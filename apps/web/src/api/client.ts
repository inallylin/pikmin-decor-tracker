import { CatalogSchema, MeResponseSchema, type Catalog, type MeResponse } from '@pikmin/shared';

const BASE = import.meta.env.VITE_API_BASE ?? '';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(`${BASE}${path}`, { credentials: 'include', ...init });
  if (!res.ok && res.status !== 304) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(res.status, body?.error ?? res.statusText);
  }
  return res;
}

export async function fetchCatalog(): Promise<Catalog> {
  const res = await request('/api/catalog');
  return CatalogSchema.parse(await res.json());
}

/** 目前登入的使用者；未登入回傳 null */
export async function fetchMe(): Promise<MeResponse | null> {
  try {
    const res = await request('/api/me');
    return MeResponseSchema.parse(await res.json());
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  }
}

/** 整頁導向後端開始 Google 登入，完成後回到目前頁面 */
export function login(): void {
  const returnTo = window.location.pathname + window.location.search;
  window.location.href = `${BASE}/api/auth/google?returnTo=${encodeURIComponent(returnTo)}`;
}

export async function logout(): Promise<void> {
  await request('/api/auth/logout', { method: 'POST' });
}

// TODO: 進度、ops、解鎖等 API；離線操作佇列（IndexedDB）的實作方式待決定
