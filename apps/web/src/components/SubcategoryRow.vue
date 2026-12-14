<script setup lang="ts">
import { NText } from 'naive-ui'
import type { CatalogSubcategory, ColorCode } from '@pikmin/shared'
import ColorTile from '@/components/ColorTile.vue'
import { useProgressStore } from '@/stores/progress'

defineProps<{
  subcategory: CatalogSubcategory
  /** 只有一個 normal 小類別時不顯示名稱 */
  showName: boolean
  editable: boolean
}>()
const emit = defineEmits<{ select: [color: ColorCode] }>()

const progress = useProgressStore()
</script>

<template>
  <div class="row">
    <NText v-if="showName" class="name" :depth="progress.isSubComplete(subcategory) ? 1 : 2">
      {{ subcategory.name }}<span v-if="progress.isSubComplete(subcategory)" class="done">✓</span>
    </NText>
    <div class="tiles">
      <ColorTile
        v-for="c in subcategory.colors"
        :key="c"
        :color="c"
        :counts="progress.countsOf(subcategory.id, c)"
        :disabled="!editable"
        @select="emit('select', c)"
      ></ColorTile>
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
