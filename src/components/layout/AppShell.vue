<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { isMockActive } from '@/api/client'
import BrandMark from '@/components/brand/BrandMark.vue'
import ThemePicker from '@/components/ui/ThemePicker.vue'
import { useSessionStore } from '@/stores/session'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()

const crumb = computed(() => {
  if (route.name === 'dashboard') return '数据看板'
  if (route.name === 'settings') return '设置'
  if (route.name === 'my-usage') return '我的用量'
  if (route.name === 'setup') return '接入指南'
  return '概览'
})

const initial = computed(() => (session.username || 'admin').slice(0, 1).toUpperCase())

async function handleSignOut(): Promise<void> {
  await session.signOut()
  await router.push({ name: 'login' })
}
</script>

<template>
  <div class="shell">
    <aside class="sidebar">
      <RouterLink to="/dashboard/overview" class="brand">
        <BrandMark :size="32" />
        <span>
          <span class="brand-name">CC-Team</span>
          <span class="brand-tag">AI网关系统</span>
        </span>
      </RouterLink>

      <nav class="nav-section area-teal" aria-label="运营">
        <div class="nav-title">运营</div>
        <RouterLink
          to="/dashboard/overview"
          class="nav-link"
          :class="{ active: route.name === 'dashboard' }"
        >
          <span class="nav-ico">
            <svg
              class="nav-icon"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
            >
              <path d="M3 3h6v7H3zM11 3h6v4h-6zM11 9h6v8h-6zM3 12h6v5H3z" stroke-linejoin="round" />
            </svg>
          </span>
          <span>数据看板</span>
        </RouterLink>
        <RouterLink
          to="/settings/profiles"
          class="nav-link"
          :class="{ active: route.name === 'settings' }"
        >
          <span class="nav-ico">
            <svg
              class="nav-icon"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
            >
              <path d="M4 6h12M4 10h12M4 14h12" stroke-linecap="round" />
              <circle cx="7" cy="6" r="1.6" fill="var(--surface)" />
              <circle cx="13" cy="10" r="1.6" fill="var(--surface)" />
              <circle cx="8" cy="14" r="1.6" fill="var(--surface)" />
            </svg>
          </span>
          <span>设置</span>
        </RouterLink>
      </nav>

      <nav class="nav-section nav-utility" aria-label="辅助入口">
        <RouterLink
          to="/my-usage/overview"
          class="nav-link"
          :class="{ active: route.name === 'my-usage' }"
        >
          <span class="nav-ico">
            <svg
              class="nav-icon"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
            >
              <circle cx="10" cy="7" r="3" />
              <path d="M4 16.5c.7-3 3.1-4.5 6-4.5s5.3 1.5 6 4.5" stroke-linecap="round" />
            </svg>
          </span>
          <span>我的用量</span>
        </RouterLink>
        <RouterLink to="/setup" class="nav-link" :class="{ active: route.name === 'setup' }">
          <span class="nav-ico">
            <svg
              class="nav-icon"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
            >
              <path
                d="M7 7L3.5 10 7 13M13 7l3.5 3-3.5 3M11.5 4l-3 12"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </span>
          <span>接入指南</span>
        </RouterLink>
        <a class="nav-link" href="/wiki/" target="_blank" rel="noopener">
          <span class="nav-ico">
            <svg
              class="nav-icon"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
            >
              <path
                d="M4 4.5c3 0 4.5 1 6 2.5 1.5-1.5 3-2.5 6-2.5v10c-3 0-4.5 1-6 2.5-1.5-1.5-3-2.5-6-2.5z"
                stroke-linejoin="round"
              />
            </svg>
          </span>
          <span>使用手册</span>
        </a>
      </nav>

      <div class="sidebar-foot">
        <div class="theme-row"><ThemePicker /></div>
        <div class="row" style="gap: 9px">
          <span class="avatar">{{ initial }}</span>
          <span class="grow">
            <strong style="display: block; color: var(--text); font-size: 12.5px">{{
              session.username || 'admin'
            }}</strong>
            <span class="foot-sub" style="font-size: 11px">管理员 · UTC+8</span>
          </span>
          <span v-if="isMockActive()" class="badge badge-warn">演示</span>
        </div>
      </div>
    </aside>

    <main class="main">
      <header class="topbar">
        <div class="page-title">
          <span class="crumb">CC-Team AI网关系统 / {{ crumb }}</span>
        </div>
        <div class="topbar-tools">
          <router-link
            v-if="route.name !== 'dashboard'"
            to="/dashboard/overview"
            class="btn btn-ghost btn-sm"
            >回到总览</router-link
          >
          <button class="btn btn-ghost btn-sm" type="button" @click="handleSignOut">
            退出登录
          </button>
        </div>
      </header>
      <slot />
    </main>
  </div>
</template>
