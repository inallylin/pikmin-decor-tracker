<script setup lang="ts">
import { watch } from 'vue'
import { useMessage } from 'naive-ui'
import { useProgressStore } from '@/stores/progress'

// store 不在元件內，無法直接使用 useMessage；由這個元件把通知轉成訊息
const progress = useProgressStore()
const message = useMessage()

watch(
  () => progress.notices.length,
  () => {
    for (const n of progress.notices.splice(0)) message[n.type](n.text, { duration: 5000 })
  }
)
</script>

<template>
  <span hidden></span>
</template>
