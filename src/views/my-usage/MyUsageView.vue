<template>
  <div class="member-shell">

    <div v-if="!vk || invalidKey" class="member-auth">
      <aside class="auth-hero">
        <div class="auth-brand">
          <BrandMark :size="36" inverse />
          <span>
            <b>CC-Team</b>
            <small>AI网关系统</small>
          </span>
        </div>
        <p class="auth-eyebrow">AI GATEWAY · MEMBER ACCESS</p>
        <h1 class="auth-title">一个网关，<br />看清自己的 AI 编码用量。</h1>
        <p class="auth-copy">
          虚拟 Key 由管理员分配。登录后可查看额度/点数、请求明细、会话、评审与接入指南；
          Key 只保存在当前浏览器，不会写入 URL。
        </p>
        <div class="auth-tags">
          <span>配额与点数</span>
          <span>用量与成本</span>
          <span>代码评审</span>
          <span>接入指南</span>
        </div>
        <div class="auth-foot">单成员视图 ｜ 数据留存于本地服务器</div>
      </aside>
      <main class="auth-panel">
        <div class="auth-box">
          <template v-if="!invalidKey">
            <p class="eyebrow">成员登录</p>
            <h2 class="auth-box-title">输入虚拟 Key</h2>
            <p class="auth-box-sub">虚拟 Key 由管理员在「设置 · 用户管理」中分配。</p>
            <form class="auth-form" @submit.prevent="submitKey">
              <label class="auth-label" for="member-key">虚拟 Key</label>
              <input
                id="member-key"
                v-model.trim="keyInput"
                class="input"
                type="password"
                autocomplete="off"
                placeholder="粘贴虚拟 Key（jx-…）"
              />
              <button class="btn btn-primary auth-submit" type="submit">进入我的用量</button>
            </form>
            <p v-if="keyError" class="notice notice-bad">{{ keyError }}</p>
            <p v-if="isMockActive()" class="notice notice-accent">
              演示模式：可直接使用
              <button class="link" type="button" @click="useDemoKey">演示 Key（林晓）</button>
              登录。
            </p>
            <p class="auth-hint">
              旧链接 <code>/my-usage?key=xxx</code> 与 <code>/usage/xxx</code> 仍然兼容。
            </p>
          </template>
          <template v-else>
            <p class="eyebrow">成员登录</p>
            <h2 class="auth-box-title">这个 Key 无效或已停用</h2>
            <p class="auth-box-sub">可能已被管理员重置、禁用或删除。请确认后重新输入虚拟 Key。</p>
            <div class="auth-form">
              <button class="btn btn-primary auth-submit" type="button" @click="changeKey">
                重新输入 Key
              </button>
              <a class="btn btn-ghost auth-submit" href="/wiki/?scope=member" target="_blank" rel="noreferrer">
                查看使用手册
              </a>
            </div>
          </template>
          <div class="auth-switch">
            <a href="/wiki/?scope=member" target="_blank" rel="noreferrer">使用手册</a>
          </div>
        </div>
      </main>
    </div>

    <template v-else>
    <header class="member-head">
      <div class="member-head-inner">
        <div class="member-brand">
          <RouterLink to="/my-usage/overview" class="brand-lockup">
            <BrandMark :size="28" />
            <span>
              <b class="brand-mark">CC-Team</b>
              <small class="brand-sub">AI网关系统 · 成员用量</small>
            </span>
          </RouterLink>
        </div>
        <nav class="member-nav" aria-label="成员页分区">
          <RouterLink
            v-for="item in visibleSections"
            :key="item.key"
            :to="sectionTo(item.key)"
            class="member-tab"
            :class="{ 'is-active': section === item.key }"
            :title="item.hint"
          >
            {{ sectionLabel(item) }}
            <span v-if="item.key === 'review' && pendingReview > 0" class="nav-badge">{{
              pendingReview > 99 ? '99+' : pendingReview
            }}</span>
          </RouterLink>
        </nav>
        <div class="member-actions">
          <span class="badge" :class="modeBadgeClass">{{ modeLabel }}</span>
          <a
            class="btn btn-ghost btn-sm"
            href="/wiki/?scope=member"
            target="_blank"
            rel="noreferrer"
          >
            使用手册
          </a>
        </div>
      </div>
    </header>

      <div class="member-content page">
        <header class="page-head member-page-head">
          <div class="page-head-copy">
            <p class="eyebrow">{{ section === 'overview' ? 'Overview' : 'Members' }}</p>
            <h1>{{ sectionMeta.label }}</h1>
            <p class="page-sub">
              <template v-if="section === 'overview'">
                {{ username || '成员' }} · {{ modeLabel }}
                <template v-if="activeProfileName"> · {{ activeProfileName }}</template>
              </template>
              <template v-else>{{ sectionMeta.hint }}</template>
            </p>
          </div>
          <div class="page-head-actions">
            <span class="muted small updated-at">{{ updatedLabel }}</span>
            <ThemePicker />
            <NoticeBell
              :unread="noticeUnread"
              :items="noticeItems"
              @read-all="readAllNotices"
              @open-notify="goNotify"
              @open-item="openNotice"
            />
            <button class="btn btn-ghost btn-sm" type="button" @click="changeKey">更换 Key</button>
            <button class="btn btn-ghost btn-sm" type="button" @click="manualRefresh">刷新</button>
          </div>
        </header>

        <div
          v-if="announcementOpen && announcement"
          class="announcement-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="announcement-title"
        >
          <section class="announcement-dialog">
            <p class="eyebrow">管理员公告</p>
            <h2 id="announcement-title" class="announcement-title">
              {{ announcement.title || '请阅读公告' }}
            </h2>
            <div class="announcement-body">
              {{ announcement.content || announcement.body || '' }}
            </div>
            <footer class="announcement-foot">
              <span class="muted small">阅读后该公告不再弹出</span>
              <button class="btn btn-primary btn-sm" type="button" @click="dismissAnnouncement()">
                我已阅读
              </button>
            </footer>
          </section>
        </div>

        <section
          v-if="section === 'overview'"
          class="card member-filter-card"
          aria-label="概览筛选"
        >
          <div class="mf-grid">
            <div class="mf-field">
              <span class="mf-label">协议</span>
              <div class="seg mf-seg" role="group" aria-label="协议筛选">
                <button
                  v-for="option in protocolOptions"
                  :key="option.value"
                  type="button"
                  class="seg-item"
                  :class="{ 'is-active': filters.protocol === option.value }"
                  @click="filters.protocol = option.value"
                >
                  {{ option.label }}
                </button>
              </div>
            </div>
            <label class="mf-field">
              <span class="mf-label">方案范围</span>
              <select v-model="filters.profile" class="select">
                <option value="">全部方案</option>
                <option
                  v-for="profile in profileOptions"
                  :key="profile.suffix"
                  :value="profile.suffix"
                >
                  {{ profile.name || profile.suffix }}
                </option>
              </select>
            </label>
            <div class="mf-actions">
              <button
                class="btn btn-ghost btn-sm"
                type="button"
                :disabled="!hasFilters"
                @click="resetFilters"
              >
                重置筛选
              </button>
            </div>
          </div>
        </section>

        <p v-if="usageQuery.isError.value" class="notice notice-bad">
          {{ (usageQuery.error.value as Error)?.message || '加载失败，请重新输入 Key' }}
        </p>

        <OverviewSection
          v-if="section === 'overview'"
          :usage="usage"
          :loading="usageQuery.isPending.value"
          @refresh="refetchUsage"
          @request-quota="quotaDialogOpen = true"
        >
          <template #preferred>
            <PreferredSection
              v-if="pointsMode && usage?.preferredProfiles"
              :preferred="usage.preferredProfiles"
              :points-mode="pointsMode"
              @saved="refetchUsage"
            />
          </template>
        </OverviewSection>
        <template v-else-if="section === 'points'">
          <PreferredSection
            v-if="pointsMode && usage?.preferredProfiles"
            :preferred="usage.preferredProfiles"
            :points-mode="pointsMode"
            @saved="refetchUsage"
          />
          <PointsSection :usage="usage" @refresh="refetchUsage" />
        </template>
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
      </div>
    </template>

    <QuotaRequestDialog
      :open="quotaDialogOpen"
      :info="quotaRequest"
      @close="quotaDialogOpen = false"
      @submitted="refetchUsage"
    />


    <footer v-if="vk && !invalidKey" class="member-foot">
      <span class="muted">CC-Team AI网关系统</span>
      <span v-if="isMockActive()" class="badge badge-plain">演示数据</span>
    </footer>
  </div>
</template>

<script setup lang="ts">
import BrandMark from '@/components/brand/BrandMark.vue'
import ThemePicker from '@/components/ui/ThemePicker.vue'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'

import {
  getMyNotifications,
  getMyNotification,
  getMyReview,
  getMyUsage,
  getPreferredProfile,
  getQuotaRequestStatus,
  readMyNotifications,
} from '@/api/endpoints'
import type { NotificationItem } from '@/api/types'
import { adaptMyUsage } from '@/api/adapters'
import { isMockActive, setMemberKey } from '@/api/client'
import { MOCK_USERS } from '@/api/mock/data'
import { useSessionStore } from '@/stores/session'
import { useUiStore } from '@/stores/ui'
import { usePageVisible } from '@/app/usePageVisible'

import { MEMBER_SECTIONS, loadStoredKey, storeKey, fmtStamp, memberSectionLabel } from './helpers'
import type { AnalysisFilters, MemberSection } from './helpers'
import NoticeBell from './NoticeBell.vue'
import QuotaRequestDialog from './QuotaRequestDialog.vue'
import OverviewSection from './sections/OverviewSection.vue'
import PointsSection from './sections/PointsSection.vue'
import PreferredSection from './sections/PreferredSection.vue'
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
const ui = useUiStore()
const { pageVisible } = usePageVisible()

const VALID: MemberSection[] = MEMBER_SECTIONS.map((item) => item.key)
const section = computed<MemberSection>(() => {
  const value = String(route.params.section ?? 'overview')
  return (VALID as string[]).includes(value) ? (value as MemberSection) : 'overview'
})
const sectionMeta = computed(() => {
  const item = MEMBER_SECTIONS.find((row) => row.key === section.value)
  if (section.value === 'rates') {
    return pointsMode.value
      ? { label: '点数价目', hint: '当前点数倍率与每百万 Token 点数消耗' }
      : { label: '配额价目', hint: '当前额度池倍率与加权 Token 计入规则' }
  }
  return { label: item?.label ?? '概览', hint: item?.hint ?? memberSectionLabel(section.value) }
})

const vk = ref('')
const keyInput = ref('')
const keyError = ref('')
const invalidKey = ref(false)

const isLegacy = computed(() => route.name === 'usage-legacy')
const legacyKey = computed(() => String(route.params.vk ?? ''))
function sectionTo(key: MemberSection): string {
  return isLegacy.value && legacyKey.value ? `/usage/${legacyKey.value}/${key}` : `/my-usage/${key}`
}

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
  if (route.query.key && !isLegacy.value) {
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
      void router.replace(sectionTo(section.value))
    }
  },
  { immediate: true },
)

const filters = reactive<AnalysisFilters>({ start: '', end: '', profile: '', protocol: '' })

const usageQuery = useQuery({
  queryKey: ['my-usage', vk.value, section, filters.start, filters.end, filters.profile, filters.protocol],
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
  refetchOnWindowFocus: true,
  refetchInterval: computed(() => (vk.value && pageVisible.value ? 15_000 : false)),
})

/** 概览/点数分区需要额外的点数、加量申请与偏好方案数据（后端分区返回）。 */
const pointsQuery = useQuery({
  queryKey: ['my-usage-points-extra', vk.value],
  queryFn: () => getMyUsage({ section: 'points' }),
  enabled: computed(() => Boolean(vk.value) && ['overview', 'points'].includes(section.value)),
  refetchOnWindowFocus: true,
  refetchInterval: computed(() => (vk.value && pageVisible.value ? 15_000 : false)),
  staleTime: 30_000,
})
const quotaRequestQuery = useQuery({
  queryKey: ['my-quota-request', vk.value],
  queryFn: () => getQuotaRequestStatus(),
  enabled: computed(() => Boolean(vk.value)),
  staleTime: 30_000,
})
const preferredQuery = useQuery({
  queryKey: ['my-preferred-profile', vk.value],
  queryFn: () => getPreferredProfile(),
  enabled: computed(() => Boolean(vk.value) && ['overview', 'points'].includes(section.value)),
  staleTime: 60_000,
})

/** 侧栏「代码评审」未解决角标（后端 my-review 的 unread）。 */
const reviewPendingQuery = useQuery({
  queryKey: ['my-review-pending'],
  queryFn: () => getMyReview(1),
  enabled: computed(() => Boolean(vk.value)),
  refetchInterval: computed(() => (vk.value && pageVisible.value ? 60_000 : false)),
  staleTime: 30_000,
})

/** 铃铛通知（poll=1 只拉标题与未读数）。 */
const noticesQuery = useQuery({
  queryKey: ['my-notifications'],
  queryFn: () => getMyNotifications(true),
  enabled: computed(() => Boolean(vk.value)),
  refetchInterval: computed(() => (vk.value && pageVisible.value ? 60_000 : false)),
  staleTime: 15_000,
})

const quotaDialogOpen = ref(false)
const protocolOptions = [
  { value: '', label: '全部' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'responses', label: 'OpenAI' },
]
const pendingReview = computed(
  () => reviewPendingQuery.data.value?.pending ?? usage.value?.pending ?? 0,
)
const noticeItems = computed<NotificationItem[]>(() => noticesQuery.data.value?.items ?? [])
const noticeUnread = computed(
  () => noticesQuery.data.value?.unread ?? noticeItems.value.filter((item) => !item.read).length,
)
const quotaRequest = computed(() => usage.value?.quotaRequest)
const profileOptions = computed(() => usage.value?.availableProfiles ?? [])
const activeProfileName = computed(() => {
  if (filters.profile) {
    return (
      profileOptions.value.find((profile) => profile.suffix === filters.profile)?.name ||
      filters.profile
    )
  }
  return usage.value?.profile || '全部方案'
})
const username = computed(() => usage.value?.username ?? session.username ?? '')
const updatedLabel = computed(() => {
  const at = usageQuery.dataUpdatedAt.value
  return at ? `刷新于 ${fmtStamp(at)}` : '等待数据'
})

const modeLabel = computed(() => {
  if (!usage.value) return '计费方式'
  return pointsMode.value ? '点数计费' : '额度计费'
})
const modeBadgeClass = computed(() =>
  !usage.value ? 'badge-plain' : pointsMode.value ? 'badge-info' : 'badge-ok',
)
const visibleSections = computed(() =>
  MEMBER_SECTIONS.filter((item) => item.key !== 'points' || pointsMode.value),
)
function sectionLabel(item: (typeof MEMBER_SECTIONS)[number]): string {
  if (item.key === 'rates') return pointsMode.value ? '点数价目' : '配额价目'
  return item.label
}
const hasFilters = computed(() =>
  Boolean(filters.protocol || filters.profile || filters.start || filters.end),
)
function resetFilters(): void {
  filters.start = ''
  filters.end = ''
  filters.profile = ''
  filters.protocol = ''
}

// ── 管理员公告：进入用户中心即弹窗；只有“我已阅读”会持久隐藏 ──
const announcement = ref<NotificationItem>()
const announcementOpen = ref(false)

async function openAnnouncement(item: NotificationItem): Promise<void> {
  announcement.value = item
  announcementOpen.value = true
  if (!item.content) {
    try {
      const detail = await getMyNotification(item.id)
      if (detail.item) announcement.value = detail.item
    } catch {
      /* 保持标题即可 */
    }
  }
}

watch(noticesQuery.data, (data) => {
  if (!data || announcementOpen.value || !vk.value) return
  const item = data.items.find((row) => !row.read && row.noticeType === 'announcement')
  if (item) void openAnnouncement(item)
})

async function dismissAnnouncement(): Promise<void> {
  const item = announcement.value
  announcementOpen.value = false
  announcement.value = undefined
  if (!item) return
  await readMyNotifications({ ids: [item.id] })
  await noticesQuery.refetch()
}

async function readAllNotices(): Promise<void> {
  await readMyNotifications({ all: true })
  await noticesQuery.refetch()
}

function openNotice(item: NotificationItem): void {
  if (!item.read) void readMyNotifications({ ids: [item.id] }).then(() => noticesQuery.refetch())
  void router.push('/my-usage/notify')
}

function goNotify(): void {
  void router.push('/my-usage/notify')
}

function manualRefresh(): void {
  refetchUsage()
  void noticesQuery.refetch()
  void reviewPendingQuery.refetch()
  ui.toast('已刷新为最新数据', 'ok')
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

/**
 * 真实 API 的 /api/my-usage 把 points、pointCheckin、preferredProfiles 放在响应顶层，
 * 而 adaptMyUsage 期望 pointsSection / 偏好接口的形状。这里做一次无损整形，
 * 不改变接口，只让分区视图拿到正确数据。
 */
const pointsExtra = computed(() => {
  const usageRaw = asRecord(usageQuery.data.value)
  const pointsRaw = asRecord(pointsQuery.data.value)
  const points = asRecord(pointsRaw.points ?? usageRaw.points)
  if (Object.keys(points).length === 0) return undefined
  const checkin =
    points.enabled === true
      ? (pointsRaw.pointCheckin ?? usageRaw.pointCheckin ?? pointsRaw.checkin ?? usageRaw.checkin)
      : (pointsRaw.checkin ?? usageRaw.checkin)
  return {
    pointsSection: {
      ...points,
      period: { start: points.periodStart, end: points.periodEnd },
      settings: {
        unit: points.unitTokens,
        cacheReadFactor: points.cacheReadFactor,
        cacheWriteFactor: points.cacheWriteFactor,
      },
      checkin,
    },
  }
})

const preferredExtra = computed(() => {
  const fromApi = asRecord(preferredQuery.data.value)
  if ('allowSelfSelect' in fromApi || 'preferred' in fromApi) return preferredQuery.data.value
  const preferred = asRecord(asRecord(usageQuery.data.value).preferredProfiles)
  if (Object.keys(preferred).length === 0) return undefined
  return {
    allowSelfSelect: preferred.selfSelect === true,
    preferred: {
      anthropic: asRecord(preferred.anthropic).suffix,
      responses: asRecord(preferred.responses).suffix,
    },
  }
})

const quotaRequestExtra = computed(() => {
  const fromApi = asRecord(quotaRequestQuery.data.value)
  if ('weeklyLimit' in fromApi || 'pools' in fromApi) return quotaRequestQuery.data.value
  return asRecord(usageQuery.data.value).quotaRequest
})

const usage = computed(() => {
  const raw = usageQuery.data.value
  if (!raw) return undefined
  // mock 后端直接返回完整视图模型，跳过真实后端的分区适配。
  if (isMockActive()) return raw as unknown as ReturnType<typeof adaptMyUsage>
  return adaptMyUsage(section.value, raw, {
    points: pointsExtra.value,
    quotaRequest: quotaRequestExtra.value,
    preferred: preferredExtra.value,
  })
})

const pointsMode = computed(() => Boolean(usage.value?.points?.enabled))

watch(pointsMode, (enabled) => {
  if (!enabled && section.value === 'points') {
    void router.replace(sectionTo('overview'))
  }
})


/** 计费方式确定后，访问不适用于当前模式的 tab（如额度池用户的“点数”）时回到概览。 */
watch([usage, section], () => {
  if (!usage.value) return
  if (!visibleSections.value.some((item) => item.key === section.value)) {
    void router.replace(sectionTo('overview'))
  }
})

watch(usageQuery.isError, (isError) => {
  const error = usageQuery.error.value as { status?: number; message?: string } | null
  if (isError && error && (error.status === 401 || /Key|key/.test(String(error.message ?? '')))) {
    keyError.value = 'Key 无效或已过期，请重新输入'
    invalidKey.value = true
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
  invalidKey.value = false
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
  invalidKey.value = false
  keyError.value = ''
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
  void reviewPendingQuery.refetch()
}
</script>

<style scoped>
.member-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--canvas);
  color: var(--text);
  padding-bottom: 40px;
}
.member-head {
  position: sticky;
  top: 0;
  z-index: 20;
  border-bottom: 1px solid var(--border);
  background: color-mix(in srgb, var(--canvas) 94%, transparent);
  backdrop-filter: blur(8px);
}
.member-head-inner {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
  padding: 10px 28px;
}
.member-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: none;
  margin-right: 16px;
}
.brand-lockup {
  display: flex;
  align-items: center;
  gap: 9px;
  color: var(--text);
  text-decoration: none;
}
.brand-lockup > span {
  display: flex;
  flex-direction: column;
}
.brand-mark {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--text);
}
.brand-sub {
  display: block;
  margin-top: 1px;
  font-size: 10.5px;
  color: var(--dim2);
  letter-spacing: 0.02em;
}
.member-nav {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}
.member-nav::-webkit-scrollbar {
  display: none;
}
.member-tab {
  padding: 6px 12px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  font-size: 13px;
  color: var(--dim);
  text-decoration: none;
  white-space: nowrap;
}
.member-tab:hover {
  background: var(--surface-hover);
  color: var(--text);
}
.member-tab.is-active {
  background: var(--surface);
  border-color: var(--border);
  color: var(--text);
  font-weight: 600;
}
.nav-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 15px;
  height: 15px;
  padding: 0 4px;
  margin-left: 4px;
  border-radius: 8px;
  background: var(--red);
  color: #fff;
  font-size: 10px;
  font-weight: 600;
}
.member-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: none;
}
.member-name {
  font-size: 12px;
  color: var(--dim);
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.member-content {
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
  padding: 20px 28px 0;
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.member-page-head {
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 0;
}
.member-page-head .page-sub {
  margin-top: 2px;
}
.page-head-copy {
  min-width: 0;
}
.page-head-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  justify-content: flex-end;
  flex: none;
}
.updated-at {
  white-space: nowrap;
}
.member-filter-card {
  padding: 8px 12px;
}
.mf-grid {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
}
.mf-field {
  display: flex;
  flex: 0 0 auto;
  max-width: none;
  flex-direction: row;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.mf-label {
  font-size: 11.5px;
  color: var(--dim);
  line-height: 1.2;
  white-space: nowrap;
}
.mf-field .select {
  width: 190px;
}
.mf-field .input,
.mf-field .select {
  width: 100%;
  height: 34px;
}
.mf-seg {
  display: inline-flex;
  height: 34px;
  align-self: flex-start;
}
.mf-seg .seg-item {
  flex: 1;
  padding: 0 10px;
}
.mf-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  min-width: 0;
  margin-left: auto;
}

.member-auth {
  display: flex;
  min-height: 100vh;
  background: var(--surface);
}
.auth-hero {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  width: 48%;
  min-width: 420px;
  padding: 56px 52px;
  color: #f4f3ee;
  background:
    radial-gradient(1000px 500px at 90% -10%, rgb(255 255 255 / 8%), transparent 60%),
    linear-gradient(150deg, #0f3b2c 0%, #1e5c43 62%, #276b4f 100%);
}
.auth-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.auth-brand > span {
  display: flex;
  flex-direction: column;
}
.auth-brand b {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.auth-brand small {
  font-size: 10.5px;
  letter-spacing: 0.08em;
  color: rgb(244 243 238 / 62%);
}
.auth-eyebrow {
  margin: 40px 0 12px;
  font-size: 11px;
  letter-spacing: 0.18em;
  color: rgb(244 243 238 / 55%);
}
.auth-title {
  margin: 0 0 20px;
  font-size: 36px;
  font-weight: 650;
  line-height: 1.35;
  letter-spacing: -0.02em;
}
.auth-copy {
  max-width: 460px;
  margin: 0;
  font-size: 14px;
  line-height: 1.8;
  color: rgb(244 243 238 / 72%);
}
.auth-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: auto;
  padding-top: 28px;
}
.auth-tags span {
  padding: 5px 12px;
  border: 1px solid rgb(244 243 238 / 24%);
  border-radius: 999px;
  font-size: 12px;
  color: rgb(244 243 238 / 78%);
}
.auth-foot {
  margin-top: 18px;
  font-size: 11.5px;
  color: rgb(244 243 238 / 45%);
}
.auth-panel {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  padding: 56px 32px;
}
.auth-box {
  width: 100%;
  max-width: 380px;
}
.auth-box-title {
  margin: 6px 0 8px;
  font-size: 28px;
  letter-spacing: -0.02em;
}
.auth-box-sub {
  margin: 0 0 26px;
  font-size: 13px;
  color: var(--dim);
}
.auth-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.auth-label {
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.03em;
  color: var(--dim);
}
.auth-submit {
  width: 100%;
  height: 40px;
  justify-content: center;
}
.auth-hint {
  margin-top: 18px;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--dim2);
}
.auth-switch {
  display: flex;
  justify-content: space-between;
  margin-top: 28px;
  padding-top: 18px;
  border-top: 1px solid var(--border);
  font-size: 12.5px;
}
.auth-switch a {
  color: var(--accent);
  text-decoration: none;
}
@media (max-width: 900px) {
  .member-auth {
    flex-direction: column;
  }
  .auth-hero {
    width: auto;
    min-width: 0;
    padding: 32px 26px;
  }
  .auth-panel {
    align-items: flex-start;
    justify-content: flex-start;
    padding: 28px 22px 48px;
  }
  .auth-title {
    font-size: 26px;
  }
  .auth-tags,
  .auth-foot {
    display: none;
  }
}

.key-gate {
  max-width: 680px;
  margin: 56px auto 0;
  padding: 28px;
}
.key-gate-title {
  margin: 2px 0 8px;
  font-size: 22px;
  letter-spacing: -0.01em;
}
.key-form {
  display: flex;
  gap: 10px;
  margin: 18px 0 14px;
}
.key-form .input {
  flex: 1;
  min-width: 0;
}
.key-form .btn {
  flex: none;
}
.key-form-actions {
  flex-wrap: wrap;
  align-items: center;
}
.announcement-body {
  white-space: pre-wrap;
  line-height: 1.65;
  max-height: 52vh;
  overflow: auto;
  font-size: 14px;
}
.member-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  max-width: 1280px;
  margin: 24px auto 0;
  padding: 0 28px;
}
@media (max-width: 1024px) {
  .member-head-inner {
    padding: 10px 18px;
    gap: 10px;
  }
  .member-nav {
    order: 3;
    flex-basis: 100%;
    padding-top: 2px;
  }
  .member-content {
    padding: 16px 18px 0;
  }
  .member-actions {
    flex-wrap: wrap;
  }
  .member-foot {
    padding: 0 18px;
  }
}
@media (max-width: 760px) {
  .member-head-inner {
    padding: 10px 14px;
  }
  .member-nav {
    flex-wrap: wrap;
    overflow-x: visible;
    row-gap: 2px;
  }
  .page-head {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
  .member-page-head {
    gap: 10px;
  }
  .page-head-actions {
    width: 100%;
    justify-content: flex-start;
  }
  .mf-field {
    flex: 1 1 100%;
    max-width: none;
  }
  .mf-actions {
    margin-left: 0;
  }
  .member-content {
    padding: 14px 14px 0;
  }
  .member-actions {
    flex-wrap: wrap;
    gap: 6px;
  }
  .member-actions .btn {
    padding: 0 10px;
  }
  .key-gate {
    margin-top: 24px;
    padding: 20px;
  }
  .key-gate-title {
    font-size: 19px;
  }
  .key-form {
    flex-direction: column;
  }
  .key-form .btn {
    width: 100%;
  }
  .member-foot {
    padding: 0 14px;
    flex-wrap: wrap;
  }
}
@media (max-width: 480px) {
  .member-brand .brand-sub {
    display: none;
  }
}
</style>

<style scoped>
.announcement-overlay {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgb(18 24 20 / 45%);
  backdrop-filter: blur(2px);
}
.announcement-dialog {
  width: min(560px, 100%);
  max-height: min(78vh, 640px);
  overflow: auto;
  padding: 28px 30px 22px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface);
  box-shadow: 0 24px 60px rgb(18 24 20 / 22%);
}
.announcement-dialog .eyebrow {
  margin: 0 0 6px;
  color: var(--dim);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.12em;
}
.announcement-title {
  margin: 0 0 14px;
  font-size: 22px;
  line-height: 1.35;
}
.announcement-body {
  color: var(--text-2);
  font-size: 13.5px;
  line-height: 1.75;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.announcement-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-top: 24px;
  padding-top: 16px;
  border-top: 1px solid var(--border-subtle);
}
@media (max-width: 900px) {
  .announcement-dialog {
    padding: 22px 20px 18px;
  }
  .announcement-foot {
    align-items: flex-end;
    flex-direction: column;
  }
}
</style>
