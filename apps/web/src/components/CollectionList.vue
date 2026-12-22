<script setup lang="ts">
import CategoryCard from '@/components/CategoryCard.vue'
import { onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { NAlert, NButton, NSpace, NSpin } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { describeError } from '@/lib/describeError'
import { useCategoriesStore } from '@/stores/categories'
import { usePikminsStore } from '@/stores/pikmins'

const categoriesStore = useCategoriesStore()
const pikminsStore = usePikminsStore()
const { categories } = storeToRefs(categoriesStore)
const { countsByVariant } = storeToRefs(pikminsStore)
const { t } = useI18n()

// =================
//
// state
//

const loading = ref(false)

const error = ref<string | null>(null)

// =================
//
// methods
//

const load = async () => {
  loading.value = true
  error.value = null
  try {
    await Promise.all([categoriesStore.load(), pikminsStore.load()])
  } catch (e) {
    error.value = describeError(e)
  } finally {
    loading.value = false
  }
}

// =================
//
// mounted
//

onMounted(load)
</script>

<template>
  <NAlert v-if="error" type="error" :title="t('common.loadFailed')">
    <NSpace align="center" justify="space-between">
      <span>{{ error }}</span>
      <NButton size="small" :loading="loading" @click="load">{{ t('common.retry') }}</NButton>
    </NSpace>
  </NAlert>
  <NSpin v-else-if="loading && !categories.length" class="loading"></NSpin>
  <div v-else class="list">
    <CategoryCard
      v-for="category in categories"
      :key="category.id"
      :category="category"
      :counts-by-variant="countsByVariant">
    </CategoryCard>
  </div>
</template>

<style scoped>
.list {
  /* display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 24px; */
  columns: 1;
  column-gap: 24px;
}
@media screen and (min-width: 768px)  {
  .list {
    columns: 2;
  }
}
@media screen and (min-width: 1400px)  {
  .list {
    columns: 3;
  }
}
.list > * {
  width: 100%;
  display: inline-block;
  /* max-width: 400px; */
  margin-bottom: 24px;
}
.loading {
  display: flex;
  justify-content: center;
  padding: 48px 0;
}
</style>
