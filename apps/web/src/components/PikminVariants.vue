<script setup lang="ts">
import PikminSummary from '@/components/PikminSummary.vue'
import { computed } from 'vue'
import { variantName } from '@/lib/catalogNames'
import { colorRows } from '@/lib/variantGroups'
import type { CategoryVariant, PikminStatus, StatusCounts } from '@pikmin/shared'

// =================
//
// define
//

const props = defineProps<{
  categoryId: string
  /** 同一個 type 的 variant（用於組成名稱的序號） */
  variants: CategoryVariant[]
  countsByVariant: ReadonlyMap<string, StatusCounts>
  locked?: boolean
  /** 各 variant 可點 icon 新增的 status */
  creatableByVariant?: ReadonlyMap<string, readonly PikminStatus[]>
  /** 送出中的 variant id */
  pendingIds?: ReadonlySet<string>
}>()

const emit = defineEmits<{
  open: [variant: CategoryVariant]
  create: [variant: CategoryVariant, status: PikminStatus]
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
        :name="variantName(categoryId, variants, variant)"
        :counts="countsByVariant.get(variant.id)"
        :locked="locked"
        :creatable="creatableByVariant?.get(variant.id)"
        :busy="pendingIds?.has(variant.id)"
        @open="emit('open', variant)"
        @create="emit('create', variant, $event)">
      </PikminSummary>
    </div>
  </div>
</template>

<style scoped>
.rows {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}
</style>
