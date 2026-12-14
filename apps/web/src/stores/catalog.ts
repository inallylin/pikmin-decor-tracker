import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { Catalog, CatalogCategory } from '@pikmin/shared'
import { fetchCatalog, NetworkError } from '@/api/client'
import { loadCatalog, saveCatalog } from '@/lib/localdb'

export const useCatalogStore = defineStore('catalog', () => {
  const catalog = ref<Catalog | null>(null)
  const error = ref<string | null>(null)

  /** 小類別 id → 所屬大類別 */
  const categoryBySub = computed(() => {
    const map = new Map<number, CatalogCategory>()
    for (const cat of catalog.value?.categories ?? []) {
      for (const sub of cat.subcategories) map.set(sub.id, cat)
    }
    return map
  })

  /** 先顯示本機快取，再向伺服器更新；離線時只用快取 */
  async function init() {
    catalog.value = (await loadCatalog()) ?? null
    try {
      const fresh = await fetchCatalog()
      catalog.value = fresh
      await saveCatalog(fresh)
    } catch (e) {
      if (!(e instanceof NetworkError) || !catalog.value) {
        error.value = e instanceof Error ? e.message : String(e)
      }
    }
  }

  return { catalog, error, categoryBySub, init }
})
