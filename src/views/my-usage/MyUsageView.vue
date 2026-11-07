<template>
  <main class="member-page">
    <header class="member-head">
      <div class="member-brand">
        <RouterLink to="/my-usage/overview" class="brand-mark">CC Team</RouterLink>
        <span class="brand-sub">成员用量</span>
      </div>
      <nav class="member-nav">
        <RouterLink
          v-for="item in MEMBER_SECTIONS"
          :key="item.key"
          :to="`/my-usage/${item.key}`"
          class="member-tab"
          :class="{ 'is-active': section === item.key }"
          :title="item.hint"
        >
          {{ item.label }}
        </RouterLink>
      </nav>
      <div class="member-actions">
        <span v-if="vk" class="muted mono">{{ username || '成员' }}</span>
        <button v-if="vk" class="btn ghost sm" @click="changeKey">更换 Key</button>
        <RouterLink v-if="session.authenticated" to="/dashboard/overview" class="btn ghost sm">
          管理后台
        </RouterLink>
      </div>
    </header>

    <section v-if="!vk" class="card key-gate">
      <p class="eyebrow">Access</p>
      <h1>输入虚拟 Key 查看我的用量</h1>
      <p class="muted">
        虚拟 Key 由管理员在「设置 · 用户管理」中分配。Key 只保存在当前浏览器本地，不会写入 URL。
      </p>
      <form class="key-form" @submit.prevent="submitKey">
        <input
          v-model.trim="keyInput"
          class="input"
          type="password"
          autocomplete="off"
          placeholder="粘贴虚拟 Key"
          aria-label="虚拟 Key"
        />
        <button class="btn primary" type="submit">查看用量</button>
      </form>
      <p v-if="keyError" class="notice bad">{{ keyError }}</p>
      <p v-if="isMockActive()" class="notice accent">
        演示模式：可直接使用
        <button class="link" type="button" @click="useDemoKey">演示 Key（林晓）</button>
        登录。
      </p>
      <p class="muted">
        旧链接 <code>/my-usage?key=xxx</code> 与 <code>/usage/xxx</code> 仍然兼容。
      </p>
    </section>

    <template v-else>
      <p v-if="usageQuery.isError.value" class="notice bad">
        {{ (usageQuery.error.value as Error)?.message || '加载失败，请重新输入 Key' }}
      </p>

      <OverviewSection
        v-if="section === 'overview'"
        :usage="usage"
        :loading="usageQuery.isPending.value"
        @refresh="refetchUsage"
      />
      <PointsSection v-else-if="section === 'points'" :usage="usage" @refresh="refetchUsage" />
      <RatesSection v-else-if="section === 'rates'" :usage="usage" />
      <AnalysisSection
        v-else-if="section === 'analysis'"
        :usage="usage"
        :filters="filters"
        :loading="usageQuery.isFetching.value"
      />
      <RequestsSection v-else-if="section === 'requests'" />
      <SessionsSection v-else-if="section === 'sessions'" />
      <LeaderboardSection v-else-if="section === 'leaderboard'" />
      <ReviewSection v-else-if="section === 'review'" />
      <NotifySection v-else-if="section === 'notify'" />
      <AgentSection v-else-if="section === 'agent'" :vk="vk" :username="username" />
    </template>

    <footer class="member-foot">
      <span class="muted">CC Team · 数据时区北京时间（UTC+8）</span>
      <span v-if="isMockActive()" class="badge plain">演示数据</span>
    </footer>
  </main>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'

import { getMyUsage, getPreferredProfile, getQuotaRequestStatus } from '@/api/endpoints'
import { adaptMyUsage } from '@/api/adapters'
import { isMockActive, setMemberKey } from '@/api/client'
import { MOCK_USERS } from '@/api/mock/data'
import { useSessionStore } from '@/stores/session'
import { usePageVisible } from '@/app/usePageVisible'

import { MEMBER_SECTIONS, loadStoredKey, storeKey } from './helpers'
import type { AnalysisFilters, MemberSection } from './helpers'
import OverviewSection from './sections/OverviewSection.vue'
import PointsSection from './sections/PointsSection.vue'
import RatesSection from './sections/RatesSection.vue'
import AnalysisSection from './sections/AnalysisSection.vue'
import RequestsSection from './sections/RequestsSection.vue'
import SessionsSection from './sections/SessionsSection.vue'
import LeaderboardSection from './sections/LeaderboardSection.vue'
import ReviewSection from './sections/ReviewSection.vue'
import NotifySection from './sections/NotifySection.vue'
import AgentSection from './sections/AgentSection.vue'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const { pageVisible } = usePageVisible()

const VALID: MemberSection[] = MEMBER_SECTIONS.map((item) => item.key)
const section = computed<MemberSection>(() => {
  const value = String(route.params.section ?? 'overview')
  return (VALID as string[]).includes(value) ? (value as MemberSection) : 'overview'
})

const vk = ref('')
const keyInput = ref('')
const keyError = ref('')

/** 从 ?key= / 旧 /usage/:vk / localStorage 初始化 Key，初始化后清理 URL 中的 Key。 */
function initKey(): void {
  const fromQuery = String(route.query.key ?? route.params.vk ?? '')
  const stored = loadStoredKey()
  const key = fromQuery || stored
  if (key) {
    vk.value = key
    setMemberKey(key)
    storeKey(key)
  }
  if (route.query.key) {
    const query = { ...route.query }
    delete query.key
    void router.replace({ path: route.path, query })
  }
}
initKey()

watch(
  () => route.params.section,
  (value) => {
    if (value && !(VALID as string[]).includes(String(value))) {
      void router.replace(`/my-usage/${section.value}`)
    }
  },
)

const filters = reactive<AnalysisFilters>({ start: '', end: '', profile: '', protocol: '' })

const usageQuery = useQuery({
  queryKey: ['my-usage', section, filters.start, filters.end, filters.profile, filters.protocol],
  queryFn: () =>
    getMyUsage({
      section: section.value,
      start: filters.start,
      end: filters.end,
      profile: filters.profile,
      protocol: filters.protocol,
      heatmap: section.value === 'overview' ? 1 : 0,
    }),
  enabled: computed(() => Boolean(vk.value)),
  refetchInterval: computed(() => {
    if (!vk.value || !pageVisible.value) return false
    return ['overview', 'points', 'analysis'].includes(section.value) ? 30_000 : false
  }),
})

/** 概览/点数分区需要额外的点数、加量申请与偏好方案数据（后端分区返回）。 */
const pointsQuery = useQuery({
  queryKey: ['my-usage-points-extra'],
  queryFn: () => getMyUsage({ section: 'points' }),
  enabled: computed(() => Boolean(vk.value) && ['overview', 'points'].includes(section.value)),
  staleTime: 30_000,
})
const quotaRequestQuery = useQuery({
  queryKey: ['my-quota-request'],
  queryFn: () => getQuotaRequestStatus(),
  enabled: computed(() => Boolean(vk.value) && ['overview', 'points'].includes(section.value)),
  staleTime: 30_000,
})
const preferredQuery = useQuery({
  queryKey: ['my-preferred-profile'],
  queryFn: () => getPreferredProfile(),
  enabled: computed(() => Boolean(vk.value) && section.value === 'points'),
  staleTime: 60_000,
})

const usage = computed(() => {
  const raw = usageQuery.data.value
  if (!raw) return undefined
  // mock 后端直接返回完整视图模型，跳过真实后端的分区适配。
  if (isMockActive()) return raw as unknown as ReturnType<typeof adaptMyUsage>
  return adaptMyUsage(section.value, raw, {
    points: pointsQuery.data.value,
    quotaRequest: quotaRequestQuery.data.value,
    preferred: preferredQuery.data.value,
  })
})
const username = computed(() => usage.value?.username ?? session.username ?? '')

watch(usageQuery.isError, (isError) => {
  const error = usageQuery.error.value as { status?: number; message?: string } | null
  if (isError && error && (error.status === 401 || /Key|key/.test(String(error.message ?? '')))) {
    keyError.value = 'Key 无效或已过期，请重新输入'
    vk.value = ''
    setMemberKey(null)
    storeKey('')
  }
})

function submitKey(): void {
  if (!keyInput.value.trim()) {
    keyError.value = '请输入虚拟 Key'
    return
  }
  keyError.value = ''
  vk.value = keyInput.value.trim()
  setMemberKey(vk.value)
  storeKey(vk.value)
  keyInput.value = ''
  void usageQuery.refetch()
}

function useDemoKey(): void {
  const demo = MOCK_USERS[0]
  vk.value = demo.vk
  setMemberKey(demo.vk)
  storeKey(demo.vk)
  keyError.value = ''
}

function changeKey(): void {
  vk.value = ''
  setMemberKey(null)
  storeKey('')
  keyInput.value = ''
  filters.start = ''
  filters.end = ''
  filters.profile = ''
  filters.protocol = ''
}

function refetchUsage(): void {
  void usageQuery.refetch()
  void pointsQuery.refetch()
  void quotaRequestQuery.refetch()
  void preferredQuery.refetch()
}
</script>

<style scoped>
.member-page {
  min-height: 100vh;
  background: var(--canvas);
  color: var(--text);
  padding: 0 0 48px;
}
.member-head {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
  padding: 12px 28px;
  background: color-mix(in srgb, var(--canvas) 92%, transparent);
  backdrop-filter: blur(6px);
  border-bottom: 1px solid var(--border);
}
.member-brand {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.brand-mark {
  font-weight: 650;
  letter-spacing: 0.06em;
  color: var(--text);
  text-decoration: none;
}
.brand-sub {
  font-size: 12px;
  color: var(--dim);
}
.member-nav {
  display: flex;
  gap: 2px;
  flex-wrap: wrap;
  flex: 1;
}
.member-tab {
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 13px;
  color: var(--dim);
  text-decoration: none;
}
.member-tab:hover {
  background: var(--surface-hover);
  color: var(--text);
}
.member-tab.is-active {
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--text);
  font-weight: 600;
}
.member-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.key-gate {
  max-width: 720px;
  margin: 64px auto;
  padding: 32px;
}
.key-form {
  display: flex;
  gap: 10px;
  margin: 18px 0;
}
.key-form .input {
  flex: 1;
}
.member-page > .card,
.member-page :deep(.section) {
  max-width: 1360px;
  margin: 20px auto 0;
  padding: 0 28px;
}
.member-page :deep(.section) {
  padding: 0 28px;
}
.member-foot {
  max-width: 1360px;
  margin: 32px auto 0;
  padding: 0 28px;
  display: flex;
  align-items: center;
  gap: 10px;
}
@media (max-width: 900px) {
  .member-head {
    padding: 10px 14px;
  }
  .member-page :deep(.section) {
    padding: 0 14px;
  }
}
</style>
