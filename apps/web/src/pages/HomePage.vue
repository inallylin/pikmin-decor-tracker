<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  NAlert,
  NButton,
  NLayout,
  NLayoutContent,
  NLayoutHeader,
  NSpace,
  NSpin,
  NText,
  useMessage
} from 'naive-ui'
import type { CatalogCategory, CatalogDecorType } from '@pikmin/shared'
import { login } from '@/api/client'
import AuthBar from '@/components/AuthBar.vue'
import CategoryCard from '@/components/CategoryCard.vue'
import NoticeBridge from '@/components/NoticeBridge.vue'
import ProgressEditor from '@/components/ProgressEditor.vue'
import SyncStatus from '@/components/SyncStatus.vue'
import { useAuthStore } from '@/stores/auth'
import { useCatalogStore } from '@/stores/catalog'
import { useProgressStore } from '@/stores/progress'

const LOGIN_ERRORS: Record<string, string> = {
  access_denied: '已取消登入',
  expired: '登入逾時，請再試一次',
  verification_failed: '登入驗證失敗，請再試一次'
}

const message = useMessage()
const auth = useAuthStore()
const catalogStore = useCatalogStore()
const progress = useProgressStore()

const signedIn = computed(() => !!auth.me)

function showLoginError() {
  const url = new URL(window.location.href)
  const code = url.searchParams.get('login_error')
  if (!code) return
  message.error(LOGIN_ERRORS[code] ?? `登入失敗（${code}）`)
  url.searchParams.delete('login_error')
  history.replaceState(null, '', url)
}

// 登入的使用者改變時，切換本機資料與同步
watch(
  () => auth.me?.id,
  (id) => {
    if (id) void progress.start(id)
    else progress.stop()
  }
)

onMounted(async () => {
  showLoginError()
  await Promise.all([catalogStore.init(), auth.init()])
})

// ---------- 編輯視窗 ----------

const editing = ref<{ category: CatalogCategory, decorType: CatalogDecorType } | null>(null)
const editingVariantId = ref('')
const editorOpen = ref(false)

function openEditor(category: CatalogCategory, decorType: CatalogDecorType, variantId: string) {
  editing.value = { category, decorType }
  editingVariantId.value = variantId
  editorOpen.value = true
}
</script>

<template>
  <NLayout>
    <NoticeBridge></NoticeBridge>
    <NLayoutHeader bordered class="header">
      <h1>皮克敏飾品收藏追蹤器</h1>
      <NSpace align="center" :size="12">
        <SyncStatus v-if="signedIn"></SyncStatus>
        <AuthBar></AuthBar>
      </NSpace>
    </NLayoutHeader>

    <NLayoutContent class="content">
      <NAlert v-if="catalogStore.error" type="error" title="載入失敗">{{ catalogStore.error }}</NAlert>
      <NSpin v-else-if="!catalogStore.catalog || !auth.ready" class="loading"></NSpin>
      <template v-else>
        <NAlert v-if="!signedIn" type="info" class="intro">
          <NSpace align="center" justify="space-between">
            <span>登入後即可記錄每一款的盆、苗、裝飾數量，並在多個裝置間同步。</span>
            <NButton size="small" type="primary" @click="login">使用 Google 登入</NButton>
          </NSpace>
        </NAlert>
        <NText v-else depth="3" class="legend">每格數字依序為 盆 · 苗 · 裝飾；點選格子編輯</NText>

        <div class="grid">
          <CategoryCard
            v-for="cat in catalogStore.catalog.categories"
            :key="cat.id"
            :category="cat"
            :editable="signedIn"
            @select="(decorType, variantId) => openEditor(cat, decorType, variantId)"
          ></CategoryCard>
        </div>
      </template>
    </NLayoutContent>

    <ProgressEditor
      v-if="editing"
      v-model:show="editorOpen"
      v-model:variant-id="editingVariantId"
      :category="editing.category"
      :decor-type="editing.decorType"
    ></ProgressEditor>
  </NLayout>
</template>

<style scoped>
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 8px 16px;
}
.header h1 {
  margin: 0;
  font-size: 1.25rem;
}
.content {
  max-width: 960px;
  margin: 0 auto;
  padding: 16px;
}
.intro,
.legend {
  display: block;
  margin-bottom: 12px;
}
.grid {
  display: grid;
  gap: 12px;
}
.loading {
  display: flex;
  justify-content: center;
  padding: 48px 0;
}
</style>
