<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CatalogVariant, Counts } from '@pikmin/shared'
import { COLOR_SWATCHES } from '@/constants/colors'
import { variantLabel } from '@/lib/labels'

const props = defineProps<{
  variant: CatalogVariant
  counts: Counts
  disabled?: boolean
}>()
defineEmits<{ select: [] }>()

const swatch = computed(() => COLOR_SWATCHES[props.variant.color])
const label = computed(() => variantLabel(props.variant))
const done = computed(() => props.counts.decor >= 1)
const style = computed(() => ({
  '--swatch': swatch.value.color,
  '--swatch-text': swatch.value.textColor
}))

/** 圖片載入失敗時退回顯示顏色與名稱；換圖（網址改變）時重試 */
const imageFailed = ref(false)
watch(() => props.variant.imageUrl, () => {
  imageFailed.value = false
})
const showImage = computed(() => !!props.variant.imageUrl && !imageFailed.value)
</script>

<template>
  <button
    type="button"
    class="tile"
    :class="{ done, 'has-image': showImage }"
    :style="style"
    :disabled="disabled"
    :aria-label="`${label}：盆 ${counts.pot}、苗 ${counts.sprout}、裝飾 ${counts.decor}`"
    @click="$emit('select')"
  >
    <img
      v-if="showImage"
      :src="variant.imageUrl!"
      :alt="label"
      class="image"
      loading="lazy"
      @error="imageFailed = true"
    >
    <span class="name">{{ label }}<span v-if="done" class="check">✓</span></span>
    <span class="counts">{{ counts.pot }}·{{ counts.sprout }}·{{ counts.decor }}</span>
  </button>
</template>

<style scoped>
.tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-width: 56px;
  max-width: 96px;
  padding: 4px 6px;
  border: 2px solid var(--swatch);
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  transition: transform 0.1s;
}
.tile:hover:not(:disabled) {
  transform: translateY(-1px);
}
.tile:disabled {
  cursor: default;
}
.tile.done {
  background: var(--swatch);
  color: var(--swatch-text);
}
.image {
  width: 64px;
  height: 64px;
  object-fit: contain;
}
.name {
  font-size: 12px;
  font-weight: 600;
  overflow-wrap: anywhere;
  text-align: center;
}
.check {
  margin-left: 2px;
}
.counts {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
</style>
