<script setup lang="ts">
import { computed } from 'vue'
import {
  NConfigProvider,
  NDialogProvider,
  NGlobalStyle,
  NMessageProvider,
  NNotificationProvider,
  darkTheme,
  dateEnUS,
  dateZhTW,
  enUS,
  useOsTheme,
  zhTW
} from 'naive-ui'
import { RouterView } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useThemeStore } from '@/stores/theme'
import type { Locale } from '@/i18n'

/** Naive UI 的語系（日期選擇器等），隨目前語系切換 */
const NAIVE_LOCALES = {
  en: { locale: enUS, dateLocale: dateEnUS },
  zh: { locale: zhTW, dateLocale: dateZhTW }
} as const

const { locale } = useI18n()
const themeStore = useThemeStore()

const osTheme = useOsTheme()

// 深淺色：system 時跟隨作業系統
const theme = computed(() => {
  const mode = themeStore.mode === 'system' ? osTheme.value : themeStore.mode
  return mode === 'dark' ? darkTheme : null
})

const naiveLocale = computed(() => NAIVE_LOCALES[locale.value as Locale])
</script>

<template>
  <NConfigProvider :theme="theme" :locale="naiveLocale.locale" :date-locale="naiveLocale.dateLocale">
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
