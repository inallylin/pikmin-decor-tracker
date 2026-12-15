import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Catalog, MeResponse, Op, ProgressRow, UnlockRow } from '@pikmin/shared'

/** 佇列中的操作；seq 為自動遞增，決定送出順序 */
export interface QueuedOp {
  seq: number
  userId: string
  op: Op
}

/** 伺服器狀態的本機快照，離線開啟時使用 */
export interface ProgressSnapshot {
  userId: string
  /** 最後一次從 GET /api/me/progress 取得的 rev；null 表示還沒拉過 */
  cursor: number | null
  rows: ProgressRow[]
  unlocks: UnlockRow[]
}

interface TrackerDB extends DBSchema {
  kv: {
    key: 'catalog' | 'me'
    value: Catalog | MeResponse
  }
  queue: {
    key: number
    value: QueuedOp
    indexes: { byUser: string }
  }
  snapshots: {
    key: string
    value: ProgressSnapshot
  }
}

const DB_NAME = 'pikmin-tracker'
/**
 * 資料結構不相容時加一：升級時清除所有舊資料（佇列、快照、主資料快取），
 * 主資料與進度會重新向伺服器取得。
 * v2：進度改以 variantId 識別。
 */
const DB_VERSION = 2
const STORES = ['kv', 'queue', 'snapshots'] as const

/**
 * 寫入前轉成純資料：Pinia / Vue 的 reactive Proxy 無法被 IndexedDB 的 structured clone 複製
 * （會丟出 DataCloneError）。存入的都是 JSON 相容的資料，用 JSON 複製即可。
 */
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
let dbPromise: Promise<IDBPDatabase<TrackerDB>> | undefined

function db() {
  dbPromise ??= openDB<TrackerDB>(DB_NAME, DB_VERSION, {
    upgrade(d) {
      for (const name of STORES) {
        if (d.objectStoreNames.contains(name)) d.deleteObjectStore(name)
      }
      d.createObjectStore('kv')
      d.createObjectStore('queue', { keyPath: 'seq', autoIncrement: true })
        .createIndex('byUser', 'userId')
      d.createObjectStore('snapshots', { keyPath: 'userId' })
    },
    // 其他分頁載入了較新的版本：關閉連線讓它升級，並重新整理成新版程式
    blocking() {
      void dbPromise?.then(d => d.close())
      window.location.reload()
    },
    // 被其他分頁的舊版本擋住：提示關閉舊分頁（舊版程式不會自動讓出）
    blocked() {
      window.alert('偵測到其他分頁仍在使用舊版本，請關閉其他分頁後重新整理此頁。')
    }
  })
  return dbPromise
}

export async function loadCatalog(): Promise<Catalog | undefined> {
  return (await (await db()).get('kv', 'catalog')) as Catalog | undefined
}

export async function saveCatalog(catalog: Catalog): Promise<void> {
  await (await db()).put('kv', plain(catalog), 'catalog')
}

export async function loadMe(): Promise<MeResponse | undefined> {
  return (await (await db()).get('kv', 'me')) as MeResponse | undefined
}

export async function saveMe(me: MeResponse | null): Promise<void> {
  const d = await db()
  if (me) await d.put('kv', plain(me), 'me')
  else await d.delete('kv', 'me')
}

/** 依加入順序回傳該使用者的佇列 */
export async function loadQueue(userId: string): Promise<QueuedOp[]> {
  return (await db()).getAllFromIndex('queue', 'byUser', userId)
}

export async function enqueueOp(userId: string, op: Op): Promise<QueuedOp> {
  const seq = await (await db()).add('queue', plain({ userId, op }) as QueuedOp)
  return { seq, userId, op }
}

export async function deleteQueued(seqs: number[]): Promise<void> {
  const tx = (await db()).transaction('queue', 'readwrite')
  await Promise.all([...seqs.map(s => tx.store.delete(s)), tx.done])
}

export async function loadSnapshot(userId: string): Promise<ProgressSnapshot | undefined> {
  return (await db()).get('snapshots', userId)
}

export async function saveSnapshot(snapshot: ProgressSnapshot): Promise<void> {
  await (await db()).put('snapshots', plain(snapshot))
}
