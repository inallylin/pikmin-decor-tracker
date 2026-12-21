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
import { useI18n } from 'vue-i18n'
import { STATUS_ICONS } from '@/constants/statusIcons'
import { colorName, statusName, typeName } from '@/lib/catalogNames'
import { usePikminsStore } from '@/stores/pikmins'
import type { Category, Pikmin } from '@pikmin/shared'

const pikminsStore = usePikminsStore()
const { t, locale } = useI18n()

// =================
//
// define
//

const show = defineModel<boolean>('show', { required: true })

const props = defineProps<{
  category: Category
  /** 列表標題（翻譯後的 variant 名稱或 Unknown 的位置） */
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

const foundDate = (p: Pikmin) => new Date(p.foundAt).toLocaleDateString(locale.value)

/** variant 未知時，列出已知的 type / color */
const knownTraits = (p: Pikmin) => {
  if (p.variantId) return ''
  const traits = [p.type && typeName(props.category.id, p.type), p.color && colorName(p.color)]
  return traits.filter(Boolean).join(' · ')
}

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
          :aria-label="t('common.back')"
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
      <NEmpty v-if="!pikmins.length" size="small" :description="t('list.empty')"></NEmpty>
      <NList v-else hoverable clickable>
        <NListItem
          v-for="p in pikmins"
          :key="p.id"
          :class="{ released: p.releasedAt }"
          @click="editingId = p.id">
          <NTooltip :disabled="!p.remark" placement="top-start">
            <template #trigger>
              <div class="item">
                <component :is="statusIcon(p)" :size="18" :aria-label="statusName(p.status)"></component>
                <span class="name">{{ p.name || t('list.unnamed') }}</span>
                <NText depth="3" class="meta">{{ foundDate(p) }}</NText>
                <NText v-if="knownTraits(p)" depth="3" class="meta">{{ knownTraits(p) }}</NText>
                <NTag v-if="p.releasedAt" size="small">{{ t('list.released') }}</NTag>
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
