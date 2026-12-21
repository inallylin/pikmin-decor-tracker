<script setup lang="ts">
import PikminDetailForm from '@/components/PikminDetailForm.vue'
import { computed, ref, watch } from 'vue'
import {
  NButton,
  NEmpty,
  NList,
  NListItem,
  NModal,
  NTag,
  NText,
  NTooltip
} from 'naive-ui'
import { IconArrowLeft } from '@tabler/icons-vue'
import { STATUS_ICONS } from '@/constants/statusIcons'
import { usePikminsStore } from '@/stores/pikmins'
import type { Category, Pikmin } from '@pikmin/shared'

const pikminsStore = usePikminsStore()

// =================
//
// define
//

const show = defineModel<boolean>('show', { required: true })

defineProps<{
  category: Category
  /** 列表標題（variant id 或 Unknown 的位置） */
  title: string
  /** 要列出的 pikmin（由父元件從 store 篩選，隨 store 更新） */
  pikmins: Pikmin[]
}>()

// =================
//
// state
//

/** Detail 畫面的 pikmin；null 時顯示列表 */
const editingId = ref<string | null>(null)

// =================
//
// computed
//

/** 以 id 從 store 取最新資料；已被刪除（例如其他裝置）時為 undefined */
const editing = computed(() => pikminsStore.pikmins.find(p => p.id === editingId.value))

// =================
//
// methods
//

const statusIcon = (p: Pikmin) => STATUS_ICONS.find(s => s.status === p.status)!.icon

const foundDate = (p: Pikmin) => new Date(p.foundAt).toLocaleDateString()

/** variant 未知時，列出已知的 type / color */
const knownTraits = (p: Pikmin) => (p.variantId ? '' : [p.type, p.color].filter(Boolean).join(' · '))

// =================
//
// watch
//

// 開啟時一律從列表開始
watch(show, (open) => {
  if (open) editingId.value = null
})

// 正在編輯的 pikmin 不見了（刪除、重新載入）時回到列表
watch(editing, (p) => {
  if (editingId.value && !p) editingId.value = null
})
</script>

<template>
  <NModal
    v-model:show="show"
    preset="card"
    class="pikmin-modal">
    <template #header>
      <div class="header">
        <NButton
          v-if="editing"
          quaternary
          circle
          size="small"
          aria-label="返回列表"
          @click="editingId = null">
          <template #icon>
            <IconArrowLeft></IconArrowLeft>
          </template>
        </NButton>
        <span>{{ title }}</span>
      </div>
    </template>

    <PikminDetailForm
      v-if="editing"
      :key="editing.id"
      :category="category"
      :pikmin="editing"
      @done="editingId = null">
    </PikminDetailForm>

    <template v-else>
      <NEmpty v-if="!pikmins.length" size="small" description="沒有 pikmin"></NEmpty>
      <NList v-else hoverable clickable>
        <NListItem
          v-for="p in pikmins"
          :key="p.id"
          :class="{ released: p.releasedAt }"
          @click="editingId = p.id">
          <NTooltip :disabled="!p.remark" placement="top-start">
            <template #trigger>
              <div class="item">
                <component :is="statusIcon(p)" :size="18" :aria-label="p.status"></component>
                <span class="name">{{ p.name || '未命名' }}</span>
                <NText depth="3" class="meta">{{ foundDate(p) }}</NText>
                <NText v-if="knownTraits(p)" depth="3" class="meta">{{ knownTraits(p) }}</NText>
                <NTag v-if="p.releasedAt" size="small">已野放</NTag>
              </div>
            </template>
            <span class="remark">{{ p.remark }}</span>
          </NTooltip>
        </NListItem>
      </NList>
    </template>
  </NModal>
</template>

<style scoped>
.header {
  display: flex;
  align-items: center;
  gap: 8px;
}
.item {
  display: flex;
  align-items: center;
  gap: 8px;
}
.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.meta {
  font-size: 12px;
  white-space: nowrap;
}
.released {
  opacity: 0.5;
}
.remark {
  white-space: pre-wrap;
}
</style>

<style>
/* NModal 掛在 body 下，scoped 樣式套不到 */
.pikmin-modal {
  width: 560px;
  max-width: 95vw;
}
</style>
