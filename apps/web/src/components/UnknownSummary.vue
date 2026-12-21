<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { isInInventory } from '@pikmin/shared'
import { STATUS_ICONS } from '@/constants/statusIcons'
import { statusName } from '@/lib/catalogNames'
import type { Pikmin } from '@pikmin/shared'

const { t } = useI18n()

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
    :aria-label="t('summary.unknownList')"
    @click="emit('open')">
    {{ t('card.unknown') }}:
    <span
      v-for="{ status, icon } in STATUSES"
      :key="status"
      class="count"
      :title="statusName(status)">
      <component :is="icon" :size="14" :aria-label="statusName(status)"></component>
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
