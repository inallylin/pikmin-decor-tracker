<script setup lang="ts">
import { onMounted } from 'vue'
import {
  NAlert,
  NButton,
  NLayout,
  NLayoutContent,
  NLayoutHeader,
  NSpace,
  NSpin,
  NText
} from 'naive-ui'
import AuthBar from '@/components/AuthBar.vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()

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
      <NAlert v-else-if="auth.loadError" type="error" title="載入失敗">
        <NSpace align="center" justify="space-between">
          <span>{{ auth.loadError }}</span>
          <NButton size="small" @click="auth.init()">重試</NButton>
        </NSpace>
      </NAlert>
      <NAlert v-else-if="!auth.me" type="info">
        請登入
        <!-- 登入後即可記錄每一隻皮克敏，並在多個裝置間同步。 -->
      </NAlert>
      <!-- TODO: 收藏介面待重新討論 -->
      <NText v-else depth="3">收藏介面重新設計中。</NText>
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
  max-width: 960px;
  margin: 0 auto;
  padding: 16px;
}
.loading {
  display: flex;
  justify-content: center;
  padding: 48px 0;
}
</style>
