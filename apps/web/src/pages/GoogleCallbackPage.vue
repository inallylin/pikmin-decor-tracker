<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NButton, NResult, NSpin } from 'naive-ui'
import { LoginError, useAuthStore, type LoginErrorCode } from '@/stores/auth'

const LOGIN_ERRORS: Record<LoginErrorCode, string> = {
  cancelled: '已取消登入',
  expired: '登入逾時或已在其他分頁完成，請再試一次',
  invalid_state: '登入狀態不符，請再試一次',
  verification_failed: '登入驗證失敗，請再試一次',
  network: '無法連線到伺服器，請稍後再試'
}

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const error = ref<string | null>(null)

const param = (v: unknown) => (typeof v === 'string' ? v : undefined)

onMounted(async () => {
  try {
    const returnTo = await auth.completeLogin({
      code: param(route.query.code),
      state: param(route.query.state),
      error: param(route.query.error)
    })
    // replace：不把 callback（含一次性的 code）留在瀏覽紀錄
    await router.replace(returnTo)
  } catch (e) {
    error.value = e instanceof LoginError ? LOGIN_ERRORS[e.code] : '登入失敗，請再試一次'
    if (!(e instanceof LoginError)) console.error(e)
    // 移除網址上的 code、state
    await router.replace({ path: '/auth/callback/google' })
  }
})
</script>

<template>
  <div class="page">
    <NResult
      v-if="error"
      status="warning"
      title="登入失敗"
      :description="error"
    >
      <template #footer>
        <NButton type="primary" @click="router.replace('/')">回首頁</NButton>
      </template>
    </NResult>
    <NSpin v-else description="登入中…"></NSpin>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  justify-content: center;
  padding: 64px 16px;
}
</style>
