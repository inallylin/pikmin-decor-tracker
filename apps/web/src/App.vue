<script setup lang="ts">
import { onMounted, ref } from 'vue';
import type { Catalog, MeResponse } from '@pikmin/shared';
import { fetchCatalog, fetchMe } from './api/client';
import AuthBar from './components/AuthBar.vue';
import CategoryCard from './components/CategoryCard.vue';

const LOGIN_ERRORS: Record<string, string> = {
  access_denied: '已取消登入',
  expired: '登入逾時，請再試一次',
  verification_failed: '登入驗證失敗，請再試一次',
};

const catalog = ref<Catalog | null>(null);
const me = ref<MeResponse | null>(null);
const error = ref<string | null>(null);
const loginError = ref<string | null>(null);

function readLoginError() {
  const url = new URL(window.location.href);
  const code = url.searchParams.get('login_error');
  if (!code) return;
  loginError.value = LOGIN_ERRORS[code] ?? `登入失敗（${code}）`;
  url.searchParams.delete('login_error');
  history.replaceState(null, '', url);
}

onMounted(async () => {
  readLoginError();
  try {
    [catalog.value, me.value] = await Promise.all([fetchCatalog(), fetchMe()]);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
});
</script>

<template>
  <main>
    <header>
      <h1>皮克敏飾品收藏追蹤器</h1>
      <AuthBar :me="me" @logged-out="me = null" />
    </header>
    <p v-if="loginError" class="error">{{ loginError }}</p>
    <p v-if="error" class="error">{{ error }}</p>
    <p v-else-if="!catalog">載入中…</p>
    <div v-else class="grid">
      <CategoryCard v-for="cat in catalog.categories" :key="cat.id" :category="cat" />
    </div>
  </main>
</template>

<style scoped>
main {
  max-width: 960px;
  margin: 0 auto;
  padding: 16px;
  font-family: system-ui, sans-serif;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.grid {
  display: grid;
  gap: 12px;
}
.error {
  color: #c00;
}
</style>
