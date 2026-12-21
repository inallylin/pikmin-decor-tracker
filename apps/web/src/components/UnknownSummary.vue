<script setup lang="ts">
import { computed } from 'vue'
import { isInInventory } from '@pikmin/shared'
import { STATUS_ICONS } from '@/constants/statusIcons'
import type { Pikmin } from '@pikmin/shared'

// =================
//
// define
//

const props = defineProps<{
  /** variant 未知的 pikmin（含已野放；數量只計庫存） */
  pikmins: Pikmin[]
}>()

const emit = defineEmits<{
  /** 點擊開啟這些 pikmin 的列表 */
  open: []
}>()

// =================
//
// state
//

/** variant 未知時不可能是 decor，只顯示 pot、sprout */
const STATUSES = STATUS_ICONS.filter(s => s.status !== 'decor')

// =================
//
// computed
//

const counts = computed(() => {
  const inventory = props.pikmins.filter(isInInventory)
  return Object.fromEntries(STATUSES.map(({ status }) => [status, inventory.filter(p => p.status === status).length]))
})
</script>

<template>
  <button
    v-if="pikmins.length"
    type="button"
    class="unknown"
    aria-label="variant 未知的 pikmin 列表"
    @click="emit('open')">
    Unknown:
    <span
      v-for="{ status, icon } in STATUSES"
      :key="status"
      class="count"
      :title="status">
      <component :is="icon" :size="14" :aria-label="status"></component>
      {{ counts[status] }}
    </span>
  </button>
</template>

<style scoped>
.unknown {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 4px;
  border: none;
  border-radius: 4px;
  background: none;
  color: inherit;
  font-size: 12px;
  font-weight: normal;
  opacity: 0.75;
  cursor: pointer;
}
.unknown:hover {
  opacity: 1;
  text-decoration: underline;
}
.count {
  display: inline-flex;
  align-items: center;
  gap: 1px;
}
</style>
