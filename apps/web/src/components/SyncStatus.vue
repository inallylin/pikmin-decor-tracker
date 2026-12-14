<script setup lang="ts">
import { computed } from 'vue'
import { NButton, NTag } from 'naive-ui'
import { login } from '@/api/client'
import { useProgressStore } from '@/stores/progress'

const progress = useProgressStore()

const view = computed(() => {
  const pending = progress.queue.length
  switch (progress.syncState) {
    case 'syncing':
      return { type: 'info', text: `同步中（${pending}）` } as const
    case 'offline':
      return { type: 'warning', text: pending ? `離線，${pending} 筆待送出` : '離線' } as const
    case 'error':
      return { type: 'error', text: pending ? `同步失敗，${pending} 筆待送出` : '同步失敗' } as const
    case 'unauthorized':
      return { type: 'error', text: '登入已過期' } as const
    default:
      return pending
        ? ({ type: 'info', text: `${pending} 筆待送出` } as const)
        : ({ type: 'success', text: '已同步' } as const)
  }
})
</script>

<template>
  <NButton
v-if="progress.syncState === 'unauthorized'" size="small"
type="error"
secondary @click="login">
    登入已過期，重新登入
  </NButton>
  <NTag
v-else size="small"
:type="view.type"
:bordered="false" class="tag"
@click="progress.flush()">
    {{ view.text }}
  </NTag>
</template>

<style scoped>
.tag {
  cursor: pointer;
}
</style>
