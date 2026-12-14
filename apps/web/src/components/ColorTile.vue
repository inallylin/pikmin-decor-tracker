<script setup lang="ts">
import { computed } from 'vue'
import { COLOR_NAMES, type ColorCode, type Counts } from '@pikmin/shared'
import { COLOR_SWATCHES } from '@/constants/colors'

const props = defineProps<{
  color: ColorCode
  counts: Counts
  disabled?: boolean
}>()
defineEmits<{ select: [] }>()

const swatch = computed(() => COLOR_SWATCHES[props.color])
const done = computed(() => props.counts.decor >= 1)
const style = computed(() => ({
  '--swatch': swatch.value.color,
  '--swatch-text': swatch.value.textColor
}))
</script>

<template>
  <button
    type="button"
    class="tile"
    :class="{ done }"
    :style="style"
    :disabled="disabled"
    :aria-label="`${COLOR_NAMES[color]}：盆 ${counts.pot}、苗 ${counts.sprout}、裝飾 ${counts.decor}`"
    @click="$emit('select')"
  >
    <span class="name">{{ COLOR_NAMES[color] }}<span v-if="done" class="check">✓</span></span>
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
.name {
  font-size: 12px;
  font-weight: 600;
}
.check {
  margin-left: 2px;
}
.counts {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
</style>
