<script setup lang="ts">
import { NText } from 'naive-ui'
import type { CatalogDecorType } from '@pikmin/shared'
import VariantTile from '@/components/VariantTile.vue'
import { useProgressStore } from '@/stores/progress'

defineProps<{
  decorType: CatalogDecorType
  /** category 只有一個 normal decorType 時不顯示名稱 */
  showName: boolean
  editable: boolean
}>()
const emit = defineEmits<{ select: [variantId: string] }>()

const progress = useProgressStore()
</script>

<template>
  <div class="row">
    <NText v-if="showName" class="name" :depth="progress.isDecorTypeComplete(decorType) ? 1 : 2">
      {{ decorType.name }}<span v-if="progress.isDecorTypeComplete(decorType)" class="done">✓</span>
    </NText>
    <div class="tiles">
      <VariantTile
        v-for="v in decorType.variants"
        :key="v.id"
        :variant="v"
        :counts="progress.countsOf(v.id)"
        :disabled="!editable"
        @select="emit('select', v.id)"
      ></VariantTile>
    </div>
  </div>
</template>

<style scoped>
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  padding: 6px 0;
}
.name {
  min-width: 7em;
  font-weight: 600;
}
.done {
  margin-left: 4px;
  color: #18a058;
}
.tiles {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
</style>
