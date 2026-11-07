<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { isMockActive } from '@/api/client'
import { useSessionStore } from '@/stores/session'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()

const workspace = computed(() => {
  if (route.name === 'dashboard') return String(route.params.workspace ?? 'overview')
  if (route.name === 'settings') return 'profiles'
  return ''
})

const crumb = computed(() => {
  if (route.name === 'dashboard') return '统计看板'
  if (route.name === 'settings') return '设置'
  return '概览'
})

async function handleSignOut(): Promise<void> {
  await session.signOut()
  await router.push({ name: 'login' })
}
</script>

<template>
  <div class="shell">
    <aside class="sidebar">
      <div class="brand">
        <span class="brand-name">CC Team</span>
        <span class="brand-tag">CONTROL</span>
      </div>

      <nav class="nav-section" aria-label="主导航">
        <div class="nav-title">运营</div>
        <RouterLink
          to="/dashboard/overview"
          class="nav-link"
          :class="{ active: route.name === 'dashboard' }"
        >
          <span>数据总览</span>
        </RouterLink>
        <RouterLink
          to="/settings/profiles"
          class="nav-link"
          :class="{ active: route.name === 'settings' }"
        >
          <span>设置</span>
        </RouterLink>
      </nav>

      <nav class="nav-section" aria-label="成员">
        <div class="nav-title">成员</div>
        <RouterLink
          to="/my-usage/overview"
          class="nav-link"
          :class="{ active: route.name === 'my-usage' }"
        >
          <span>我的用量</span>
        </RouterLink>
        <RouterLink to="/setup" class="nav-link" :class="{ active: route.name === 'setup' }">
          <span>接入指南</span>
        </RouterLink>
        <a class="nav-link" href="/wiki/" target="_blank" rel="noopener">
          <span>使用手册</span>
        </a>
      </nav>

      <div class="sidebar-foot">
        <div class="row" style="justify-content: space-between">
          <span>{{ session.username || 'admin' }}</span>
          <span v-if="isMockActive()" class="badge badge-warn">演示数据</span>
        </div>
        <div style="margin-top: 4px">北京时间 · UTC+8</div>
      </div>
    </aside>

    <main class="main">
      <header class="topbar">
        <div class="page-title">
          <span class="crumb">CC Team / {{ crumb }}</span>
          <h1 style="font-size: 15px">{{ route.meta.title ?? '管理后台' }}</h1>
        </div>
        <div class="topbar-tools">
          <span v-if="workspace" class="badge badge-plain">{{ workspace }}</span>
          <button class="btn btn-ghost btn-sm" type="button" @click="handleSignOut">
            退出登录
          </button>
        </div>
      </header>
      <slot />
    </main>
  </div>
</template>
