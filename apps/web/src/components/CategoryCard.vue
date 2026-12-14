<script setup lang="ts">
import { computed, ref } from 'vue'
import { NButton, NCard, NDivider, NSpace, NTag, useDialog, useMessage } from 'naive-ui'
import {
  hasSingleNormalSubcategory,
  normalSubcategories,
  specialSubcategories,
  type CatalogCategory,
  type CatalogSubcategory,
  type ColorCode
} from '@pikmin/shared'
import SubcategoryRow from '@/components/SubcategoryRow.vue'
import { useProgressStore } from '@/stores/progress'

const props = defineProps<{
  category: CatalogCategory
  editable: boolean
}>()
const emit = defineEmits<{ select: [sub: CatalogSubcategory, color: ColorCode] }>()

const progress = useProgressStore()
const dialog = useDialog()
const message = useMessage()

const single = computed(() => hasSingleNormalSubcategory(props.category))
const normals = computed(() => normalSubcategories(props.category))
const specials = computed(() => specialSubcategories(props.category))
const state = computed(() => progress.categoryState(props.category))
const busy = ref(false)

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

    <SubcategoryRow
      v-for="sub in normals"
      :key="sub.id"
      :subcategory="sub"
      :show-name="!single"
      :editable="editable"
      @select="c => emit('select', sub, c)"
    ></SubcategoryRow>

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
        <SubcategoryRow
          v-for="sub in specials"
          :key="sub.id"
          :subcategory="sub"
          show-name
          :editable="editable"
          @select="c => emit('select', sub, c)"
        ></SubcategoryRow>
      </div>
    </template>
  </NCard>
</template>

<style scoped>
.divider {
  margin: 8px 0 4px;
}
.locked {
  opacity: 0.55;
}
</style>
