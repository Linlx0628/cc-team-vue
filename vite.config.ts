import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const srcAlias = decodeURIComponent(new URL('./src', import.meta.url).pathname)
const backend = process.env.CC_TEAM_BACKEND ?? 'http://127.0.0.1:6789'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: { '@': srcAlias },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: backend, changeOrigin: false },
      '/v1': { target: backend, changeOrigin: false },
      '/health': { target: backend, changeOrigin: false },
      '/mcp': { target: backend, changeOrigin: false },
      '/wiki': { target: backend, changeOrigin: false },
    },
  },
})
