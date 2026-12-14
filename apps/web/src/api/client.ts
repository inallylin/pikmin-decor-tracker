import { CatalogSchema, type Catalog } from '@pikmin/shared';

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

// TODO: 進度、ops、解鎖等 API；離線操作佇列（IndexedDB）的實作方式待決定
