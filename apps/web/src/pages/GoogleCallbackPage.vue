<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NButton, NResult, NSpin } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { LoginError, useAuthStore } from '@/stores/auth'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const { t } = useI18n()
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
    error.value = e instanceof LoginError ? t(`auth.errors.${e.code}`) : t('auth.loginFailedRetry')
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
      :title="t('auth.loginFailed')"
      :description="error"
    >
      <template #footer>
        <NButton type="primary" @click="router.replace('/')">{{ t('auth.backHome') }}</NButton>
      </template>
    </NResult>
    <NSpin v-else :description="t('auth.loggingIn')"></NSpin>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  justify-content: center;
  padding: 64px 16px;
}
</style>
