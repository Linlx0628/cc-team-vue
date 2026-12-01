import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import type { App } from 'vue'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      // 控制面快照以 30s 轮询为基准，切页/切工作区时 10s 内复用缓存，避免重复拉取。
      staleTime: 10_000,
    },
  },
})

export function setupQuery(app: App): void {
  app.use(VueQueryPlugin, { queryClient })
}
