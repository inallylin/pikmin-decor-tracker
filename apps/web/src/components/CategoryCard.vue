<script setup lang="ts">
import { computed } from 'vue';
import {
  COLOR_NAMES,
  hasSingleNormalSubcategory,
  normalSubcategories,
  specialSubcategories,
  type CatalogCategory,
} from '@pikmin/shared';

const props = defineProps<{ category: CatalogCategory }>();

const single = computed(() => hasSingleNormalSubcategory(props.category));
const normals = computed(() => normalSubcategories(props.category));
const specials = computed(() => specialSubcategories(props.category));
</script>

<template>
  <section class="category">
    <h2>{{ category.name }}</h2>

    <ul>
      <li v-for="sub in normals" :key="sub.id">
        <!-- 只有一個 normal 小類別時直接展開，不顯示小類別名稱 -->
        <strong v-if="!single">{{ sub.name }}</strong>
        <span class="colors">{{ sub.colors.map((c) => COLOR_NAMES[c]).join(' ') }}</span>
      </li>
    </ul>

    <ul v-if="specials.length" class="specials">
      <li v-for="sub in specials" :key="sub.id">
        <strong>{{ sub.name }}</strong>
        <span class="colors">{{ sub.colors.map((c) => COLOR_NAMES[c]).join(' ') }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.category {
  border: 1px solid #ddd;
  border-radius: 8px;
  padding: 12px 16px;
}
.specials {
  opacity: 0.7;
}
.colors {
  margin-left: 8px;
  color: #666;
}
</style>
