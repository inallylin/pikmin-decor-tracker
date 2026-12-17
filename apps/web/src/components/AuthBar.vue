<script setup lang="ts">
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import { NButton, NSpace, NText, useMessage } from 'naive-ui'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const route = useRoute()
const message = useMessage()
const busy = ref(false)

const onLogin = async () => {
  busy.value = true
  try {
    // 整頁導向 Google，成功時不會回到這裡
    await auth.login(route.fullPath)
  } catch (e) {
    message.error(e instanceof Error ? e.message : '無法開始登入')
    busy.value = false
  }
}

const onLogout = async () => {
  busy.value = true
  try {
    await auth.logout()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <NSpace v-if="auth.me" align="center">
    <NText>{{ auth.me.displayName ?? auth.me.email ?? '已登入' }}</NText>
    <NButton size="small" :loading="busy" @click="onLogout">登出</NButton>
  </NSpace>
  <NButton
    v-else-if="auth.ready && !auth.loadError"
    type="primary"
    size="small"
    :loading="busy"
    @click="onLogin">
    使用 Google 登入
  </NButton>
</template>
