import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { fetchCategories } from '@/api/client'
import { useAuthStore } from '@/stores/auth'
import type { Category } from '@pikmin/shared'

/** 主資料與解鎖狀態（GET /api/categories）；locked 因使用者而異 */
export const useCategoriesStore = defineStore('categories', () => {
  const auth = useAuthStore()

  const categories = ref<Category[]>([])

  const load = async () => {
    categories.value = await fetchCategories()
  }

  const reset = () => {
    categories.value = []
  }

  /** 以寫入回應的 locked 更新解鎖狀態 */
  const setLocked = (id: string, locked: boolean) => {
    const category = categories.value.find(c => c.id === id)
    if (category) category.locked = locked
  }

  // 換使用者（其他分頁登出或換帳號登入）時清除，避免顯示上一個使用者的解鎖狀態
  watch(() => auth.me?.id, reset)

  return { categories, load, reset, setLocked }
})
