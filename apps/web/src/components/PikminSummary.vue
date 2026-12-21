<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { COLOR_SWATCHES } from '@/constants/colors'
import { useI18n } from 'vue-i18n'
import { STATUS_ICONS } from '@/constants/statusIcons'
import { colorName, statusName } from '@/lib/catalogNames'
import type { CategoryVariant, PikminStatus, StatusCounts } from '@pikmin/shared'

const { t } = useI18n()

// =================
//
// define
//

const props = defineProps<{
  variant: CategoryVariant
  /** 翻譯後的 variant 名稱 */
  name: string
  /** 沒有任何 pikmin 時為 undefined */
  counts: StatusCounts | undefined
  /** rare variant 且 category 未解鎖 */
  locked?: boolean
  /** 可點 icon 新增的 status（見 CLAUDE.md「單筆新增」） */
  creatable?: readonly PikminStatus[]
  /** 送出中，icon 全部停用 */
  busy?: boolean
}>()

const emit = defineEmits<{
  /** 點圖片（或色塊）開啟 pikmin 列表 */
  open: []
  /** 點 status icon 新增一隻 */
  create: [status: PikminStatus]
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

const isCollected = computed(() => (props.counts?.decor ?? 0) > 0)

const canCreate = (status: PikminStatus) => !props.busy && !!props.creatable?.includes(status)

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
    :title="name">
    <button
      type="button"
      class="media"
      :aria-label="t('summary.openList', { name })"
      @click="emit('open')">
      <img
        v-if="showImage"
        :class="{
          image: true,
          unrevealed: !isCollected
        }"
        :src="variant.imageUrl ?? undefined"
        :alt="name"
        loading="lazy"
        @error="imageFailed = true">
      <div
        v-else
        :class="{
          swatch: true,
          unrevealed: !isCollected
        }"
        :style="{ backgroundColor: swatch.color, color: swatch.textColor }">
        {{ colorName(variant.color) }}
      </div>
    </button>
    <div class="counts">
      <button
        v-for="{ status, icon } in STATUS_ICONS"
        :key="status"
        type="button"
        class="count"
        :title="canCreate(status) ? t('summary.createOne', { status: statusName(status) }) : statusName(status)"
        :disabled="!canCreate(status)"
        @click="emit('create', status)">
        <component :is="icon" :size="14" :aria-label="statusName(status)"></component>
        {{ counts?.[status] ?? 0 }}
      </button>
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
  border-radius: 8px;
}
.summary.locked {
  opacity: 0.4;
}
.media {
  padding: 0;
  border: none;
  border-radius: 6px;
  background: none;
  cursor: pointer;
}
.media:hover {
  opacity: 0.8;
}
.image,
.swatch {
  width: 64px;
  height: 64px;
  border-radius: 6px;
}
.image.unrevealed,
.swatch.unrevealed {
  filter: grayscale(100%) contrast(0) brightness(180%);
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
.name {
  max-width: 76px;
  overflow: hidden;
  font-size: 11px;
  line-height: 1.3;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.counts {
  display: flex;
  font-size: 12px;
}
.count {
  display: inline-flex;
  align-items: center;
  gap: 1px;
  padding: 1px 3px;
  border: none;
  border-radius: 4px;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.count:hover:not(:disabled) {
  background-color: rgba(128, 128, 128, 0.2);
}
.count:disabled {
  cursor: default;
}
</style>
