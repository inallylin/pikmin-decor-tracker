<script setup lang="ts">
import { onMounted, ref } from 'vue';
import type { Catalog } from '@pikmin/shared';
import { fetchCatalog } from './api/client';
import CategoryCard from './components/CategoryCard.vue';

const catalog = ref<Catalog | null>(null);
const error = ref<string | null>(null);

onMounted(async () => {
  try {
    catalog.value = await fetchCatalog();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
});
</script>

<template>
  <main>
    <h1>皮克敏飾品收藏追蹤器</h1>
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
.grid {
  display: grid;
  gap: 12px;
}
.error {
  color: #c00;
}
</style>
