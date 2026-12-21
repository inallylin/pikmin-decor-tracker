<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  NAlert,
  NButton,
  NDatePicker,
  NForm,
  NFormItem,
  NInput,
  NRadioButton,
  NRadioGroup,
  NSelect,
  NSpace,
  useDialog,
  useMessage
} from 'naive-ui'
import { useI18n } from 'vue-i18n'
import {
  COLOR_CODES,
  PIKMIN_LOCATION_MAX,
  PIKMIN_NAME_MAX,
  PIKMIN_REMARK_MAX,
  PIKMIN_STATUSES
} from '@pikmin/shared'
import { deletePikmin, putPikmin } from '@/api/client'
import { STATUS_ICONS } from '@/constants/statusIcons'
import { colorName, statusName, typeName, variantName } from '@/lib/catalogNames'
import { describeWriteError, rareErrorMessage, shouldReload } from '@/lib/describeError'
import { rareCheck } from '@/lib/rareCheck'
import { kindOfType } from '@/lib/variantGroups'
import { useCategoriesStore } from '@/stores/categories'
import { usePikminsStore } from '@/stores/pikmins'
import type {
  Category,
  ColorCode,
  Pikmin,
  PikminStatus,
  PikminWriteResponse,
  UpdatePikminBody
} from '@pikmin/shared'

interface FormState {
  status: PikminStatus
  variantId: string | null
  type: string | null
  color: ColorCode | null
  name: string
  location: string
  remark: string
  /** NDatePicker 的值（毫秒） */
  foundAt: number
}

const categoriesStore = useCategoriesStore()
const pikminsStore = usePikminsStore()
const dialog = useDialog()
const message = useMessage()
const { t } = useI18n()

// =================
//
// define
//

const props = defineProps<{
  category: Category
  pikmin: Pikmin
}>()

const emit = defineEmits<{
  /** 存檔、刪除、野放成功，回到列表 */
  done: []
}>()

// =================
//
// state
//

/** 父元件以 :key 綁 pikmin id，換一隻時重新建立，這裡只需在建立時複製一次 */
const form = reactive<FormState>({
  status: props.pikmin.status,
  variantId: props.pikmin.variantId,
  type: props.pikmin.type,
  color: props.pikmin.color,
  name: props.pikmin.name,
  location: props.pikmin.location,
  remark: props.pikmin.remark,
  foundAt: new Date(props.pikmin.foundAt).getTime()
})

const busy = ref(false)

const error = ref<string | null>(null)

// =================
//
// computed
//

/** rare 只在已解鎖時列出，event 一律列出 */
const variantOptions = computed(() => props.category.variants
  .filter(v => v.kind !== 'rare' || !props.category.locked)
  .map(v => ({ label: variantName(props.category.id, props.category.variants, v), value: v.id })))

/** variant 未指定時可選的 type：normal 與 event（遊戲中沒有稀有盆） */
const typeOptions = computed(() => [...new Set(props.category.variants.filter(v => v.kind !== 'rare').map(v => v.type))]
  .map(type => ({ label: typeName(props.category.id, type), value: type })))

/** event 沒有苗階段（type 由 variant 帶入或手動選擇） */
const isEvent = computed(() => kindOfType(props.category.variants, form.type) === 'event')

/** 該 category（有 type 時為該 type）中存在的顏色 */
const colorOptions = computed(() => {
  const variants = props.category.variants.filter(v => form.type === null || v.type === form.type)
  return COLOR_CODES.filter(c => variants.some(v => v.color === c)).map(c => ({ label: colorName(c), value: c }))
})

const invalidReason = computed(() => {
  if (form.status === 'decor' && !form.variantId) return t('detail.decorNeedsVariant')
  if (form.status === 'sprout' && isEvent.value) return t('detail.eventNoSprout')
  return null
})

// =================
//
// methods
//

const onVariantChange = (variantId: string | null) => {
  form.variantId = variantId
  const variant = props.category.variants.find(v => v.id === variantId)
  // 選了 variant 時 type、color 自動帶入；清空時保留（status 為 decor 時由 invalidReason 停用存檔）
  if (variant) {
    form.type = variant.type
    form.color = variant.color
  }
}

const onTypeChange = (type: string | null) => {
  form.type = type
  if (form.color && !colorOptions.value.some(o => o.value === form.color)) form.color = null
}

const confirm = (title: string, content: string, positiveText: string) =>
  new Promise<boolean>((resolve) => {
    dialog.warning({
      title,
      content,
      positiveText,
      negativeText: t('common.cancel'),
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
      onClose: () => resolve(false),
      onMaskClick: () => resolve(false)
    })
  })

/** 送出寫入：先在本機檢查 rare 與解鎖，成功後更新 store 並回到列表 */
const submit = async (after: Pikmin | null, send: () => Promise<PikminWriteResponse>, done: string) => {
  error.value = null
  const local = rareCheck(props.category, pikminsStore.pikmins, props.pikmin.id, after)
  if (local) {
    error.value = rareErrorMessage(local)
    return
  }
  busy.value = true
  try {
    const res = await send()
    pikminsStore.replace(res.pikmin)
    categoriesStore.setLocked(res.category.id, res.category.locked)
    message.success(done)
    emit('done')
  } catch (e) {
    error.value = describeWriteError(e)
    if (shouldReload(e)) void Promise.all([categoriesStore.load(), pikminsStore.load()]).catch(() => {})
  } finally {
    busy.value = false
  }
}

/** PUT 的 body：可編輯欄位整筆取代 */
const toBody = (p: Pick<Pikmin, 'status' | 'variantId' | 'type' | 'color' | 'name' | 'location' | 'remark' | 'foundAt' | 'releasedAt'>): UpdatePikminBody => {
  return {
    status: p.status,
    variantId: p.variantId,
    type: p.type,
    color: p.color,
    name: p.name,
    location: p.location,
    remark: p.remark,
    foundAt: p.foundAt,
    releasedAt: p.releasedAt
  }
}

const onSave = async () => {
  const backward = PIKMIN_STATUSES.indexOf(form.status) < PIKMIN_STATUSES.indexOf(props.pikmin.status)
  const content = t('detail.backwardContent', { from: statusName(props.pikmin.status), to: statusName(form.status) })
  if (backward && !await confirm(t('detail.backwardTitle'), content, t('common.confirm'))) return
  const after: Pikmin = {
    ...props.pikmin,
    ...form,
    foundAt: new Date(form.foundAt).toISOString()
  }
  await submit(after, () => putPikmin(props.pikmin.id, toBody(after)), t('detail.saved'))
}

/** 野放：只改 releasedAt，不含表單中尚未存檔的修改 */
const onRelease = async () => {
  if (!await confirm(t('detail.releaseTitle'), t('detail.releaseContent'), t('common.release'))) return
  const after: Pikmin = { ...props.pikmin, releasedAt: new Date().toISOString() }
  await submit(after, () => putPikmin(props.pikmin.id, toBody(after)), t('detail.released'))
}

const onDelete = async () => {
  if (!await confirm(t('detail.deleteTitle'), t('detail.deleteContent'), t('common.delete'))) return
  await submit(null, () => deletePikmin(props.pikmin.id), t('detail.deleted'))
}
</script>

<template>
  <NForm label-placement="left" label-width="auto" :disabled="busy">
    <NFormItem :label="t('detail.status')">
      <NRadioGroup v-model:value="form.status">
        <NRadioButton
          v-for="{ status, icon } in STATUS_ICONS"
          :key="status"
          :value="status"
          :disabled="(status === 'decor' && !form.variantId) || (status === 'sprout' && isEvent)">
          <span class="status">
            <component :is="icon" :size="14"></component>
            {{ statusName(status) }}
          </span>
        </NRadioButton>
      </NRadioGroup>
    </NFormItem>
    <NFormItem :label="t('detail.variant')">
      <NSelect
        :value="form.variantId"
        :options="variantOptions"
        clearable
        :placeholder="t('detail.unspecified')"
        @update:value="onVariantChange">
      </NSelect>
    </NFormItem>
    <NFormItem :label="t('detail.type')">
      <NSelect
        :value="form.type"
        :options="typeOptions"
        :disabled="!!form.variantId"
        clearable
        :placeholder="t('detail.unknown')"
        @update:value="onTypeChange">
      </NSelect>
    </NFormItem>
    <NFormItem :label="t('detail.color')">
      <NSelect
        v-model:value="form.color"
        :options="colorOptions"
        :disabled="!!form.variantId"
        clearable
        :placeholder="t('detail.unknown')">
      </NSelect>
    </NFormItem>
    <NFormItem :label="t('detail.name')">
      <NInput
        v-model:value="form.name"
        :maxlength="PIKMIN_NAME_MAX"
        show-count
        clearable>
      </NInput>
    </NFormItem>
    <NFormItem :label="t('detail.location')">
      <NInput
        v-model:value="form.location"
        :maxlength="PIKMIN_LOCATION_MAX"
        show-count
        clearable>
      </NInput>
    </NFormItem>
    <NFormItem :label="t('detail.remark')">
      <NInput
        v-model:value="form.remark"
        type="textarea"
        :maxlength="PIKMIN_REMARK_MAX"
        show-count
        :autosize="{ minRows: 2, maxRows: 6 }">
      </NInput>
    </NFormItem>
    <NFormItem :label="t('detail.foundAt')">
      <NDatePicker v-model:value="form.foundAt" type="datetime" :clearable="false"></NDatePicker>
    </NFormItem>
  </NForm>

  <NAlert v-if="error" type="error" class="error">{{ error }}</NAlert>

  <div class="actions">
    <NSpace>
      <NButton
        type="error"
        ghost
        :disabled="busy"
        @click="onDelete">
        {{ t('common.delete') }}
      </NButton>
      <NButton v-if="!pikmin.releasedAt" :disabled="busy" @click="onRelease">{{ t('common.release') }}</NButton>
    </NSpace>
    <NButton
      type="primary"
      :loading="busy"
      :disabled="!!invalidReason"
      :title="invalidReason ?? undefined"
      @click="onSave">
      {{ t('common.save') }}
    </NButton>
  </div>
</template>

<style scoped>
.status {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.error {
  margin-bottom: 12px;
}
.actions {
  display: flex;
  justify-content: space-between;
}
</style>
