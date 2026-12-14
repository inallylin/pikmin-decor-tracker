import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  isCategoryComplete,
  isSubcategoryComplete,
  MAX_OPS_PER_BATCH,
  normalSubcategories,
  type CatalogCategory,
  type CatalogSubcategory,
  type ColorCode,
  type Counts,
  type Op,
  type ProgressRow,
  type UnlockRow,
  type UnlockSource,
  type WriteResponse
} from '@pikmin/shared'
import {
  ApiError,
  conflictingOpId,
  fetchProgress,
  NetworkError,
  postOps,
  setUnlock as apiSetUnlock
} from '@/api/client'
import {
  deleteQueued,
  enqueueOp,
  loadQueue,
  loadSnapshot,
  saveSnapshot,
  type QueuedOp
} from '@/lib/localdb'
import {
  countsOfRow,
  isUnlocked,
  keyOf,
  mergeRows,
  mergeUnlocks,
  overlay
} from '@/lib/progressState'
import { useCatalogStore } from '@/stores/catalog'

/** 不含 opId 的操作，由 store 補上 */
export type NewOp = Op extends infer T ? (T extends Op ? Omit<T, 'opId'> : never) : never

export type SyncState = 'idle' | 'syncing' | 'offline' | 'error' | 'unauthorized'

export interface Notice {
  id: number
  type: 'warning' | 'error'
  text: string
}

export interface CategoryState {
  complete: boolean
  completedNormals: number
  totalNormals: number
  unlocked: boolean
  unlockSource: UnlockSource | null
  /** 已解鎖的判斷來自尚未送出的操作（伺服器收到後才會真正解鎖） */
  unlockPending: boolean
}

const FLUSH_DELAY_MS = 400
const RETRY_MIN_MS = 2_000
const RETRY_MAX_MS = 30_000
const SNAPSHOT_DELAY_MS = 500

export const useProgressStore = defineStore('progress', () => {
  const catalogStore = useCatalogStore()

  const userId = ref<string | null>(null)
  /** 伺服器確認過的狀態 */
  const serverRows = ref<Record<string, ProgressRow>>({})
  const unlocks = ref<Record<number, UnlockRow>>({})
  /** 增量同步的游標，只由 GET /progress 推進（寫入回應的 rev 不能用：中間可能有其他裝置的變動） */
  const cursor = ref<number | null>(null)
  /** 尚未被伺服器確認的操作，IndexedDB 為準 */
  const queue = ref<QueuedOp[]>([])
  const syncState = ref<SyncState>('idle')
  const notices = ref<Notice[]>([])

  const pendingOps = computed(() => queue.value.map(q => q.op))
  const optimistic = computed(() => overlay(serverRows.value, pendingOps.value))

  function countsOf(subcategoryId: number, color: ColorCode): Counts {
    const key = keyOf(subcategoryId, color)
    return optimistic.value[key] ?? countsOfRow(serverRows.value[key])
  }

  const decorOf = (subId: number, color: ColorCode) => countsOf(subId, color).decor

  function isSubComplete(sub: CatalogSubcategory): boolean {
    return isSubcategoryComplete(sub, decorOf)
  }

  /** 有尚未送出操作的大類別 */
  const pendingCategories = computed(() => {
    const ids = new Set<number>()
    for (const op of pendingOps.value) {
      const cat = catalogStore.categoryBySub.get(op.subcategoryId)
      if (cat) ids.add(cat.id)
    }
    return ids
  })

  function categoryState(cat: CatalogCategory): CategoryState {
    const normals = normalSubcategories(cat)
    const complete = isCategoryComplete(cat, decorOf)
    const row = unlocks.value[cat.id]
    const serverUnlocked = isUnlocked(row)
    // 伺服器收到這些操作後會自動解鎖，先在畫面上反映
    const unlockPending = !serverUnlocked && complete && pendingCategories.value.has(cat.id)
    return {
      complete,
      completedNormals: normals.filter(isSubComplete).length,
      totalNormals: normals.length,
      unlocked: serverUnlocked || unlockPending,
      unlockSource: serverUnlocked ? row!.source : unlockPending ? 'auto' : null,
      unlockPending
    }
  }

  // ---------- 通知 ----------

  let noticeId = 0
  function notify(type: Notice['type'], text: string) {
    notices.value.push({ id: ++noticeId, type, text })
  }

  // ---------- 快照 ----------

  let snapshotTimer: ReturnType<typeof setTimeout> | undefined
  function scheduleSnapshot() {
    clearTimeout(snapshotTimer)
    const uid = userId.value
    if (!uid) return
    snapshotTimer = setTimeout(() => {
      void saveSnapshot({
        userId: uid,
        cursor: cursor.value,
        rows: Object.values(serverRows.value),
        unlocks: Object.values(unlocks.value)
      })
    }, SNAPSHOT_DELAY_MS)
  }

  function applyWrite(res: WriteResponse) {
    mergeRows(serverRows.value, res.progress)
    mergeUnlocks(unlocks.value, res.unlocks)
    scheduleSnapshot()
  }

  // ---------- 拉取 ----------

  let pulling: Promise<void> | null = null

  /** 取得伺服器的變動（有游標時只取增量） */
  function pull(): Promise<void> {
    pulling ??= (async () => {
      const uid = userId.value
      if (!uid) return
      try {
        const res = await fetchProgress(cursor.value ?? undefined)
        if (userId.value !== uid) return
        if (res.full) {
          serverRows.value = {}
          unlocks.value = {}
        }
        mergeRows(serverRows.value, res.progress)
        mergeUnlocks(unlocks.value, res.unlocks)
        cursor.value = res.rev
        scheduleSnapshot()
        if (syncState.value === 'offline' && queue.value.length === 0) syncState.value = 'idle'
      } catch (e) {
        handleSyncError(e)
      }
    })().finally(() => {
      pulling = null
    })
    return pulling
  }

  // ---------- 送出 ----------

  let flushTimer: ReturnType<typeof setTimeout> | undefined
  let retryDelay = RETRY_MIN_MS

  function scheduleFlush(delay = FLUSH_DELAY_MS) {
    clearTimeout(flushTimer)
    flushTimer = setTimeout(() => void flush(), delay)
  }

  /** 送出佇列。多個分頁同時開啟時以 Web Locks 確保同一時間只有一個分頁在送 */
  let flushing: Promise<void> | null = null

  /**
   * 送出佇列。同一分頁內不重複執行（執行中再呼叫會共用同一次，結束時會重新讀取佇列）；
   * 多個分頁之間以 Web Locks 確保同一時間只有一個分頁在送。
   */
  function flush(): Promise<void> {
    flushing ??= (async () => {
      const uid = userId.value
      if (!uid) return
      const sent = navigator.locks
        ? await navigator.locks.request(`pikmin-flush:${uid}`, () => flushLocked(uid))
        : await flushLocked(uid)
      if (sent) {
        broadcast('synced')
        await pull()
      }
    })().finally(() => {
      flushing = null
    })
    return flushing
  }

  /** 回傳是否有送出任何操作 */
  async function flushLocked(uid: string): Promise<boolean> {
    let sent = false
    for (;;) {
      if (userId.value !== uid) return sent
      // 以 IndexedDB 為準：其他分頁可能已送出部分操作
      const pending = await loadQueue(uid)
      queue.value = pending
      if (pending.length === 0) {
        if (syncState.value !== 'unauthorized') syncState.value = 'idle'
        return sent
      }

      syncState.value = 'syncing'
      const batch = pending.slice(0, MAX_OPS_PER_BATCH)
      const seqs = new Set(batch.map(q => q.seq))
      try {
        const res = await postOps(batch.map(q => q.op))
        // 同一個 tick 內更新伺服器狀態並移出佇列，畫面才不會重複計算
        applyWrite(res)
        queue.value = queue.value.filter(q => !seqs.has(q.seq))
        await deleteQueued([...seqs])
        retryDelay = RETRY_MIN_MS
        sent = true
      } catch (e) {
        const opId = conflictingOpId(e)
        if (opId) {
          // 數量不足：丟棄這一筆，其餘重送
          const bad = batch.find(q => q.op.opId === opId)
          if (bad) await deleteQueued([bad.seq])
          notify('warning', '有一筆操作因數量不足無法套用，已捨棄並重新同步')
          sent = true
          continue
        }
        if (e instanceof ApiError && (e.status === 400 || e.status === 422)) {
          // 主資料可能已變動（例如小類別或顏色不存在）：這批無法套用
          await deleteQueued([...seqs])
          notify('error', `有 ${batch.length} 筆操作無法套用，已捨棄並重新同步`)
          cursor.value = null
          sent = true
          continue
        }
        if (handleSyncError(e) !== 'unauthorized') {
          scheduleFlush(retryDelay)
          retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS)
        }
        return sent
      }
    }
  }

  /** 依錯誤種類更新同步狀態，並回傳新的狀態 */
  function handleSyncError(e: unknown): SyncState {
    if (e instanceof ApiError && e.status === 401) {
      syncState.value = 'unauthorized'
    } else if (e instanceof NetworkError || !navigator.onLine) {
      syncState.value = 'offline'
    } else {
      syncState.value = 'error'
      console.error(e)
    }
    return syncState.value
  }

  // ---------- 操作 ----------

  async function enqueue(op: NewOp) {
    const uid = userId.value
    if (!uid) return
    const queued = await enqueueOp(uid, { ...op, opId: crypto.randomUUID() } as Op)
    queue.value = [...queue.value, queued]
    broadcast('queued')
    scheduleFlush()
  }

  function adjust(subcategoryId: number, color: ColorCode, stage: keyof Counts, delta: number) {
    if (delta === 0) return
    return enqueue({ type: 'adjust', subcategoryId, color, stage, delta })
  }

  function advance(subcategoryId: number, color: ColorCode, from: 'pot' | 'sprout') {
    return enqueue({ type: 'advance', subcategoryId, color, from })
  }

  /** 手動解鎖 / 取消解鎖，需要連線 */
  async function setUnlock(categoryId: number, unlocked: boolean) {
    applyWrite(await apiSetUnlock(categoryId, unlocked))
  }

  // ---------- 生命週期與分頁協調 ----------

  let channel: BroadcastChannel | null = null

  function broadcast(type: 'queued' | 'synced') {
    channel?.postMessage(type)
  }

  async function reloadQueue() {
    if (userId.value) queue.value = await loadQueue(userId.value)
  }

  const onVisible = () => {
    if (document.visibilityState === 'visible') {
      void pull()
      void flush()
    }
  }
  const onOnline = () => {
    retryDelay = RETRY_MIN_MS
    void flush()
    void pull()
  }

  async function start(uid: string) {
    if (userId.value === uid) return
    stop()
    userId.value = uid

    const snapshot = await loadSnapshot(uid)
    if (snapshot) {
      cursor.value = snapshot.cursor
      mergeRows(serverRows.value, snapshot.rows)
      mergeUnlocks(unlocks.value, snapshot.unlocks)
    }
    queue.value = await loadQueue(uid)

    channel = new BroadcastChannel(`pikmin-sync:${uid}`)
    channel.onmessage = async (e: MessageEvent<'queued' | 'synced'>) => {
      await reloadQueue()
      if (e.data === 'synced') void pull()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)

    await pull()
    void flush()
  }

  function stop() {
    clearTimeout(flushTimer)
    clearTimeout(snapshotTimer)
    channel?.close()
    channel = null
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('online', onOnline)
    userId.value = null
    serverRows.value = {}
    unlocks.value = {}
    cursor.value = null
    queue.value = []
    syncState.value = 'idle'
  }

  return {
    userId,
    queue,
    syncState,
    notices,
    countsOf,
    isSubComplete,
    categoryState,
    adjust,
    advance,
    setUnlock,
    flush,
    pull,
    start,
    stop
  }
})
