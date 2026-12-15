<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { NButton, NCard, NDivider, NSpace, NTag, useDialog, useMessage } from 'naive-ui'
import {
  hasSingleNormalDecorType,
  normalDecorTypes,
  specialDecorTypes,
  type CatalogCategory,
  type CatalogDecorType
} from '@pikmin/shared'
import DecorTypeRow from '@/components/DecorTypeRow.vue'
import { useProgressStore } from '@/stores/progress'

const props = defineProps<{
  category: CatalogCategory
  editable: boolean
}>()
const emit = defineEmits<{ select: [decorType: CatalogDecorType, variantId: string] }>()

const progress = useProgressStore()
const dialog = useDialog()
const message = useMessage()

const single = computed(() => hasSingleNormalDecorType(props.category))
const normals = computed(() => normalDecorTypes(props.category))
const specials = computed(() => specialDecorTypes(props.category))
const state = computed(() => progress.categoryState(props.category))
const busy = ref(false)

/** 圖片載入失敗時只顯示名稱；換圖（網址改變）時重試 */
const imageFailed = ref(false)
watch(() => props.category.imageUrl, () => {
  imageFailed.value = false
})

async function changeUnlock(unlocked: boolean) {
  busy.value = true
  try {
    await progress.setUnlock(props.category.id, unlocked)
    message.success(unlocked ? '已手動解鎖' : '已取消解鎖')
  } catch (_e) {
    message.error('操作失敗，請確認網路連線後再試一次')
  } finally {
    busy.value = false
  }
}

function confirmUnlock() {
  dialog.info({
    title: `手動解鎖「${props.category.name}」`,
    content: '適用於遊戲中已解鎖、但這裡的紀錄還沒達到完成條件的情況。',
    positiveText: '解鎖',
    negativeText: '取消',
    onPositiveClick: () => changeUnlock(true)
  })
}

function confirmRevoke() {
  dialog.warning({
    title: `取消「${props.category.name}」的解鎖`,
    content: '用來修正誤按。若之後紀錄再次達到完成條件，會自動重新解鎖。',
    positiveText: '取消解鎖',
    negativeText: '返回',
    onPositiveClick: () => changeUnlock(false)
  })
}
</script>

<template>
  <NCard size="small">
    <template #header>
      <NSpace align="center" :size="8">
        <img
          v-if="category.imageUrl && !imageFailed"
          :src="category.imageUrl"
          alt=""
          class="category-image"
          loading="lazy"
          @error="imageFailed = true"
        >
        <span>{{ category.name }}</span>
        <NTag
v-if="state.complete" type="success"
size="small"
round>
完成
</NTag>
        <NTag
v-else size="small"
round
:bordered="false">
          {{ state.completedNormals }} / {{ state.totalNormals }}
        </NTag>
      </NSpace>
    </template>

    <DecorTypeRow
      v-for="t in normals"
      :key="t.id"
      :decor-type="t"
      :show-name="!single"
      :editable="editable"
      @select="id => emit('select', t, id)"
    ></DecorTypeRow>

    <template v-if="specials.length">
      <NDivider title-placement="left" class="divider">
        <NSpace align="center" :size="8">
          <span>特殊</span>
          <NTag
v-if="state.unlocked" type="success"
size="small"
round>
            已解鎖{{ state.unlockSource === 'manual' ? '（手動）' : '' }}{{ state.unlockPending ? '（待同步）' : '' }}
          </NTag>
          <NTag v-else size="small" round>🔒 未解鎖</NTag>
          <template v-if="editable">
            <NButton
v-if="!state.unlocked" text
size="tiny"
:loading="busy" @click="confirmUnlock">
              手動解鎖
            </NButton>
            <NButton
              v-else-if="!state.unlockPending"
              text
              size="tiny"
              :loading="busy"
              @click="confirmRevoke"
            >
              取消解鎖
            </NButton>
          </template>
        </NSpace>
      </NDivider>
      <div :class="{ locked: !state.unlocked }">
        <DecorTypeRow
          v-for="t in specials"
          :key="t.id"
          :decor-type="t"
          show-name
          :editable="editable"
          @select="id => emit('select', t, id)"
        ></DecorTypeRow>
      </div>
    </template>
  </NCard>
</template>

<style scoped>
.category-image {
  width: 32px;
  height: 32px;
  object-fit: contain;
  vertical-align: middle;
}
.divider {
  margin: 8px 0 4px;
}
.locked {
  opacity: 0.55;
}
</style>
