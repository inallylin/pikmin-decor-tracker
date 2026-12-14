<script setup lang="ts">
import type { MeResponse } from '@pikmin/shared';
import { login, logout } from '../api/client';

defineProps<{ me: MeResponse | null }>();
const emit = defineEmits<{ loggedOut: [] }>();

async function onLogout() {
  await logout();
  emit('loggedOut');
}
</script>

<template>
  <div class="auth">
    <template v-if="me">
      <span>{{ me.displayName ?? me.email ?? '已登入' }}</span>
      <button type="button" @click="onLogout">登出</button>
    </template>
    <button v-else type="button" @click="login">使用 Google 登入</button>
  </div>
</template>

<style scoped>
.auth {
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>
