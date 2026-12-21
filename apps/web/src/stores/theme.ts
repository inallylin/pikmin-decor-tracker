import { defineStore } from 'pinia'
import { ref } from 'vue'

/** 深淺色模式：system 依作業系統設定 */
export const THEME_MODES = ['system', 'light', 'dark'] as const
export type ThemeMode = (typeof THEME_MODES)[number]

/** 使用者選擇的模式（偏好設定，不是資料快取） */
const STORAGE_KEY = 'theme'

const isThemeMode = (v: unknown): v is ThemeMode => THEME_MODES.includes(v as ThemeMode)

/** 深淺色模式（見 CLAUDE.md「前端顯示」）；實際的 theme 由 App.vue 依此與作業系統設定決定 */
export const useThemeStore = defineStore('theme', () => {
  const saved = globalThis.localStorage?.getItem(STORAGE_KEY)
  const mode = ref<ThemeMode>(isThemeMode(saved) ? saved : 'system')

  const setMode = (next: ThemeMode) => {
    mode.value = next
    globalThis.localStorage?.setItem(STORAGE_KEY, next)
  }

  /** 依序切換 system → light → dark */
  const cycle = () => setMode(THEME_MODES[(THEME_MODES.indexOf(mode.value) + 1) % THEME_MODES.length]!)

  return { mode, setMode, cycle }
})
