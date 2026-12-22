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
import type { GlobalThemeOverrides } from 'naive-ui'
import type { Locale } from '@/i18n'

/** Naive UI 的語系（日期選擇器等），隨目前語系切換 */
const NAIVE_LOCALES = {
  en: { locale: enUS, dateLocale: dateEnUS },
  zh: { locale: zhTW, dateLocale: dateZhTW }
} as const

/** 覆寫 Naive UI 的主題變數；字型由 src/styles/fonts.css 載入 */
const THEME_OVERRIDES: { shared: GlobalThemeOverrides, light: GlobalThemeOverrides, dark: GlobalThemeOverrides } = {
  shared: {
    common: {
      fontFamily: '"Noto Sans TC", system-ui, sans-serif'
    }
  },
  light: {
    common: {
      bodyColor: '#E2E6E9'
    }
  },
  dark: {}
}

const { locale } = useI18n()
const themeStore = useThemeStore()

const osTheme = useOsTheme()

// 深淺色：system 時跟隨作業系統
const isDark = computed(() => {
  const mode = themeStore.mode === 'system' ? osTheme.value : themeStore.mode
  return mode === 'dark'
})

const theme = computed(() => isDark.value ? darkTheme : null)

const themeOverrides = computed<GlobalThemeOverrides>(() => {
  const { shared, light, dark } = THEME_OVERRIDES
  const mode = isDark.value ? dark : light
  return { ...shared, common: { ...shared.common, ...mode.common } }
})

const naiveLocale = computed(() => NAIVE_LOCALES[locale.value as Locale])
</script>

<template>
  <NConfigProvider
    :theme="theme"
    :theme-overrides="themeOverrides"
    :locale="naiveLocale.locale"
    :date-locale="naiveLocale.dateLocale"
  >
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
