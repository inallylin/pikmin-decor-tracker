import { createI18n } from 'vue-i18n'
import en from '@/locales/en.json'
import zh from '@/locales/zh.json'

/** 支援的語系；en 為基準語系（缺翻譯時退回） */
export const LOCALES = ['en', 'zh'] as const
export type Locale = (typeof LOCALES)[number]

/** 語系選單顯示的名稱（各語系以自己的語言顯示，不翻譯） */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  zh: '中文'
}

/** `<html lang>` 的值 */
const HTML_LANG: Record<Locale, string> = {
  en: 'en',
  zh: 'zh-Hant'
}

/** 使用者選擇的語系（偏好設定，不是資料快取） */
const STORAGE_KEY = 'locale'

const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale)

/** 已選擇過的語系優先，否則依瀏覽器語言（zh 開頭為 zh，其他為 en） */
const detectLocale = (): Locale => {
  const saved = globalThis.localStorage?.getItem(STORAGE_KEY)
  if (isLocale(saved)) return saved
  return globalThis.navigator?.language?.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

export const i18n = createI18n({
  legacy: false,
  locale: detectLocale(),
  fallbackLocale: 'en',
  messages: { en, zh },
  // 主資料缺翻譯時由 catalogNames 退回顯示 id，不需要警告
  missingWarn: false,
  fallbackWarn: false
})

export const currentLocale = (): Locale => i18n.global.locale.value as Locale

export const setLocale = (locale: Locale) => {
  i18n.global.locale.value = locale
  globalThis.localStorage?.setItem(STORAGE_KEY, locale)
  syncHtmlLang()
}

export const syncHtmlLang = () => {
  if (globalThis.document) document.documentElement.lang = HTML_LANG[currentLocale()]
}
