import '@/styles/fonts.css'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from '@/App.vue'
import { i18n, syncHtmlLang } from '@/i18n'
import { router } from '@/router'

syncHtmlLang()
createApp(App).use(createPinia()).use(i18n).use(router).mount('#app')
