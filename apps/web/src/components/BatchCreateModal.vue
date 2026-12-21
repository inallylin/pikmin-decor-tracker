<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  NAlert,
  NButton,
  NInputNumber,
  NModal,
  NRadioButton,
  NRadioGroup,
  NSpace,
  NTable
} from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { BATCH_COUNT_MAX, PIKMIN_STATUSES } from '@pikmin/shared'
import { postPikminsBatch } from '@/api/client'
import { COLOR_SWATCHES } from '@/constants/colors'
import { STATUS_ICONS } from '@/constants/statusIcons'
import { batchLayout, inventoryByKey, type BatchRow, type BatchRowKind } from '@/lib/batchRows'
import { categoryName, colorName, statusName, typeName, variantName } from '@/lib/catalogNames'
import { describeWriteError, shouldReload } from '@/lib/describeError'
import { useCategoriesStore } from '@/stores/categories'
import { usePikminsStore } from '@/stores/pikmins'
import type { BatchCreateItem, Category, PikminStatus, StatusCounts } from '@pikmin/shared'

const categoriesStore = useCategoriesStore()
const pikminsStore = usePikminsStore()
const { t } = useI18n()

// =================
//
// define
//

const show = defineModel<boolean>('show', { required: true })

const props = defineProps<{
  category: Category
}>()

// =================
//
// state
//

/** variant 以外的列名的翻譯 key */
const ROW_LABEL_KEYS: Record<Exclude<BatchRowKind, 'variant'>, string> = {
  walk: 'batch.rowWalk',
  pot: 'batch.rowPot',
  unknown: 'batch.rowUnknown',
  eventPot: 'batch.rowEventPot'
}

const selectedType = ref<string | null>(null)

/** 開啟表單時的庫存：輸入的初始值，也是下限 */
const initial = ref(new Map<string, StatusCounts>())

/** 使用者改過的目標數量（以 row.id 為索引；沒改過的用初始值） */
const values = ref<Record<string, Partial<StatusCounts>>>({})

const saving = ref(false)

const error = ref<string | null>(null)

// =================
//
// computed
//

const layout = computed(() => batchLayout(props.category))

const allRows = computed(() => [...layout.value.topRows, ...[...layout.value.rowsByType.values()].flat()])

const typeRows = computed(() => layout.value.rowsByType.get(selectedType.value ?? '') ?? [])

const changedRows = computed(() =>
  allRows.value.filter(row => PIKMIN_STATUSES.some(status => valueOf(row, status) !== initialOf(row, status))))

// =================
//
// methods
//

const initialOf = (row: BatchRow, status: PikminStatus): number => initial.value.get(row.id)?.[status] ?? 0

const valueOf = (row: BatchRow, status: PikminStatus): number => values.value[row.id]?.[status] ?? initialOf(row, status)

const setValue = (row: BatchRow, status: PikminStatus, value: number | null) => {
  // 清空輸入時回到初始值；不可低於目前庫存
  const n = Math.max(initialOf(row, status), value ?? 0)
  values.value[row.id] = { ...values.value[row.id], [status]: n }
}

/** 列名：variant 列為 variant 名稱；萬步盆、一般盆等附上已知的顏色 */
const rowLabel = (row: BatchRow): string => {
  if (row.variant) return variantName(props.category.id, props.category.variants, row.variant)
  const label = t(ROW_LABEL_KEYS[row.kind as Exclude<BatchRowKind, 'variant'>])
  return row.key.color ? t('batch.rowWithColor', { label, color: colorName(row.key.color) }) : label
}

const swatchColor = (row: BatchRow): string | undefined => (row.key.color ? COLOR_SWATCHES[row.key.color].color : undefined)

const resetForm = () => {
  initial.value = inventoryByKey(pikminsStore.pikmins, props.category.id)
  values.value = {}
  selectedType.value = layout.value.types[0] ?? null
  error.value = null
}

/** 資料可能已被其他裝置修改：重新載入（表單內容保留） */
const reload = () => Promise.all([categoriesStore.load(), pikminsStore.load()]).catch(() => {})

const onSave = async () => {
  saving.value = true
  error.value = null
  try {
    // 送目標值（不是差值），重送相同內容不會重複建立
    const items: BatchCreateItem[] = changedRows.value.map(row => ({
      categoryId: props.category.id,
      ...row.key,
      pot: valueOf(row, 'pot'),
      sprout: valueOf(row, 'sprout'),
      decor: valueOf(row, 'decor')
    }))
    const res = await postPikminsBatch({ items })
    pikminsStore.add(res.pikmins)
    for (const c of res.categories) categoriesStore.setLocked(c.id, c.locked)
    show.value = false
  } catch (e) {
    error.value = describeWriteError(e)
    if (shouldReload(e)) void reload()
  } finally {
    saving.value = false
  }
}

// =================
//
// watch
//

// 每次開啟時以目前的庫存重新初始化
watch(show, (open) => {
  if (open) resetForm()
}, { immediate: true })
</script>

<template>
  <NModal
    v-model:show="show"
    preset="card"
    class="batch-modal"
    :title="categoryName(category.id)"
    :mask-closable="!saving"
    :closable="!saving">
    <NSpace vertical>
      <NRadioGroup
        v-if="layout.types.length > 1"
        v-model:value="selectedType"
        size="small">
        <NRadioButton
          v-for="type in layout.types"
          :key="type"
          :value="type"
          :label="typeName(category.id, type)">
        </NRadioButton>
      </NRadioGroup>

      <NTable size="small" :single-line="false">
        <thead>
          <tr>
            <th></th>
            <th v-for="{ status, icon } in STATUS_ICONS" :key="status" class="count-header">
              <component :is="icon" :size="16"></component>
              {{ statusName(status) }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in [...layout.topRows, ...typeRows]" :key="row.id">
            <td class="label">
              <span class="dot" :style="{ backgroundColor: swatchColor(row) }"></span>
              {{ rowLabel(row) }}
            </td>
            <td v-for="status in PIKMIN_STATUSES" :key="status">
              <NInputNumber
                size="small"
                button-placement="both"
                class="count-input"
                :value="valueOf(row, status)"
                :min="initialOf(row, status)"
                :max="BATCH_COUNT_MAX"
                :disabled="!row.statuses.includes(status) || saving"
                @update:value="setValue(row, status, $event)">
              </NInputNumber>
            </td>
          </tr>
        </tbody>
      </NTable>

      <NAlert v-if="error" type="error">{{ error }}</NAlert>
    </NSpace>

    <template #footer>
      <NSpace justify="end">
        <NButton :disabled="saving" @click="show = false">{{ t('common.cancel') }}</NButton>
        <NButton
          type="primary"
          :loading="saving"
          :disabled="!changedRows.length"
          @click="onSave">
          {{ t('common.save') }}
        </NButton>
      </NSpace>
    </template>
  </NModal>
</template>

<style scoped>
.label {
  white-space: nowrap;
}
.dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: 4px;
  border-radius: 50%;
  border: 1px solid rgb(128 128 128 / 40%);
  vertical-align: middle;
}
.count-header {
  white-space: nowrap;
}
.count-input {
  width: 104px;
}
</style>

<style>
/* NModal 掛在 body 下，scoped 樣式套不到 */
.batch-modal {
  width: 640px;
  max-width: 95vw;
}
</style>
