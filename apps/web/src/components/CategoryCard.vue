<script setup lang="ts">
import BatchCreateModal from '@/components/BatchCreateModal.vue'
import PikminVariants from '@/components/PikminVariants.vue'
import { computed, ref } from 'vue'
import { NButton, NCard, NTag, NText } from 'naive-ui'
import { IconPlus } from '@tabler/icons-vue'
import { groupByType } from '@/lib/variantGroups'
import type { Category, StatusCounts } from '@pikmin/shared'

// =================
//
// define
//

const props = defineProps<{
  category: Category
  countsByVariant: ReadonlyMap<string, StatusCounts>
}>()

// =================
//
// state
//

const showBatch = ref(false)

// =================
//
// computed
//

const groups = computed(() => groupByType(props.category.variants))

const normalGroups = computed(() => groups.value.filter(g => !g.rare))

const rareGroups = computed(() => groups.value.filter(g => g.rare))

// 只有一個非 rare 的 type 時直接展開，不顯示組名
const showNormalTitles = computed(() => normalGroups.value.length > 1)
</script>

<template>
  <NCard :title="category.id" size="small">
    <template #header-extra>
      <div class="header-extra">
        <img
          v-if="category.imageUrl"
          class="category-image"
          :src="category.imageUrl"
          :alt="category.id"
          loading="lazy">
        <NButton
          circle
          quaternary
          size="small"
          aria-label="新增"
          @click="showBatch = true">
          <template #icon>
            <IconPlus></IconPlus>
          </template>
        </NButton>
      </div>
    </template>

    <section v-for="group in normalGroups" :key="group.type" class="group">
      <NText v-if="showNormalTitles" strong class="group-title">
        {{ group.type }}
      </NText>
      <PikminVariants
        :variants="group.variants"
        :counts-by-variant="countsByVariant"
      ></PikminVariants>
    </section>

    <template v-if="rareGroups.length">
      <div class="rare-header">
        <NText strong>稀有</NText>
        <NTag v-if="category.locked" size="small">未解鎖</NTag>
      </div>
      <section v-for="group in rareGroups" :key="group.type" class="group">
        <NText strong class="group-title">{{ group.type }}</NText>
        <PikminVariants
          v-if="!category.locked"
          :variants="group.variants"
          :counts-by-variant="countsByVariant"
          :locked="category.locked">
        </PikminVariants>
      </section>
    </template>

    <BatchCreateModal v-model:show="showBatch" :category="category"></BatchCreateModal>
  </NCard>
</template>

<style scoped>
.header-extra {
  display: flex;
  align-items: center;
  gap: 8px;
}
.category-image {
  height: 32px;
}
.group + .group,
.rare-header {
  margin-top: 12px;
}
.group-title {
  display: block;
  margin-bottom: 6px;
}
.rare-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
</style>
