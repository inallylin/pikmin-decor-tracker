<script setup lang="ts">
import { ref } from 'vue'
import { NButton, NSpace, NText, useMessage } from 'naive-ui'
import { login } from '@/api/client'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const message = useMessage()
const loggingOut = ref(false)

async function onLogout() {
  loggingOut.value = true
  try {
    await auth.logout()
  } catch (_e) {
    message.error('登出失敗，請再試一次')
  } finally {
    loggingOut.value = false
  }
}
</script>

<template>
  <NSpace v-if="auth.me" align="center">
    <NText>{{ auth.me.displayName ?? auth.me.email ?? '已登入' }}</NText>
    <NButton size="small" :loading="loggingOut" @click="onLogout">登出</NButton>
  </NSpace>
  <NButton
v-else type="primary"
size="small"
@click="login">
使用 Google 登入
</NButton>
</template>
