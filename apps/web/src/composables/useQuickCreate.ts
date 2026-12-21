import { h, reactive } from 'vue'
import { NButton, useMessage, useNotification } from 'naive-ui'
import { ApiError, deletePikmin, NetworkError, postPikmin } from '@/api/client'
import { i18n } from '@/i18n'
import { statusName, variantName } from '@/lib/catalogNames'
import { describeWriteError, rareErrorMessage, shouldReload } from '@/lib/describeError'
import { rareCheck } from '@/lib/rareCheck'
import { useCategoriesStore } from '@/stores/categories'
import { usePikminsStore } from '@/stores/pikmins'
import type { Category, CategoryVariant, CreatePikminBody, Pikmin, PikminStatus } from '@pikmin/shared'

/** 復原按鈕顯示的時間 */
const UNDO_DURATION = 5000

const { t } = i18n.global

const isRetryable = (e: unknown) => e instanceof NetworkError || (e instanceof ApiError && e.status >= 500)

const isIdConflict = (e: unknown) =>
  e instanceof ApiError && (e.body as { error?: string } | null)?.error === 'id_conflict'

/**
 * 單筆新增（見 CLAUDE.md「單筆新增」）：點格子的 status icon 新增一隻，成功後可復原。
 * 送出中的 variant 記在 pending，該格的 icon 停用。
 */
export const useQuickCreate = (getCategory: () => Category) => {
  const message = useMessage()
  const notification = useNotification()
  const pikminsStore = usePikminsStore()
  const categoriesStore = useCategoriesStore()

  /** 送出中的 variant id */
  const pending = reactive(new Set<string>())

  const reload = () => Promise.all([categoriesStore.load(), pikminsStore.load()]).catch(() => {})

  /** notification 的動作按鈕（固定元件，不含使用者輸入） */
  const actionButton = (label: string, onClick: () => void) => () =>
    h(NButton, { size: 'small', type: 'primary', text: true, onClick }, { default: () => label })

  const undo = async (pikmin: Pikmin) => {
    const local = rareCheck(getCategory(), pikminsStore.pikmins, pikmin.id, null)
    if (local) {
      message.error(rareErrorMessage(local))
      return
    }
    try {
      const res = await deletePikmin(pikmin.id)
      pikminsStore.replace(res.pikmin)
      categoriesStore.setLocked(res.category.id, res.category.locked)
      message.success(t('quick.undone'))
    } catch (e) {
      message.error(describeWriteError(e))
      if (shouldReload(e)) void reload()
    }
  }

  /** 「已新增 <variant> <status> ×1」 */
  const addedMessage = (variant: CategoryVariant, status: PikminStatus) => {
    const category = getCategory()
    return t('quick.added', { name: variantName(category.id, category.variants, variant), status: statusName(status) })
  }

  const send = async (variant: CategoryVariant, body: CreatePikminBody) => {
    pending.add(variant.id)
    try {
      const res = await postPikmin(body)
      pikminsStore.add([res.pikmin])
      categoriesStore.setLocked(res.category.id, res.category.locked)
      const n = notification.success({
        title: addedMessage(variant, body.status),
        duration: UNDO_DURATION,
        action: actionButton(t('quick.undo'), () => {
          n.destroy()
          void undo(res.pikmin)
        })
      })
    } catch (e) {
      if (isIdConflict(e)) {
        // 上次的請求其實已成功
        message.success(addedMessage(variant, body.status))
        void reload()
      } else if (isRetryable(e)) {
        const n = notification.error({
          title: t('quick.failed'),
          content: describeWriteError(e),
          action: actionButton(t('common.retry'), () => {
            n.destroy()
            void send(variant, body)
          })
        })
      } else {
        message.error(describeWriteError(e))
        if (shouldReload(e)) void reload()
      }
    } finally {
      pending.delete(variant.id)
    }
  }

  const create = (variant: CategoryVariant, status: PikminStatus) => {
    if (pending.has(variant.id)) return
    const category = getCategory()
    const body: CreatePikminBody = {
      id: crypto.randomUUID(),
      categoryId: category.id,
      type: variant.type,
      color: variant.color,
      variantId: variant.id,
      status,
      name: '',
      location: '',
      remark: '',
      foundAt: new Date().toISOString(),
      releasedAt: null
    }
    const local = rareCheck(category, pikminsStore.pikmins, body.id, body)
    if (local) {
      message.error(rareErrorMessage(local))
      return
    }
    void send(variant, body)
  }

  return { pending, create }
}
