import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { countsByVariant as countPikmins } from '@pikmin/shared'
import { fetchPikmins } from '@/api/client'
import { useAuthStore } from '@/stores/auth'
import type { Pikmin } from '@pikmin/shared'

/** 使用者的 pikmin（GET /api/pikmins，全部未刪除） */
export const usePikminsStore = defineStore('pikmins', () => {
  const auth = useAuthStore()

  const pikmins = ref<Pikmin[]>([])

  /** 各 variant 的盆、苗、裝飾數量 */
  const countsByVariant = computed(() => countPikmins(pikmins.value))

  const load = async () => {
    pikmins.value = (await fetchPikmins()).pikmins
  }

  const reset = () => {
    pikmins.value = []
  }

  /** 加入寫入回應中新建的 pikmin */
  const add = (created: Pikmin[]) => {
    pikmins.value.push(...created)
  }

  /** 以寫入回應更新一隻（deletedAt 有值時移除） */
  const replace = (pikmin: Pikmin) => {
    const i = pikmins.value.findIndex(p => p.id === pikmin.id)
    if (pikmin.deletedAt) {
      if (i !== -1) pikmins.value.splice(i, 1)
    } else if (i === -1) {
      pikmins.value.push(pikmin)
    } else {
      pikmins.value[i] = pikmin
    }
  }

  // 換使用者（其他分頁登出或換帳號登入）時清除，避免顯示上一個使用者的資料
  watch(() => auth.me?.id, reset)

  return { pikmins, countsByVariant, load, reset, add, replace }
})
