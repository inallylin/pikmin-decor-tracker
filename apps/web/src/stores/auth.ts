import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { MeResponse } from '@pikmin/shared'
import { fetchMe, logout as apiLogout, NetworkError } from '@/api/client'
import { loadMe, saveMe } from '@/lib/localdb'

export const useAuthStore = defineStore('auth', () => {
  const me = ref<MeResponse | null>(null)
  const ready = ref(false)

  /** 先向伺服器確認；離線時沿用上次登入的使用者，讓離線也能操作 */
  async function init() {
    try {
      me.value = await fetchMe()
      await saveMe(me.value)
    } catch (e) {
      if (!(e instanceof NetworkError)) throw e
      me.value = (await loadMe()) ?? null
    } finally {
      ready.value = true
    }
  }

  async function logout() {
    await apiLogout()
    me.value = null
    await saveMe(null)
  }

  return { me, ready, init, logout }
})
