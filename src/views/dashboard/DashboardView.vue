<script setup lang="ts">
import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { getHealth } from '@/api/client'
import StatusBadge from '@/components/ui/StatusBadge.vue'

const health = useQuery({
  queryKey: ['health'],
  queryFn: getHealth,
  refetchInterval: 30_000,
})

const badge = computed(() =>
  health.isPending.value ? 'loading' : health.isError.value ? 'error' : 'ok',
)
const role = computed(() => health.data.value?.role ?? '—')
const version = computed(() => health.data.value?.version ?? '—')
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar">
      <p class="brand">CC Team</p>
      <nav class="stack-sm">
        <RouterLink to="/dashboard" class="nav-link">总览</RouterLink>
        <RouterLink to="/settings" class="nav-link">设置</RouterLink>
        <RouterLink to="/my-usage" class="nav-link">我的用量</RouterLink>
      </nav>
      <p class="sidebar-foot muted">P0 骨架 · Vue 3 + TS</p>
    </aside>

    <main class="content">
      <header class="page-head">
        <div>
          <p class="eyebrow">Dashboard</p>
          <h1>总览</h1>
        </div>
        <StatusBadge :status="badge" />
      </header>

      <section class="grid">
        <article class="card">
          <p class="muted">后端健康</p>
          <p class="metric">{{ health.isError.value ? '未连接' : '已连接' }}</p>
          <p class="muted small">GET /health · 30s 轮询</p>
        </article>
        <article class="card">
          <p class="muted">进程角色</p>
          <p class="metric">{{ role }}</p>
          <p class="muted small">lite = cc-team</p>
        </article>
        <article class="card">
          <p class="muted">构建版本</p>
          <p class="metric small-metric">{{ version }}</p>
          <p class="muted small">ldflags 注入</p>
        </article>
      </section>

      <section class="card">
        <h2>下一步</h2>
        <ul class="list">
          <li>P0：OpenAPI v0.1、golden fixtures、旧版压测基线。</li>
          <li>P4：按旧版逐页迁移 15 个工作区；图表保真 Chart.js 4.4.7。</li>
          <li>鉴权、统计、配额等接口在 P1/P3 接入，本页仅验证前后端骨架连通。</li>
        </ul>
      </section>
    </main>
  </div>
</template>
