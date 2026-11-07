import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

const srcAlias = decodeURIComponent(new URL('./src', import.meta.url).pathname)

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: { '@': srcAlias },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.spec.ts'],
  },
})
