import { createRouter, createWebHistory } from 'vue-router'
import GoogleCallbackPage from '@/pages/GoogleCallbackPage.vue'
import HomePage from '@/pages/HomePage.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: HomePage },
    // 登入方式各自一個 callback，方便日後擴充其他登入方式
    // Google 的 redirect URI：${WEB_ORIGIN}/auth/callback/google
    { path: '/auth/callback/google', component: GoogleCallbackPage },
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ]
})
