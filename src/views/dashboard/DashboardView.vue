<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import {
  exportFileUrl,
  getExportJobs,
  getExportPeriods,
  getSettings,
  getStats,
  startExport,
} from '@/api/endpoints'
import type { StatsPayload } from '@/api/types'
import AppDialog from '@/components/ui/AppDialog.vue'
import { useUiStore } from '@/stores/ui'
import { fmtCompact } from '@/utils/format'
import { PERIOD_LABELS, type Period, addDays, bjClock, todayBJ, weekStart } from '@/utils/time'

import ClientsWorkspace from './workspaces/ClientsWorkspace.vue'
import ConcurrencyWorkspace from './workspaces/ConcurrencyWorkspace.vue'
import CostsWorkspace from './workspaces/CostsWorkspace.vue'
import DetailWorkspace from './workspaces/DetailWorkspace.vue'
import ErrorsWorkspace from './workspaces/ErrorsWorkspace.vue'
import OverviewWorkspace from './workspaces/OverviewWorkspace.vue'
import PointsWorkspace from './workspaces/PointsWorkspace.vue'
import ProductionWorkspace from './workspaces/ProductionWorkspace.vue'
import ProfilesWorkspace from './workspaces/ProfilesWorkspace.vue'
import RatesWorkspace from './workspaces/RatesWorkspace.vue'
import ReviewWorkspace from './workspaces/ReviewWorkspace.vue'
import SessionsWorkspace from './workspaces/SessionsWorkspace.vue'
import UpstreamWorkspace from './workspaces/UpstreamWorkspace.vue'
import UsersWorkspace from './workspaces/UsersWorkspace.vue'
import {
  WORKSPACES,
  type DashboardFilters,
  type WorkspaceKey,
  defaultFilters,
  workspaceLabel,
} from './helpers'

defineOptions({ name: 'DashboardView' })

const route = useRoute()
const router = useRouter()
const ui = useUiStore()

const STATS_WORKSPACES = new Set<WorkspaceKey>([
  'overview',
  'users',
  'clients',
  'detail',
  'profiles',
  'rates',
  'planrates',
  'errors',
])

// 「错误记录」与「代码评审/产出/成本/会话/并发/上游额度」各自有独立筛选，
// 顶部全局日期筛选只对数据类工作区展示，避免出现无效输入。
const FILTER_WORKSPACES = new Set<WorkspaceKey>([
  'overview',
  'users',
  'clients',
  'detail',
  'profiles',
  'rates',
  'planrates',
])

const SECTION_MAP: Partial<Record<WorkspaceKey, string>> = {
  users: 'users',
  clients: 'clients',
  detail: 'detail',
  profiles: 'profiles',
  rates: 'rates',
  planrates: 'rates',
  errors: 'errors',
}

const workspace = computed<WorkspaceKey>(() => {
  const key = String(route.params.workspace ?? 'overview')
  return (WORKSPACES.some((item) => item.key === key) ? key : 'overview') as WorkspaceKey
})

watch(
  () => route.params.workspace,
  (value) => {
    if (value && !WORKSPACES.some((item) => item.key === value)) {
      void router.replace('/dashboard/overview')
    }
  },
  { immediate: true },
)

const filters = reactive<DashboardFilters>(defaultFilters())

// 与旧 Node 版一致：未填开始/结束日期时，周期决定统计窗口；
// 填了日期则日期优先，周期只决定聚合粒度。
function periodWindow(period: Period): { start: string; end: string } {
  const today = todayBJ()
  if (period === 'week') return { start: weekStart(today), end: today }
  if (period === 'month') return { start: `${today.slice(0, 8)}01`, end: today }
  if (period === 'year') return { start: `${today.slice(0, 4)}-01-01`, end: today }
  return { start: today, end: today }
}
const effectiveRange = computed<{ start: string; end: string }>(() => {
  if (filters.start || filters.end) {
    return {
      start: filters.start || filters.end,
      end: filters.end || filters.start,
    }
  }
  return periodWindow(filters.period)
})
// 图表需要比“今日指标卡”更长的数据：Token趋势近3个月、方案请求近1个月。
// 未填日期时一次拉足90天，由各图表在前端按自己的窗口裁剪；填了日期则严格按日期。
const statsFetchRange = computed(() => {
  const today = todayBJ()
  const start = filters.start || addDays(today, -89)
  const end = filters.end || today
  return start <= end ? { start, end } : { start: end, end: start }
})
const periodOptions = (Object.keys(PERIOD_LABELS) as Period[]).map((period) => ({
  value: period,
  label: PERIOD_LABELS[period],
}))
const polling = ref(true)
const refreshTick = ref(0)
const pageHidden = ref(typeof document !== 'undefined' ? document.hidden : false)
const generatedAt = ref('')

function onVisibility(): void {
  pageHidden.value = document.hidden
}

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)

const statsSection = computed(() => SECTION_MAP[workspace.value])

const statsQuery = useQuery({
  queryKey: computed(() => [
    'dashboard-stats',
    workspace.value,
    filters.profile,
    filters.protocol,
    filters.user,
    statsFetchRange.value.start,
    statsFetchRange.value.end,
    refreshTick.value,
  ]),
  queryFn: () =>
    getStats({
      section: statsSection.value,
      profile: filters.profile === 'all' ? undefined : filters.profile,
      protocol: filters.protocol === 'all' ? undefined : filters.protocol,
      user: filters.user === 'all' ? undefined : filters.user,
      start: statsFetchRange.value.start || undefined,
      end: statsFetchRange.value.end || undefined,
    }),
  enabled: computed(() => STATS_WORKSPACES.has(workspace.value)),
  refetchInterval: computed(() =>
    polling.value && !pageHidden.value && STATS_WORKSPACES.has(workspace.value) ? 30_000 : false,
  ),
})

const stats = computed<StatsPayload | undefined>(() => statsQuery.data.value)
// 子工作区画图时也使用实际窗口，避免日期未填时仍按“最近30天”生成空坐标轴。
const chartFilters = computed<DashboardFilters>(() => ({
  ...filters,
  start: effectiveRange.value.start,
  end: effectiveRange.value.end,
}))
const loading = computed(() => statsQuery.isPending.value && !stats.value)
const errorText = computed(() => {
  const error = statsQuery.error.value
  return error instanceof Error ? error.message : ''
})

watch(
  () => statsQuery.dataUpdatedAt.value,
  () => {
    generatedAt.value = bjClock(new Date())
  },
)

const profileOptions = computed(() => stats.value?.profiles ?? stats.value?.profileSummaries ?? [])

const profileLabel = computed(() => {
  const row = profileOptions.value.find(
    (item) => (item.suffix ?? item.name) === filters.profile || item.name === filters.profile,
  )
  if (!row) return filters.profile
  return row.suffix && row.suffix !== row.name ? `${row.name}（${row.suffix}）` : row.name
})

const upstreamHost = computed(() => {
  if (filters.profile === 'all') return ''
  const row = profileOptions.value.find(
    (item) => (item.suffix ?? item.name) === filters.profile || item.name === filters.profile,
  )
  const upstream = String(row?.upstream ?? '')
  if (!upstream) return ''
  try {
    return new URL(upstream).host
  } catch {
    return upstream
  }
})
const settingsUsersQuery = useQuery({
  queryKey: ['dashboard-settings-users'],
  queryFn: getSettings,
  staleTime: 60_000,
})

function maskUserKey(key: string): string {
  return key.length <= 8 ? `${key}****` : `${key.slice(0, 8)}****`
}

const userNameMap = computed<Record<string, string>>(() => {
  const map: Record<string, string> = {}
  for (const [raw, user] of Object.entries(settingsUsersQuery.data.value?.globalUsers ?? {})) {
    map[maskUserKey(raw)] = user.username || raw
  }
  return map
})

const userOptions = computed(() => {
  const names = new Map<string, string>()
  for (const [raw, user] of Object.entries(settingsUsersQuery.data.value?.globalUsers ?? {})) {
    names.set(maskUserKey(raw), user.username || raw)
  }
  for (const [key, user] of Object.entries(stats.value?.users ?? {})) {
    if (!names.has(key)) names.set(key, user.name || key)
  }
  return [...names.entries()]
    .map(([key, name]) => ({ key, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
})

function resetFilters(): void {
  Object.assign(filters, defaultFilters())
}

function refresh(): void {
  refreshTick.value += 1
  void statsQuery.refetch()
  ui.toast('已刷新')
}

// ── 导出弹窗 ───────────────────────────────────────────────────────────────
const exportOpen = ref(false)
const exportProfile = ref('')
const exportPeriod = ref('')
const exportBusy = ref(false)

const periodsQuery = useQuery({
  queryKey: computed(() => ['export-periods', exportProfile.value]),
  queryFn: () => getExportPeriods(exportProfile.value),
  enabled: computed(() => exportOpen.value && Boolean(exportProfile.value)),
})

const jobsQuery = useQuery({
  queryKey: computed(() => ['export-jobs', exportOpen.value]),
  queryFn: () => getExportJobs(),
  enabled: computed(() => exportOpen.value),
  refetchInterval: computed(() => (exportOpen.value ? 2500 : false)),
})

const exportPeriods = computed(() => periodsQuery.data.value?.periods ?? [])
const exportJobs = computed(() => jobsQuery.data.value?.rows ?? [])

watch(exportPeriods, (list) => {
  if (!exportPeriod.value && list.length > 0) exportPeriod.value = list[0]?.value ?? ''
})

function periodLabelOf(value: string): string {
  const found = exportPeriods.value.find((item) => item.value === value)
  return found ? `${found.period === 'week' ? '周' : '月'} · ${value}` : value
}

async function submitExport(): Promise<void> {
  if (!exportProfile.value) {
    ui.toast('请选择方案', 'error')
    return
  }
  if (!exportPeriod.value) {
    ui.toast('请选择周期', 'error')
    return
  }
  const selected = exportPeriods.value.find((item) => item.value === exportPeriod.value)
  const periodType = selected?.period ?? 'month'
  exportBusy.value = true
  try {
    await startExport(exportProfile.value, periodType, exportPeriod.value)
    ui.toast('导出任务已创建')
    await jobsQuery.refetch()
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '导出失败', 'error')
  } finally {
    exportBusy.value = false
  }
}

function openExport(): void {
  exportOpen.value = true
  const first = profileOptions.value[0]
  if (!exportProfile.value && first) exportProfile.value = first.suffix
  void periodsQuery.refetch()
  void jobsQuery.refetch()
}

function jobLabel(state: string): string {
  if (state === 'done') return '已完成'
  if (state === 'running' || state === 'queued') return '生成中'
  if (state === 'error') return '失败'
  return state
}
</script>

<template>
  <div class="page dashboard-page">
    <header class="page-head">
      <div class="page-head-main">
        <h1 class="page-title">数据看板</h1>
        <p class="page-sub">
          数据总览与配额运营 · 全部时间口径为北京时间
          <span v-if="generatedAt"> · 更新于 {{ generatedAt }}</span>
        </p>
      </div>
      <div class="row" style="gap: 8px">
        <button class="btn btn-sm" type="button" @click="openExport">导出报表</button>
        <button
          class="btn btn-sm btn-primary"
          type="button"
          :disabled="statsQuery.isFetching.value"
          @click="refresh"
        >
          {{ statsQuery.isFetching.value ? '刷新中…' : '刷新' }}
        </button>
      </div>
    </header>

    <nav class="tabs workspace-tabs" aria-label="数据看板工作区">
      <RouterLink
        v-for="item in WORKSPACES"
        :key="item.key"
        class="tab"
        :class="{ 'is-active': workspace === item.key }"
        :to="`/dashboard/${item.key}`"
      >
        {{ item.label }}
      </RouterLink>
    </nav>

    <section v-if="FILTER_WORKSPACES.has(workspace)" class="card filter-card" aria-label="筛选条件">
      <div class="filter-grid">
        <div class="filter-field filter-field--protocol">
          <span>协议</span>
          <div class="seg" role="group" aria-label="协议筛选">
            <button
              v-for="option in [
                { value: 'all', label: '全部' },
                { value: 'anthropic', label: 'Anthropic' },
                { value: 'responses', label: 'OpenAI' },
              ]"
              :key="option.value"
              type="button"
              class="seg-item"
              :class="{ 'is-active': filters.protocol === option.value }"
              :title="option.value === 'all' ? '全部协议' : option.label"
              @click="filters.protocol = option.value as DashboardFilters['protocol']"
            >
              {{ option.label }}
            </button>
          </div>
        </div>

        <label class="filter-field">
          <span>周期</span>
          <select v-model="filters.period" class="select">
            <option v-for="item in periodOptions" :key="item.value" :value="item.value">
              {{ item.label }}
            </option>
          </select>
        </label>

        <div class="filter-field filter-field--metric">
          <span>指标</span>
          <div class="seg" role="group" aria-label="指标">
            <button
              type="button"
              class="seg-item"
              :class="{ 'is-active': filters.metric === 'tokens' }"
              @click="filters.metric = 'tokens'"
            >
              Token
            </button>
            <button
              type="button"
              class="seg-item"
              :class="{ 'is-active': filters.metric === 'requests' }"
              @click="filters.metric = 'requests'"
            >
              请求数
            </button>
          </div>
        </div>

        <label class="filter-field filter-field--profile">
          <span>方案</span>
          <select v-model="filters.profile" class="select">
            <option value="all">全部方案</option>
            <option v-for="profile in profileOptions" :key="profile.suffix" :value="profile.suffix">
              {{ profile.name }}
            </option>
          </select>
        </label>

        <label class="filter-field">
          <span>用户</span>
          <select v-model="filters.user" class="select">
            <option value="all">全部用户</option>
            <option v-for="user in userOptions" :key="user.key" :value="user.key">
              {{ user.name }}
            </option>
          </select>
        </label>

        <label class="filter-field">
          <span>开始日期</span>
          <input
            v-model="filters.start"
            class="input"
            type="date"
            :max="filters.end || todayBJ()"
          />
        </label>

        <label class="filter-field">
          <span>结束日期</span>
          <input
            v-model="filters.end"
            class="input"
            type="date"
            :min="filters.start"
            :max="todayBJ()"
          />
        </label>

        <div class="filter-actions">
          <label class="check">
            <input v-model="polling" type="checkbox" />
            <span>自动刷新（30s）</span>
          </label>
          <button class="btn btn-sm btn-ghost" type="button" @click="resetFilters">重置</button>
        </div>
      </div>
      <p class="filter-hint">
        {{ workspaceLabel(workspace) }} · 当前筛选仅作用于数据类工作区；未填日期时按当前周期取数（{{ effectiveRange.start }} ~
        {{ effectiveRange.end }}，粒度：{{ PERIOD_LABELS[filters.period] }}），填写开始/结束日期可查看更早数据。
        <template v-if="filters.profile !== 'all'"> · 方案：{{ profileLabel }}</template>
        <template v-if="upstreamHost"> · 上游：{{ upstreamHost }}</template>
      </p>
    </section>

    <div v-if="loading && STATS_WORKSPACES.has(workspace)" class="card">
      <div class="skeleton" style="height: 22px; width: 40%; margin-bottom: 12px" />
      <div class="skeleton" style="height: 120px" />
    </div>

    <div v-else-if="errorText && STATS_WORKSPACES.has(workspace)" class="notice bad">
      数据加载失败：{{ errorText }}
      <button
        class="btn btn-sm"
        type="button"
        style="margin-left: 8px"
        @click="statsQuery.refetch()"
      >
        重试
      </button>
    </div>

    <OverviewWorkspace
      v-if="workspace === 'overview'"
      :stats="stats"
      :filters="filters"
      :effective-filters="chartFilters"
      :refresh-tick="refreshTick"
      :generated-at="generatedAt"
      :export-jobs="exportJobs"
    />
    <UsersWorkspace
      v-else-if="workspace === 'users'"
      :stats="stats"
      :filters="chartFilters"
      :user-names="userNameMap"
    />
    <ClientsWorkspace v-else-if="workspace === 'clients'" :stats="stats" :filters="chartFilters" />
    <DetailWorkspace v-else-if="workspace === 'detail'" :stats="stats" :filters="chartFilters" />
    <ProfilesWorkspace v-else-if="workspace === 'profiles'" :stats="stats" :filters="chartFilters" />
    <RatesWorkspace
      v-else-if="workspace === 'rates'"
      mode="rates"
      :stats="stats"
      :filters="filters"
    />
    <RatesWorkspace
      v-else-if="workspace === 'planrates'"
      mode="planrates"
      :stats="stats"
      :filters="filters"
    />
    <ErrorsWorkspace v-else-if="workspace === 'errors'" :stats="stats" :filters="filters" />
    <ConcurrencyWorkspace v-else-if="workspace === 'concurrency'" :refresh-tick="refreshTick" />
    <UpstreamWorkspace v-else-if="workspace === 'upstream'" :refresh-tick="refreshTick" />
    <PointsWorkspace v-else-if="workspace === 'points'" :refresh-tick="refreshTick" />
    <ProductionWorkspace v-else-if="workspace === 'production'" :refresh-tick="refreshTick" />
    <SessionsWorkspace
      v-else-if="workspace === 'sessions'"
      :refresh-tick="refreshTick"
      :user="filters.user"
    />
    <CostsWorkspace v-else-if="workspace === 'costs'" :refresh-tick="refreshTick" />
    <ReviewWorkspace v-else-if="workspace === 'review'" :refresh-tick="refreshTick" />

    <AppDialog :open="exportOpen" title="导出方案报表" width="720px" @close="exportOpen = false">
      <div class="stack">
        <p class="small muted">
          导出当前方案的用量报表（HTML / XLSX）。任务在后台生成，队列刷新间隔 2.5
          秒；页面隐藏时暂停轮询。
        </p>
        <div class="row wrap" style="gap: 10px">
          <label class="field field-inline">
            <span>方案</span>
            <select v-model="exportProfile" class="select">
              <option
                v-for="profile in profileOptions"
                :key="profile.suffix"
                :value="profile.suffix"
              >
                {{ profile.name }}
              </option>
            </select>
          </label>
          <label class="field field-inline">
            <span>周期</span>
            <select v-model="exportPeriod" class="select">
              <option v-for="period in exportPeriods" :key="period.value" :value="period.value">
                {{ periodLabelOf(period.value) }}
              </option>
            </select>
          </label>
          <button
            class="btn btn-primary"
            type="button"
            :disabled="exportBusy"
            @click="submitExport"
          >
            {{ exportBusy ? '提交中…' : '开始导出' }}
          </button>
        </div>

        <div class="table-wrap" style="max-height: 300px; overflow: auto">
          <table class="table">
            <thead>
              <tr>
                <th>任务</th>
                <th>方案</th>
                <th>周期</th>
                <th>状态</th>
                <th>创建时间</th>
                <th>下载</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="job in exportJobs" :key="job.id">
                <td class="mono-sm">{{ job.id }}</td>
                <td>{{ job.profile }}</td>
                <td>{{ job.period }}</td>
                <td>
                  <span
                    class="badge"
                    :class="job.status === 'done' ? 'ok' : job.status === 'failed' ? 'bad' : 'info'"
                  >
                    {{ jobLabel(job.status) }}
                  </span>
                </td>
                <td class="small muted">{{ job.createdAt ? bjClock(job.createdAt) : '—' }}</td>
                <td class="small">
                  <template v-if="job.status === 'done'">
                    <a
                      class="link"
                      :href="exportFileUrl(job.id, 'html')"
                      target="_blank"
                      rel="noopener"
                      >HTML</a
                    >
                    <span class="muted"> · </span>
                    <a
                      class="link"
                      :href="exportFileUrl(job.id, 'xlsx')"
                      target="_blank"
                      rel="noopener"
                      >XLSX</a
                    >
                  </template>
                  <span v-else class="muted">—</span>
                </td>
              </tr>
              <tr v-if="exportJobs.length === 0">
                <td colspan="6" class="muted small">暂无导出任务</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="exportJobs.length" class="small muted">
          最近任务：{{ fmtCompact(exportJobs.length) }} 个
        </p>
      </div>
    </AppDialog>
  </div>
</template>

<style scoped>
.page-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin: 6px 0 0;
}
</style>
