<script setup lang="ts">
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import { NButton, NSelect, NSpace, NText, useMessage } from 'naive-ui'
import { IconDeviceDesktop, IconMoon, IconSun } from '@tabler/icons-vue'
import { useI18n } from 'vue-i18n'
import { LOCALE_NAMES, LOCALES, setLocale, type Locale } from '@/i18n'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore, type ThemeMode } from '@/stores/theme'
import type { Component } from 'vue'

const auth = useAuthStore()
const route = useRoute()
const message = useMessage()
const { t, locale } = useI18n()
const themeStore = useThemeStore()

// =================
//
// state
//

const busy = ref(false)

/** 各語系以自己的語言顯示 */
const localeOptions = LOCALES.map(l => ({ label: LOCALE_NAMES[l], value: l }))

/** 各深淺色模式的圖示 */
const THEME_ICONS: Record<ThemeMode, Component> = {
  system: IconDeviceDesktop,
  light: IconSun,
  dark: IconMoon
}

// =================
//
// methods
//

const onLogin = async () => {
  busy.value = true
  try {
    // 整頁導向 Google，成功時不會回到這裡
    await auth.login(route.fullPath)
  } catch (e) {
    message.error(e instanceof Error ? e.message : t('auth.loginStartFailed'))
    busy.value = false
  }
}

const onLogout = async () => {
  busy.value = true
  try {
    await auth.logout()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <NSpace align="center">
    <NSelect
      :value="locale"
      :options="localeOptions"
      size="small"
      class="locale"
      :aria-label="t('common.language')"
      @update:value="(l: Locale) => setLocale(l)">
    </NSelect>
    <NButton
      circle
      quaternary
      size="small"
      :title="t(`theme.${themeStore.mode}`)"
      :aria-label="t(`theme.${themeStore.mode}`)"
      @click="themeStore.cycle()">
      <template #icon>
        <component :is="THEME_ICONS[themeStore.mode]"></component>
      </template>
    </NButton>
    <template v-if="auth.me">
      <NText>{{ auth.me.displayName ?? auth.me.email ?? t('auth.signedIn') }}</NText>
      <NButton size="small" :loading="busy" @click="onLogout">{{ t('auth.logout') }}</NButton>
    </template>
    <NButton
      v-else-if="auth.ready && !auth.loadError"
      type="primary"
      size="small"
      :loading="busy"
      @click="onLogin">
      {{ t('auth.login') }}
    </NButton>
  </NSpace>
</template>

<style scoped>
.locale {
  width: 110px;
}
</style>
