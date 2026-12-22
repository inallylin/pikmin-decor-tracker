<script setup lang="ts">
import AuthBar from '@/components/AuthBar.vue'
import CollectionList from '@/components/CollectionList.vue'
import { onMounted } from 'vue'
import {
  NAlert,
  NButton,
  NLayout,
  NLayoutContent,
  NLayoutHeader,
  NSpace,
  NSpin
} from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const { t } = useI18n()

onMounted(() => {
  // 剛從 /auth/callback/google 登入完成時已是 ready，不必再換發
  if (!auth.ready) void auth.init()
})
</script>

<template>
  <NLayout>
    <NLayoutHeader bordered class="header">
      <AuthBar></AuthBar>
    </NLayoutHeader>

    <NLayoutContent class="content">
      <NSpin v-if="!auth.ready" class="loading"></NSpin>
      <NAlert v-else-if="auth.loadError" type="error" :title="t('common.loadFailed')">
        <NSpace align="center" justify="space-between">
          <span>{{ auth.loadError }}</span>
          <NButton size="small" @click="auth.init()">{{ t('common.retry') }}</NButton>
        </NSpace>
      </NAlert>
      <NAlert v-else-if="!auth.me" type="info">
        {{ t('auth.pleaseLogin') }}
      </NAlert>
      <CollectionList v-else></CollectionList>
    </NLayoutContent>
  </NLayout>
</template>

<style scoped>
.header {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  padding: 8px 16px;
}
.content {
  max-width: 1200px;
  margin: 0 auto;
  padding: 16px;
}
.loading {
  display: flex;
  justify-content: center;
  padding: 48px 0;
}
</style>
