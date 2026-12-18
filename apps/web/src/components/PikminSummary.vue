<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { COLOR_SWATCHES } from '@/constants/colors'
import { STATUS_ICONS } from '@/constants/statusIcons'
import type { CategoryVariant, StatusCounts } from '@pikmin/shared'

// =================
//
// define
//

const props = defineProps<{
  variant: CategoryVariant
  /** 沒有任何 pikmin 時為 undefined */
  counts: StatusCounts | undefined
  /** rare variant 且 category 未解鎖 */
  locked?: boolean
}>()

// =================
//
// state
//

const imageFailed = ref(false)

// =================
//
// computed
//

const swatch = computed(() => COLOR_SWATCHES[props.variant.color])

const showImage = computed(() => !!props.variant.imageUrl && !imageFailed.value)

// =================
//
// watch
//

// 沒有圖片或載入失敗時退回顯示顏色
watch(() => props.variant.imageUrl, () => {
  imageFailed.value = false
})
</script>

<template>
  <div
    class="summary"
    :class="{ locked }"
    :style="{ borderColor: swatch.color }"
    :title="variant.id">
    <img
      v-if="showImage"
      class="image"
      :src="variant.imageUrl ?? undefined"
      :alt="variant.id"
      loading="lazy"
      @error="imageFailed = true">
    <div
      v-else
      class="swatch"
      :style="{ backgroundColor: swatch.color, color: swatch.textColor }">
      {{ variant.color }}
    </div>
    <div class="counts">
      <span
        v-for="{ status, icon } in STATUS_ICONS"
        :key="status"
        class="count"
        :title="status">
        <component :is="icon" :size="14" :aria-label="status"></component>
        {{ counts?.[status] ?? 0 }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 6px;
  border: 2px solid;
  border-radius: 8px;
}
.summary.locked {
  opacity: 0.4;
}
.image,
.swatch {
  width: 64px;
  height: 64px;
  border-radius: 6px;
}
.image {
  object-fit: contain;
}
.swatch {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
}
.counts {
  display: flex;
  gap: 6px;
  font-size: 12px;
}
.count {
  display: inline-flex;
  align-items: center;
  gap: 1px;
}
</style>
