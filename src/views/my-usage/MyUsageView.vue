<template>
  <div class="member-shell">
    <header class="member-head">
      <div class="member-head-inner">
        <div class="member-brand">
          <RouterLink to="/my-usage/overview" class="brand-mark">CC Team</RouterLink>
          <span class="brand-sub">成员用量</span>
        </div>
        <nav class="member-nav" aria-label="成员页分区">
          <RouterLink
            v-for="item in MEMBER_SECTIONS"
            :key="item.key"
            :to="sectionTo(item.key)"
            class="member-tab"
            :class="{ 'is-active': section === item.key }"
            :title="item.hint"
          >
            {{ item.key === 'rates' && pointsMode ? '点数价目' : item.label }}
            <span v-if="item.key === 'review' && pendingReview > 0" class="nav-badge">{{
              pendingReview > 99 ? '99+' : pendingReview
            }}</span>
          </RouterLink>
        </nav>
        <div class="member-actions">
          <span v-if="vk && !invalidKey" class="member-name">{{ username || '成员' }}</span>
          <a
            class="btn btn-ghost btn-sm"
            href="/wiki/?scope=member"
            target="_blank"
            rel="noreferrer"
          >
            使用手册
          </a>
          <RouterLink
            v-if="session.authenticated"
            to="/dashboard/overview"
            class="btn btn-ghost btn-sm"
          >
            管理后台
          </RouterLink>
        </div>
      </div>
    </header>

    <div v-if="!vk" class="member-content">
      <section class="card key-gate">
        <p class="eyebrow">Access</p>
        <h1 class="key-gate-title">输入虚拟 Key 查看我的用量</h1>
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
          <button class="btn btn-primary" type="submit">查看用量</button>
        </form>
        <p v-if="keyError" class="notice notice-bad">{{ keyError }}</p>
        <p v-if="isMockActive()" class="notice notice-accent">
          演示模式：可直接使用
          <button class="link" type="button" @click="useDemoKey">演示 Key（林晓）</button>
          登录。
        </p>
        <p class="muted small">
          旧链接 <code>/my-usage?key=xxx</code> 与 <code>/usage/xxx</code> 仍然兼容。
        </p>
      </section>
    </div>

    <div v-else-if="invalidKey" class="member-content">
      <section class="card key-gate">
        <p class="eyebrow">Access</p>
        <h1 class="key-gate-title">这个链接里的 Key 无效或已停用</h1>
        <p class="muted">可能已被管理员重置、禁用或删除。请向管理员确认后重新输入虚拟 Key。</p>
        <div class="key-form key-form-actions">
          <button class="btn btn-primary" type="button" @click="changeKey">重新输入 Key</button>
          <a class="btn btn-ghost" href="/wiki/?scope=member" target="_blank" rel="noreferrer">
            查看使用手册
          </a>
        </div>
      </section>
    </div>

    <template v-else>
      <div class="member-content page">
        <header class="page-head">
          <div>
            <p class="eyebrow">Members</p>
            <h1>{{ sectionMeta.label }}</h1>
            <p class="page-sub">{{ sectionMeta.hint }}</p>
          </div>
          <div class="page-head-meta">
            <span class="badge badge-ok">Key 已连接</span>
            <span class="muted small">{{ updatedLabel }}</span>
          </div>
        </header>

        <section class="member-bar card" aria-label="成员操作区">
          <div class="member-identity">
            <span class="avatar" aria-hidden="true">{{ avatarInitial }}</span>
            <div class="identity-text">
              <strong>{{ username || '成员' }}</strong>
              <span class="identity-sub">
                当前方案 {{ activeProfileName }}<span v-if="maskedKey"> · {{ maskedKey }}</span>
              </span>
            </div>
            <button class="btn btn-ghost btn-xs" type="button" @click="changeKey">更换 Key</button>
          </div>

          <div class="member-filters">
            <span class="toolbar-label">协议</span>
            <div class="seg" role="group" aria-label="协议筛选">
              <button
                v-for="option in protocolOptions"
                :key="option.value"
                :class="{ on: filters.protocol === option.value }"
                type="button"
                @click="filters.protocol = option.value"
              >
                {{ option.label }}
              </button>
            </div>
            <label class="filter-field">
              <span class="toolbar-label">方案</span>
              <select v-model="filters.profile" class="select filter-select">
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
          </div>

          <div class="member-actions">
            <button
              v-if="!pointsMode"
              class="btn btn-sm"
              type="button"
              :disabled="!canCheckIn || checkBusy"
              :title="checkInTitle"
              @click="checkInNow"
            >
              {{ checkBusy ? '签到中…' : checkinLabel }}
            </button>
            <button
              v-if="!pointsMode"
              class="btn btn-sm"
              type="button"
              :disabled="!quotaRequest"
              :title="
                quotaRequest?.available
                  ? `本周已处理 ${quotaRequest.handledThisWeek}/${quotaRequest.weeklyLimit} 次`
                  : '当前暂不可申请加量'
              "
              @click="quotaDialogOpen = true"
            >
              申请加量
              <span v-if="quotaRequest?.available" class="badge badge-info">可申请</span>
            </button>
            <NoticeBell
              :unread="noticeUnread"
              :items="noticeItems"
              @read-all="readAllNotices"
              @open-notify="goNotify"
              @open-item="openNotice"
            />
            <button class="btn btn-ghost btn-sm" type="button" @click="manualRefresh">刷新</button>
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

    <AppDialog
      :open="announcementOpen"
      :title="announcement?.title || '管理员公告'"
      width="620px"
      @close="dismissAnnouncement(false)"
    >
      <p class="notice notice-accent">管理员公告 · 请阅读</p>
      <div class="announcement-body">{{ announcement?.content || announcement?.body }}</div>
      <template #footer>
        <button class="btn btn-ghost btn-sm" type="button" @click="dismissAnnouncement(false)">
          暂时关闭
        </button>
        <button class="btn btn-primary btn-sm" type="button" @click="dismissAnnouncement(true)">
          我已阅读，不再弹出
        </button>
      </template>
    </AppDialog>

    <footer class="member-foot">
      <span class="muted">CC Team · 数据时区北京时间（UTC+8）</span>
      <span v-if="isMockActive()" class="badge badge-plain">演示数据</span>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'

import {
  checkIn,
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
import { fmtPoints } from '@/utils/format'

import {
  MEMBER_SECTIONS,
  loadStoredKey,
  storeKey,
  fmtStamp,
  fmtTokens,
  memberSectionLabel,
} from './helpers'
import type { AnalysisFilters, MemberSection } from './helpers'
import NoticeBell from './NoticeBell.vue'
import QuotaRequestDialog from './QuotaRequestDialog.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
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
const queryClient = useQueryClient()
const { pageVisible } = usePageVisible()

const VALID: MemberSection[] = MEMBER_SECTIONS.map((item) => item.key)
const section = computed<MemberSection>(() => {
  const value = String(route.params.section ?? 'overview')
  return (VALID as string[]).includes(value) ? (value as MemberSection) : 'overview'
})
const sectionMeta = computed(() => {
  const item = MEMBER_SECTIONS.find((row) => row.key === section.value)
  if (section.value === 'rates' && pointsMode.value) {
    return { label: '点数价目', hint: '当前点数倍率与每百万 Token 点数消耗' }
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
  enabled: computed(() => Boolean(vk.value)),
  staleTime: 30_000,
})
const preferredQuery = useQuery({
  queryKey: ['my-preferred-profile'],
  queryFn: () => getPreferredProfile(),
  enabled: computed(
    () => Boolean(vk.value) && ['overview', 'points'].includes(section.value),
  ),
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
const checkBusy = ref(false)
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
const activeProfileName = computed(
  () =>
    profileOptions.value.find((profile) => profile.suffix === filters.profile)?.name ||
    (filters.profile ? filters.profile : '全部方案'),
)
const username = computed(() => usage.value?.username ?? session.username ?? '')
const avatarInitial = computed(() => (username.value || '成').slice(0, 1))
const maskedKey = computed(() => (vk.value ? `${vk.value.slice(0, 6)}…${vk.value.slice(-4)}` : ''))
const updatedLabel = computed(() => {
  const at = usageQuery.dataUpdatedAt.value
  return at ? `刷新于 ${fmtStamp(at)}` : '等待数据'
})

const checkin = computed(() => usage.value?.checkin)
const canCheckIn = computed(() =>
  Boolean(checkin.value?.available && !checkin.value.checkedInToday),
)
const checkinLabel = computed(() => {
  if (!checkin.value?.available) return '签到'
  if (checkin.value.checkedInToday) return '今日已签'
  return `签到 · ${checkin.value.streak} 天`
})
const checkInTitle = computed(() => {
  const info = checkin.value
  if (!info?.available) return '当前方案未开启签到'
  if (info.checkedInToday) return `今日已签到，已获得 ${fmtCheckinAmount(info.todayAmount)}`
  const range =
    info.mode === 'points'
      ? `${fmtPoints(info.minPoints ?? 0)}–${fmtPoints(info.maxPoints ?? 0)} 点`
      : `${fmtTokens(info.minTokens)}–${fmtTokens(info.maxTokens)} Token`
  return `连续签到 ${info.streak} 天，本次可得 ${range}`
})

function fmtCheckinAmount(amount: number): string {
  if (checkin.value?.mode === 'points') return `${fmtPoints(amount)} 点`
  return `${fmtTokens(amount)} Token`
}

async function checkInNow(): Promise<void> {
  if (!canCheckIn.value || checkBusy.value) return
  checkBusy.value = true
  try {
    const result = await checkIn()
    const gain =
      result.mode === 'points'
        ? `${fmtPoints(result.amount)} 点`
        : `${fmtTokens(result.amount)} Token`
    ui.toast(`签到成功，获得 ${gain}`, 'ok')
    await queryClient.invalidateQueries({ queryKey: ['my-usage'] })
    await queryClient.invalidateQueries({ queryKey: ['my-usage-points-extra'] })
    refetchUsage()
  } catch (error) {
    ui.toast((error as Error)?.message || '签到失败，请稍后再试', 'error')
  } finally {
    checkBusy.value = false
  }
}

// ── 管理员公告：未读公告自动弹出，可暂时关闭或阅读后不再弹出 ──
const ANNOUNCEMENT_KEY = 'cc-team-announcement-dismissed'
const announcement = ref<NotificationItem>()
const announcementOpen = ref(false)

function dismissedAnnouncementIds(): Set<string> {
  try {
    const raw = sessionStorage.getItem(ANNOUNCEMENT_KEY)
    return new Set(
      Array.isArray(JSON.parse(raw ?? '[]')) ? (JSON.parse(raw ?? '[]') as string[]) : [],
    )
  } catch {
    return new Set()
  }
}

function rememberAnnouncement(id: string): void {
  const ids = dismissedAnnouncementIds()
  ids.add(id)
  sessionStorage.setItem(ANNOUNCEMENT_KEY, JSON.stringify([...ids]))
}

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
  const dismissed = dismissedAnnouncementIds()
  const item = data.items.find(
    (row) => !row.read && row.noticeType === 'announcement' && !dismissed.has(String(row.id)),
  )
  if (item) void openAnnouncement(item)
})

function dismissAnnouncement(markRead: boolean): void {
  const item = announcement.value
  announcementOpen.value = false
  announcement.value = undefined
  if (!item) return
  if (markRead) {
    void readMyNotifications({ ids: [item.id] }).then(() => noticesQuery.refetch())
  } else {
    rememberAnnouncement(String(item.id))
  }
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
  max-width: 1400px;
  margin: 0 auto;
  padding: 10px 28px;
}
.member-brand {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex: none;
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
  align-items: center;
  gap: 2px;
  flex: 1;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}
.member-nav::-webkit-scrollbar {
  display: none;
}
.member-tab {
  padding: 6px 10px;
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
  max-width: 1400px;
  margin: 0 auto;
  padding: 20px 28px 0;
}
.page-head-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 4px;
}
.member-bar {
  display: flex;
  align-items: center;
  gap: 14px 20px;
  flex-wrap: wrap;
  padding: 14px 16px;
}
.member-identity {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 1 auto;
  min-width: 0;
}
.avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  flex: none;
  border-radius: 50%;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 13px;
  font-weight: 650;
}
.identity-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.identity-text strong {
  font-size: 13.5px;
}
.identity-sub {
  color: var(--dim);
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.member-filters {
  display: flex;
  align-items: center;
  gap: 8px 14px;
  flex-wrap: wrap;
  margin-left: auto;
}
.filter-field {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
}
.toolbar-label {
  flex: none;
  white-space: nowrap;
}
.filter-select {
  width: 150px;
  height: 34px;
}
.member-actions {
  margin-left: 0;
}
.member-bar .badge {
  margin-left: 6px;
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
  max-width: 1400px;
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
  .member-bar {
    align-items: flex-start;
  }
  .member-actions {
    margin-left: 0;
    width: 100%;
    justify-content: flex-start;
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
  .page-head-meta {
    padding-top: 0;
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
  .member-filters {
    width: 100%;
  }
  .filter-field {
    flex: 1 1 100%;
  }
  .filter-select {
    flex: 1;
    width: auto;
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
