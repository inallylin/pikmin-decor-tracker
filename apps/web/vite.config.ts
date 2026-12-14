import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    // 開發時把 /api 轉給 wrangler dev，前後端同源，cookie 不需跨站
    proxy: { '/api': 'http://localhost:8787' },
  },
});
