<script setup lang="ts">
import { computed } from 'vue'
import {
  NAlert,
  NButton,
  NInputNumber,
  NModal,
  NRadioButton,
  NRadioGroup,
  NSpace
} from 'naive-ui'
import {
  MAX_COUNT,
  STAGES,
  type AdvanceableStage,
  type CatalogCategory,
  type CatalogDecorType,
  type Stage
} from '@pikmin/shared'
import { STAGE_NAMES } from '@/constants/stages'
import { variantLabel } from '@/lib/labels'
import { useProgressStore } from '@/stores/progress'

const props = defineProps<{
  category: CatalogCategory
  decorType: CatalogDecorType
}>()
const show = defineModel<boolean>('show', { required: true })
const variantId = defineModel<string>('variantId', { required: true })

const progress = useProgressStore()

const counts = computed(() => progress.countsOf(variantId.value))
const title = computed(() =>
  props.decorType.name ? `${props.category.name} · ${props.decorType.name}` : props.category.name)
const locked = computed(() =>
  props.decorType.role === 'special' && !progress.categoryState(props.category).unlocked)

/** 輸入框改成絕對值時，轉成相對的增減操作（多裝置同時操作也不會互相覆蓋） */
function onInput(stage: Stage, value: number | null) {
  if (value === null) return
  void progress.adjust(variantId.value, stage, value - counts.value[stage])
}

function advance(from: AdvanceableStage) {
  void progress.advance(variantId.value, from)
}
</script>

<template>
  <NModal
v-model:show="show" preset="card"
:title="title"
class="editor" :bordered="false">
    <NSpace vertical :size="16">
      <NRadioGroup v-if="decorType.variants.length > 1" v-model:value="variantId" size="small">
        <NRadioButton v-for="v in decorType.variants" :key="v.id" :value="v.id">
          {{ variantLabel(v) }}
        </NRadioButton>
      </NRadioGroup>

      <NAlert v-if="locked" type="warning" :show-icon="false">
        這個 special decorType 尚未解鎖，仍可先記錄數量。
      </NAlert>

      <div class="stages">
        <template v-for="stage in STAGES" :key="stage">
          <label class="label" :for="`stage-${stage}`">{{ STAGE_NAMES[stage] }}</label>
          <NInputNumber
            :id="`stage-${stage}`"
            :value="counts[stage]"
            :min="0"
            :max="MAX_COUNT"
            :update-value-on-input="false"
            button-placement="both"
            size="large"
            class="input"
            @update:value="v => onInput(stage, v)"
          ></NInputNumber>
          <NButton
            v-if="stage !== 'decor'"
            class="advance"
            secondary
            :disabled="counts[stage] === 0"
            @click="advance(stage)"
          >
            ↓ {{ STAGE_NAMES[stage] }} 推進為 {{ STAGE_NAMES[stage === 'pot' ? 'sprout' : 'decor'] }}
          </NButton>
        </template>
      </div>
    </NSpace>
  </NModal>
</template>

<style scoped>
.editor {
  width: min(420px, calc(100vw - 32px));
}
.stages {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 8px 12px;
}
.label {
  font-weight: 600;
}
.input {
  text-align: center;
}
.advance {
  grid-column: 2;
}
</style>
