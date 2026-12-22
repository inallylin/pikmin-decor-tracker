<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { isInInventory } from '@pikmin/shared'
import { getIcon } from '@/constants/statusIcons'
import { NButton } from 'naive-ui'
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
// computed
//

/** variant 未知時不可能是 decor，只顯示 pot、sprout */
const counts = computed((): {
  pot: number
  sprout: number
} => {
  const inventory = props.pikmins.filter(isInInventory)
  return {
    pot: inventory.filter(p => p.status === 'pot').length,
    sprout: inventory.filter(p => p.status === 'sprout').length
  }
})
</script>

<template>
  <n-button
    v-if="pikmins.length"
    :aria-label="t('summary.unknownList')"
    quaternary
    size="tiny"
    @click="emit('open')">
    <component
      :is="getIcon('ghost')"
      :size="18"
    ></component>
    <span style="margin-left: 4px; font-size: 12px">
      {{ counts.pot }} / {{ counts.sprout }}
    </span>
  </n-button>
</template>
