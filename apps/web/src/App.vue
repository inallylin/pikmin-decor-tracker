<script setup lang="ts">
import { computed } from 'vue'
import {
  NConfigProvider,
  NDialogProvider,
  NGlobalStyle,
  NMessageProvider,
  darkTheme,
  dateZhTW,
  useOsTheme,
  zhTW
} from 'naive-ui'
import HomePage from '@/pages/HomePage.vue'

// 跟隨系統深淺色
const osTheme = useOsTheme()
const theme = computed(() => (osTheme.value === 'dark' ? darkTheme : null))
</script>

<template>
  <NConfigProvider :theme="theme" :locale="zhTW" :date-locale="dateZhTW">
    <NGlobalStyle></NGlobalStyle>
    <NMessageProvider>
      <NDialogProvider>
        <HomePage></HomePage>
      </NDialogProvider>
    </NMessageProvider>
  </NConfigProvider>
</template>
