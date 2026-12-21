<script setup lang="ts">
import BatchCreateModal from '@/components/BatchCreateModal.vue'
import PikminModal from '@/components/PikminModal.vue'
import PikminVariants from '@/components/PikminVariants.vue'
import UnknownSummary from '@/components/UnknownSummary.vue'
import { computed, ref } from 'vue'
import { NButton, NCard, NTag, NText } from 'naive-ui'
import { IconLock, IconStackPlus } from '@tabler/icons-vue'
import { useI18n } from 'vue-i18n'
import { useQuickCreate } from '@/composables/useQuickCreate'
import { variantStatuses } from '@/lib/batchRows'
import { categoryName, typeName, variantName } from '@/lib/catalogNames'
import { ownsType, pikminsOfVariant, unknownPikmins, type UnknownSlot } from '@/lib/pikminList'
import { groupByType } from '@/lib/variantGroups'
import { usePikminsStore } from '@/stores/pikmins'
import type { Category, CategoryVariant, StatusCounts } from '@pikmin/shared'

/** pikmin 列表要列出的對象：某個 variant，或某個位置的 Unknown */
type ListTarget = { kind: 'variant', variant: CategoryVariant } | UnknownSlot

const pikminsStore = usePikminsStore()
const { t } = useI18n()

// =================
//
// define
//

const props = defineProps<{
  category: Category
  countsByVariant: ReadonlyMap<string, StatusCounts>
}>()

const { pending, create } = useQuickCreate(() => props.category)

// =================
//
// state
//

const showBatch = ref(false)

/** 點格子或 Unknown 開啟的 pikmin 列表 */
const listTarget = ref<ListTarget | null>(null)

const showPikmins = ref(false)

// =================
//
// computed
//

/**
 * 依 kind 排列的 type 分組（見 CLAUDE.md「分組顯示」）：
 * event type 只在使用者擁有該 type 的 pikmin（任何階段、含已野放）時顯示
 */
const groups = computed(() => groupByType(props.category.variants)
  .filter(g => g.kind !== 'event' || ownsType(pikminsStore.pikmins, props.category.id, g.type)))

/** 各 variant 可點 icon 新增的 status（見 CLAUDE.md「單筆新增」） */
const creatableByVariant = computed(() =>
  new Map(props.category.variants.map(v => [v.id, variantStatuses(props.category, v)])))

const listTitle = computed(() => {
  const target = listTarget.value
  if (!target) return ''
  if (target.kind === 'variant') return variantName(props.category.id, props.category.variants, target.variant)
  const place = target.kind === 'type' ? typeName(props.category.id, target.type) : categoryName(props.category.id)
  return t('card.unknownTitle', { place })
})

/** 由 store 篩選，寫入後列表即時更新 */
const listPikmins = computed(() => {
  const target = listTarget.value
  if (!target) return []
  if (target.kind === 'variant') return pikminsOfVariant(pikminsStore.pikmins, target.variant.id)
  return unknownSlotPikmins(target)
})

// =================
//
// methods
//

const unknownSlotPikmins = (slot: UnknownSlot) =>
  unknownPikmins(pikminsStore.pikmins, props.category.id, slot)

const openList = (target: ListTarget) => {
  listTarget.value = target
  showPikmins.value = true
}
</script>

<template>
  <NCard size="small" style="border-radius: 16px;">
    <template #header>
      <div class="title">
        <span>{{ categoryName(category.id) }}</span>
        <UnknownSummary
          :pikmins="unknownSlotPikmins({ kind: 'category' })"
          @open="openList({ kind: 'category' })">
        </UnknownSummary>
      </div>
    </template>
    <template #header-extra>
      <div class="header-extra">
        <img
          v-if="category.imageUrl"
          class="category-image"
          :src="category.imageUrl"
          :alt="categoryName(category.id)"
          loading="lazy">
        <NButton
          circle
          quaternary
          size="small"
          :aria-label="t('common.add')"
          @click="showBatch = true">
          <template #icon>
            <IconStackPlus></IconStackPlus>
          </template>
        </NButton>
      </div>
    </template>

    <section v-for="group in groups" :key="group.type" class="group">
      <div class="group-title">
        <NText strong>{{ typeName(category.id, group.type) }}</NText>
        <template v-if="group.kind === 'rare'">
          <NTag size="small" type="warning">
            {{ t('card.rare') }}
            <IconLock
              v-if="category.locked"
              :aria-label="t('card.locked')"
              :size="14"
              style="vertical-align: text-bottom;"
            ></IconLock>
          </NTag>
        </template>
        <template v-else>
          <NTag v-if="group.kind === 'event'" size="small" type="info">{{ t('card.event') }}</NTag>
          <UnknownSummary
            :pikmins="unknownSlotPikmins({ kind: 'type', type: group.type })"
            @open="openList({ kind: 'type', type: group.type })">
          </UnknownSummary>
        </template>
      </div>
      <!-- 未解鎖的 rare 只顯示 type 名稱與鎖定標示 -->
      <PikminVariants
        v-if="group.kind !== 'rare' || !category.locked"
        :category-id="category.id"
        :variants="group.variants"
        :counts-by-variant="countsByVariant"
        :creatable-by-variant="creatableByVariant"
        :pending-ids="pending"
        @open="openList({ kind: 'variant', variant: $event })"
        @create="create">
      </PikminVariants>
    </section>

    <BatchCreateModal v-model:show="showBatch" :category="category"></BatchCreateModal>
    <PikminModal
      v-model:show="showPikmins"
      :category="category"
      :title="listTitle"
      :pikmins="listPikmins">
    </PikminModal>
  </NCard>
</template>

<style scoped>
.header-extra {
  display: flex;
  align-items: center;
  gap: 8px;
}
.category-image {
  height: 32px;
}
.group + .group {
  margin-top: 12px;
}
.title,
.group-title {
  display: flex;
  align-items: center;
  gap: 8px;
}
.group-title {
  margin-bottom: 6px;
}
</style>
