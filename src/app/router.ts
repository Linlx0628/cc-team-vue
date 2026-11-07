import { createRouter, createWebHistory } from 'vue-router'

import { useSessionStore } from '@/stores/session'

declare module 'vue-router' {
  interface RouteMeta {
    public?: boolean
    layout?: 'app' | 'plain'
    title?: string
  }
}

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/', redirect: '/dashboard/overview' },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/login/LoginView.vue'),
      meta: { public: true, layout: 'plain', title: '登录' },
    },
    {
      path: '/dashboard/:workspace?',
      name: 'dashboard',
      component: () => import('@/views/dashboard/DashboardView.vue'),
      meta: { title: '统计看板' },
    },
    {
      path: '/settings/:view?',
      name: 'settings',
      component: () => import('@/views/settings/SettingsView.vue'),
      meta: { title: '设置' },
    },
    {
      path: '/my-usage/:section?',
      name: 'my-usage',
      component: () => import('@/views/my-usage/MyUsageView.vue'),
      meta: { public: true, layout: 'plain', title: '我的用量' },
    },
    {
      path: '/setup',
      name: 'setup',
      component: () => import('@/views/setup/SetupView.vue'),
      meta: { public: true, layout: 'plain', title: '接入指南' },
    },
    {
      path: '/setup/:vk',
      name: 'setup-key',
      component: () => import('@/views/setup/SetupView.vue'),
      meta: { public: true, layout: 'plain', title: '一键接入' },
    },
    {
      path: '/usage/:vk',
      name: 'usage-legacy',
      redirect: (to) => ({
        name: 'my-usage',
        params: { section: 'overview' },
        query: { key: String(to.params.vk) },
      }),
    },
    {
      path: '/403',
      name: 'forbidden',
      component: () => import('@/views/errors/ForbiddenView.vue'),
      meta: { public: true, layout: 'plain', title: '无权访问' },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/errors/NotFoundView.vue'),
      meta: { public: true, layout: 'plain', title: '页面不存在' },
    },
  ],
})

router.beforeEach(async (to) => {
  const session = useSessionStore()
  if (session.status === 'unknown') await session.bootstrap()
  if (!to.meta.public && !session.authenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (to.name === 'login' && session.authenticated) {
    const redirect =
      typeof to.query.redirect === 'string' ? to.query.redirect : '/dashboard/overview'
    return redirect
  }
  return true
})
