// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Catalog, Op, ProgressResponse, WriteResponse } from '@pikmin/shared'
import * as api from '@/api/client'
import { loadQueue } from '@/lib/localdb'
import { useCatalogStore } from '@/stores/catalog'
import { useProgressStore } from '@/stores/progress'

vi.mock('@/api/client', async (importActual) => {
  const actual = await importActual<typeof api>()
  return { ...actual, fetchProgress: vi.fn(), postOps: vi.fn(), setUnlock: vi.fn() }
})

const fetchProgress = vi.mocked(api.fetchProgress)
const postOps = vi.mocked(api.postOps)

const CATALOG: Catalog = {
  version: 1,
  categories: [{
    id: 'academy',
    name: '學院',
    imageUrl: null,
    sortOrder: 1,
    decorTypes: [{
      id: 'academy-main',
      name: null,
      role: 'normal',
      baseDecorTypeId: null,
      sortOrder: 1,
      variants: [
        { id: 'academy-red', name: '紅', color: 'red', imageUrl: null, sortOrder: 1 },
        { id: 'academy-blue', name: null, color: 'blue', imageUrl: null, sortOrder: 2 }
      ]
    }]
  }]
}

const emptyPull = (rev = 0, full = true): ProgressResponse => ({ rev, full, progress: [], unlocks: [] })

/** 模擬伺服器：以 opId 去重、依序套用操作並回傳資料列 */
function fakeServer() {
  let rev = 0
  const rows = new Map<string, { pot: number, sprout: number, decor: number }>()
  const applied = new Set<string>()
  return (ops: Op[]): Promise<WriteResponse> => {
    rev++
    for (const op of ops) {
      if (applied.has(op.opId)) continue
      applied.add(op.opId)
      const k = op.variantId
      const c = rows.get(k) ?? { pot: 0, sprout: 0, decor: 0 }
      if (op.type === 'adjust') c[op.stage] += op.delta
      rows.set(k, c)
    }
    return Promise.resolve({
      rev,
      progress: [...rows].map(([variantId, c]) => ({ variantId, ...c, rev })),
      unlocks: [],
      categories: []
    })
  }
}

let userCounter = 0
let uid: string

beforeEach(() => {
  setActivePinia(createPinia())
  useCatalogStore().catalog = CATALOG
  // 與後端相同：省略 since 時回傳全量，否則回傳增量
  fetchProgress.mockReset().mockImplementation(since => Promise.resolve(emptyPull(since ?? 0, since === undefined)))
  postOps.mockReset()
  uid = `00000000-0000-4000-8000-${String(++userCounter).padStart(12, '0')}`
})

afterEach(() => {
  useProgressStore().stop()
})

describe('progress store', () => {
  it('操作立即反映在畫面上（樂觀更新），並寫入 IndexedDB 佇列', async () => {
    const store = useProgressStore()
    await store.start(uid)
    await store.adjust('academy-red', 'pot', 2)

    expect(store.countsOf('academy-red')).toEqual({ pot: 2, sprout: 0, decor: 0 })
    expect(await loadQueue(uid)).toHaveLength(1)
  })

  it('送出成功後清空佇列，數量不重複計算', async () => {
    postOps.mockImplementation(fakeServer())
    const store = useProgressStore()
    await store.start(uid)
    await store.adjust('academy-red', 'pot', 2)
    await store.adjust('academy-red', 'pot', 1)
    await store.flush()

    expect(postOps).toHaveBeenCalledWith([
      expect.objectContaining({ type: 'adjust', delta: 2 }),
      expect.objectContaining({ type: 'adjust', delta: 1 })
    ])
    expect(store.queue).toHaveLength(0)
    expect(await loadQueue(uid)).toHaveLength(0)
    expect(store.countsOf('academy-red').pot).toBe(3)
    expect(store.syncState).toBe('idle')
  })

  it('離線時保留佇列；重新開啟（例如重新整理）後仍在並可送出', async () => {
    postOps.mockRejectedValueOnce(new api.NetworkError('offline'))
    const store = useProgressStore()
    await store.start(uid)
    await store.adjust('academy-blue', 'decor', 1)
    await store.flush()

    expect(store.syncState).toBe('offline')
    expect(await loadQueue(uid)).toHaveLength(1)

    // 模擬重新整理：新的 pinia、同一個 IndexedDB
    store.stop()
    setActivePinia(createPinia())
    useCatalogStore().catalog = CATALOG
    const reopened = useProgressStore()
    postOps.mockImplementation(fakeServer())
    await reopened.start(uid)
    expect(reopened.countsOf('academy-blue').decor).toBe(1)
    await reopened.flush()
    // start() 已在背景送出；同一分頁內的 flush 不會重複送出同一筆
    expect(postOps.mock.calls.filter(([ops]) => ops.some(o => o.variantId === 'academy-blue'))).toHaveLength(2)
    expect(await loadQueue(uid)).toHaveLength(0)
    expect(reopened.countsOf('academy-blue').decor).toBe(1)
  })

  it('409 數量不足：只丟棄該筆、通知使用者，其餘重送', async () => {
    const server = fakeServer()
    postOps.mockImplementationOnce((ops) => {
      const bad = ops.find(o => o.type === 'advance')!
      return Promise.reject(new api.ApiError(409, 'conflict', { error: 'conflict', opId: bad.opId, reason: 'insufficient' }))
    }).mockImplementation(server)

    const store = useProgressStore()
    await store.start(uid)
    await store.adjust('academy-red', 'pot', 1)
    await store.advance('academy-red', 'pot')
    await store.adjust('academy-red', 'decor', 1)
    await store.flush()

    const retried = postOps.mock.calls.at(-1)![0]
    expect(retried.map(o => o.type)).toEqual(['adjust', 'adjust'])
    expect(await loadQueue(uid)).toHaveLength(0)
    expect(store.notices).toHaveLength(1)
  })

  it('401：標記為需要重新登入，佇列保留', async () => {
    postOps.mockRejectedValue(new api.ApiError(401, 'Not signed in', null))
    const store = useProgressStore()
    await store.start(uid)
    await store.adjust('academy-red', 'pot', 1)
    await store.flush()

    expect(store.syncState).toBe('unauthorized')
    expect(await loadQueue(uid)).toHaveLength(1)
  })

  it('達成完成條件時先在畫面上顯示解鎖（待同步）', async () => {
    const store = useProgressStore()
    await store.start(uid)
    await store.adjust('academy-red', 'decor', 1)
    expect(store.categoryState(CATALOG.categories[0]!).complete).toBe(false)
    await store.adjust('academy-blue', 'decor', 1)

    const state = store.categoryState(CATALOG.categories[0]!)
    expect(state).toMatchObject({ complete: true, unlocked: true, unlockPending: true, completedNormals: 1 })
  })

  it('增量拉取：帶上次的 rev 當游標，寫入回應不推進游標', async () => {
    postOps.mockImplementation(fakeServer())
    fetchProgress.mockResolvedValueOnce(emptyPull(5)).mockResolvedValue(emptyPull(7, false))
    const store = useProgressStore()
    await store.start(uid)
    expect(fetchProgress).toHaveBeenLastCalledWith(undefined)

    await store.adjust('academy-red', 'pot', 1)
    await store.flush()
    expect(fetchProgress).toHaveBeenLastCalledWith(5)
  })

  it('離線開啟：使用上次儲存的快照', async () => {
    postOps.mockImplementation(fakeServer())
    const store = useProgressStore()
    await store.start(uid)
    await store.adjust('academy-red', 'sprout', 4)
    await store.flush()
    await new Promise(r => setTimeout(r, 700)) // 等快照寫入

    store.stop()
    setActivePinia(createPinia())
    useCatalogStore().catalog = CATALOG
    fetchProgress.mockRejectedValue(new api.NetworkError('offline'))
    const reopened = useProgressStore()
    await reopened.start(uid)

    expect(reopened.syncState).toBe('offline')
    expect(reopened.countsOf('academy-red').sprout).toBe(4)
  })
})
