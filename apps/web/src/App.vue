<script setup lang="ts">
import { computed } from 'vue'
import {
  NConfigProvider,
  NDialogProvider,
  NGlobalStyle,
  NMessageProvider,
  NNotificationProvider,
  darkTheme,
  dateZhTW,
  useOsTheme,
  zhTW
} from 'naive-ui'
import { RouterView } from 'vue-router'

// 跟隨系統深淺色
const osTheme = useOsTheme()
const theme = computed(() => (osTheme.value === 'dark' ? darkTheme : null))
</script>

<template>
  <NConfigProvider :theme="theme" :locale="zhTW" :date-locale="dateZhTW">
    <NGlobalStyle></NGlobalStyle>
    <NMessageProvider>
      <NNotificationProvider>
        <NDialogProvider>
          <RouterView></RouterView>
        </NDialogProvider>
      </NNotificationProvider>
    </NMessageProvider>
  </NConfigProvider>
</template>
