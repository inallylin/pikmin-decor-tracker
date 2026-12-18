<script setup lang="ts">
import PikminSummary from '@/components/PikminSummary.vue'
import { computed } from 'vue'
import { colorRows } from '@/lib/variantGroups'
import type { CategoryVariant, StatusCounts } from '@pikmin/shared'

// =================
//
// define
//

const props = defineProps<{
  variants: CategoryVariant[]
  countsByVariant: ReadonlyMap<string, StatusCounts>
  locked?: boolean
}>()

// =================
//
// computed
//

// 固定兩行：red ~ purple、white ~ ice；沒有的顏色不顯示
const rows = computed(() => colorRows(props.variants))
</script>

<template>
  <div class="rows">
    <div v-for="(row, i) in rows" :key="i" class="row">
      <PikminSummary
        v-for="variant in row"
        :key="variant.id"
        :variant="variant"
        :counts="countsByVariant.get(variant.id)"
        :locked="locked">
      </PikminSummary>
    </div>
  </div>
</template>

<style scoped>
.rows {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
