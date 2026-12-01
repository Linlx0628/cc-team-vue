<script setup lang="ts">
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import type { ChartOptions } from 'chart.js'
import { computed, ref, watch } from 'vue'

import {
  clearRateLimit,
  getExportPeriods,
  getPlanModelAnalysis,
  overrideRateLimit,
  startExport,
} from '@/api/endpoints'
import type { ProfileSummary, StatsPayload } from '@/api/types'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { useUiStore } from '@/stores/ui'
import { fmtCompact, fmtNum, fmtPoints, fmtRatio, percentOf } from '@/utils/format'
import { PERIOD_LABELS, ago, bjClock, inPeakWindow } from '@/utils/time'

import {
  type DashboardFilters,
  type ProfileAggregate,
  profileAggregates,
  profileSeries,
} from '../helpers'

const props = defineProps<{ stats?: StatsPayload; filters: DashboardFilters }>()

const ui = useUiStore()
const queryClient = useQueryClient()

/** 运行态字段由 `/api/stats` 的 profileSummaries 下发（旧后端可能缺省）。 */
interface ProfileRow extends ProfileAggregate {
  todayRequests?: number
  todayTokens?: number
  active?: boolean | null
  inflight?: number
  lastActive?: string
  breakerState?: string
  breakerCooldownRemaining?: number
  rateLimit?: { resumeAt?: string | number; source?: string } | null
  upstream?: string
  userCount?: number
  peakHours?: { start: string; end: string }[]
  peakQuotaRate?: number
  offPeakQuotaRate?: number
  inDefaultGroup?: boolean
  inResponsesGroup?: boolean
  defaultGroupOrder?: number
  responsesGroupOrder?: number
  restricted?: boolean
}

const summaryMap = computed(() => {
  const map = new Map<string, ProfileSummary>()
  for (const item of props.stats?.profileSummaries ?? []) map.set(item.suffix, item)
  return map
})

const configMap = computed(() => {
  const map = new Map<string, ProfileSummary>()
  for (const item of props.stats?.profiles ?? []) map.set(item.suffix, item)
  return map
})

/** 周期用量（profileAggregates）与运行态（profileSummaries）按 suffix 合并。 */
const rows = computed<ProfileRow[]>(() =>
  profileAggregates(props.stats, props.filters).map((agg) => {
    const runtime = summaryMap.value.get(agg.suffix)
    const config = configMap.value.get(agg.suffix)
    return {
      ...agg,
      protocol: agg.protocol ?? config?.protocol,
      todayRequests: runtime?.todayRequests,
      todayTokens: runtime?.todayTokens,
      active: runtime?.active,
      inflight: runtime?.inflight,
      lastActive: runtime?.lastActive,
      breakerState: runtime?.breakerState,
      breakerCooldownRemaining: runtime?.breakerCooldownRemaining,
      rateLimit: runtime?.rateLimit,
      upstream: config?.upstream ?? runtime?.upstream,
      userCount: config?.userCount ?? runtime?.userCount,
      peakHours: config?.peakHours ?? runtime?.peakHours,
      peakQuotaRate: config?.peakQuotaRate ?? runtime?.peakQuotaRate,
      offPeakQuotaRate: config?.offPeakQuotaRate ?? runtime?.offPeakQuotaRate,
      inDefaultGroup: runtime?.inDefaultGroup,
      inResponsesGroup: runtime?.inResponsesGroup,
      defaultGroupOrder: runtime?.defaultGroupOrder,
      responsesGroupOrder: runtime?.responsesGroupOrder,
      restricted: runtime?.restricted,
    }
  }),
)

/** 时间轴标签在窄屏会挤成一团：最多 10 个刻度、水平排布。 */
function withReadableXAxis(options: ChartOptions): ChartOptions {
  const scales = (options.scales ?? {}) as Record<string, Record<string, unknown>>
  const x = (scales.x ?? {}) as Record<string, unknown>
  const ticks = (x.ticks ?? {}) as Record<string, unknown>
  return {
    ...options,
    scales: {
      ...scales,
      x: { ...x, ticks: { ...ticks, autoSkip: true, maxTicksLimit: 10, maxRotation: 0 } },
    },
  } as ChartOptions
}

const chart = computed(() => {
  const series = profileSeries(props.stats, props.filters)
  return { ...series, options: withReadableXAxis(series.options) }
})
const total = computed(() =>
  rows.value.reduce((sum, row) => sum + row.usage.inputTokens + row.usage.outputTokens, 0),
)
const totalRequests = computed(() => rows.value.reduce((sum, row) => sum + row.usage.requests, 0))
const activeProfiles = computed(() => rows.value.filter((row) => row.active === true).length)
const defaultProfiles = computed(() => rows.value.filter((row) => row.isDefault).length)
const protocolFilter = ref<'all' | 'anthropic' | 'responses'>('all')
const visible = computed(() =>
  protocolFilter.value === 'all'
    ? rows.value
    : rows.value.filter((row) => row.protocol === protocolFilter.value),
)

const groups = computed(() => {
  const buckets: { key: 'anthropic' | 'responses'; label: string; rows: ProfileRow[] }[] = [
    { key: 'anthropic', label: 'Anthropic（/v1）', rows: [] },
    { key: 'responses', label: 'OpenAI Responses（/v1/responses）', rows: [] },
  ]
  for (const row of visible.value) {
    const key = row.protocol === 'responses' ? 'responses' : 'anthropic'
    buckets.find((bucket) => bucket.key === key)?.rows.push(row)
  }
  return buckets.filter((bucket) => bucket.rows.length > 0)
})

const currentView = computed(() => {
  if (props.filters.profile === 'all') return '全部方案'
  return (
    rows.value.find((row) => row.suffix === props.filters.profile)?.name ?? props.filters.profile
  )
})

function rowTokens(row: ProfileRow): number {
  return row.usage.inputTokens + row.usage.outputTokens
}

function billingLabel(value: string | undefined): string {
  if (value === 'coding_plan') return '编程套餐'
  if (value === 'token_plan') return 'Token 套餐'
  if (value === 'on_demand') return '按量付费'
  return value || '未设置'
}

function protocolLabel(row: ProfileRow): string {
  return row.protocol === 'responses' ? 'OpenAI' : 'Anthropic'
}

function entryOf(row: ProfileRow): string {
  return row.protocol === 'responses' ? '/v1/responses' : '/v1'
}

function peakNow(row: ProfileRow): boolean {
  return (row.peakHours ?? []).some((window) => inPeakWindow(window))
}

function peakRateOf(row: ProfileRow): number | null {
  return peakNow(row) ? (row.peakQuotaRate ?? null) : (row.offPeakQuotaRate ?? null)
}

/** 使用状态：后端 active/lastActive 缺失时显示「—」，不推测。 */
function usageOf(row: ProfileRow): { label: string; tone: string; title: string } {
  if (typeof row.active !== 'boolean') {
    return {
      label: '—',
      tone: 'plain',
      title: '后端未返回 active/lastActive（profileSummaries 缺字段）',
    }
  }
  const last = row.lastActive
    ? `最后活跃：${bjClock(row.lastActive)}（${ago(row.lastActive)}）`
    : '未返回最后活跃时间'
  if (row.active) {
    const inflight = row.inflight ?? 0
    return {
      label: '使用中',
      tone: 'ok',
      title: `${last}${inflight > 0 ? ` · 在途 ${inflight} 个请求` : ''}`,
    }
  }
  return { label: '休眠中', tone: 'plain', title: last }
}

interface StatusView {
  label: string
  tone: string
  title: string
  detail?: string
  badge?: string
}

function formatResume(value: string | number | undefined): string {
  if (value === undefined || value === '') return '未知时间'
  if (typeof value === 'number') {
    const ms = value > 1e12 ? value : value * 1000
    return bjClock(new Date(ms).toISOString())
  }
  return bjClock(value)
}

/** 状态：限额（rateLimit）优先，其次熔断状态；后端都没下发时显示「—」。 */
function statusOf(row: ProfileRow): StatusView | null {
  if (row.rateLimit) {
    return {
      label: '限额中',
      tone: 'bad',
      title: '该方案处于限流/额度用尽状态',
      detail: `${formatResume(row.rateLimit.resumeAt)}恢复`,
      badge: row.rateLimit.source === 'manual' ? '手动' : undefined,
    }
  }
  const state = (row.breakerState ?? '').toLowerCase()
  if (state === 'open') {
    const seconds = row.breakerCooldownRemaining ?? 0
    return {
      label: '熔断',
      tone: 'bad',
      title: '上游错误触发熔断，冷却结束后半开探测',
      detail: `${Math.max(0, Math.ceil(seconds))}s 后探测`,
    }
  }
  if (state === 'half') {
    return { label: '探测中', tone: 'warn', title: '半开状态，正在探测上游是否恢复' }
  }
  if (state === 'closed') {
    return { label: '正常', tone: 'ok', title: '熔断器关闭，上游正常' }
  }
  return null
}

function showToast(message: string, kind: 'ok' | 'error' = 'ok'): void {
  ui.toast(message, kind)
}

// ───────────────────────────── 限额到期时间（手动覆盖 /api/rate-limit/override） ─────────────────────────────

const limitOpen = ref(false)
const limitTarget = ref<ProfileRow | null>(null)
const limitUntil = ref('')
const limitBusy = ref(false)
const limitError = ref('')

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** 默认到期时间：北京时间 now + 15 分钟（datetime-local 需要「北京墙上时间」）。 */
function defaultLimitUntil(): string {
  const shifted = new Date(Date.now() + 15 * 60_000 + 8 * 3_600_000)
  const date = `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(
    shifted.getUTCDate(),
  )}`
  const time = `${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}`
  return `${date}T${time}`
}

function openLimitDialog(row: ProfileRow): void {
  limitTarget.value = row
  limitUntil.value = defaultLimitUntil()
  limitError.value = ''
  limitOpen.value = true
}

/** datetime-local 的值 → 后端契约的北京时间 "YYYY-MM-DD HH:mm"；空串表示清除。 */
function limitUntilPayload(): string {
  const text = limitUntil.value.trim().replace('T', ' ')
  return text.length >= 16 ? text.slice(0, 16) : text
}

async function refreshDashboard(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
}

async function submitLimitOverride(): Promise<void> {
  const target = limitTarget.value
  if (!target) return
  limitBusy.value = true
  limitError.value = ''
  try {
    await overrideRateLimit(target.suffix, limitUntilPayload())
    showToast(
      limitUntilPayload()
        ? `已设置「${target.name}」限额到期时间：${limitUntilPayload().replace('T', ' ')}`
        : `已清除「${target.name}」的手动到期时间`,
    )
    limitOpen.value = false
    await refreshDashboard()
  } catch (error) {
    limitError.value = error instanceof Error ? error.message : String(error)
  } finally {
    limitBusy.value = false
  }
}

async function clearLimitOverride(): Promise<void> {
  const target = limitTarget.value
  if (!target) return
  if (!window.confirm('确认清空全部方案的限额状态（含临时加量）？此操作只影响当前限流状态。')) {
    return
  }
  limitBusy.value = true
  limitError.value = ''
  try {
    await clearRateLimit()
    showToast('已清空全部方案的限额状态')
    limitOpen.value = false
    await refreshDashboard()
  } catch (error) {
    limitError.value = error instanceof Error ? error.message : String(error)
  } finally {
    limitBusy.value = false
  }
}

// ───────────────────────────── 导出（复用 /api/plan-export） ─────────────────────────────

const exportOpen = ref(false)
const exportTarget = ref<ProfileRow | null>(null)
const exportValue = ref('')
const exportBusy = ref(false)

const periodsQuery = useQuery({
  queryKey: computed(() => ['plan-export-periods-inline', exportTarget.value?.suffix ?? '']),
  queryFn: () => getExportPeriods(exportTarget.value?.suffix ?? ''),
  enabled: computed(() => exportOpen.value && exportTarget.value !== null),
  staleTime: 60_000,
})

const exportPeriods = computed(() => periodsQuery.data.value?.periods ?? [])
const monthPeriods = computed(() => exportPeriods.value.filter((item) => item.period === 'month'))
const weekPeriods = computed(() => exportPeriods.value.filter((item) => item.period === 'week'))

watch([exportOpen, exportPeriods], ([open, list]) => {
  if (!open || list.length === 0) return
  if (!list.some((item) => item.value === exportValue.value)) exportValue.value = list[0].value
})

function openExport(row: ProfileRow): void {
  exportTarget.value = row
  exportValue.value = ''
  exportOpen.value = true
}

async function submitExport(): Promise<void> {
  const target = exportTarget.value
  const period = exportPeriods.value.find((item) => item.value === exportValue.value)
  if (!target || !period) return
  exportBusy.value = true
  try {
    await startExport(target.suffix, period.period, period.value)
    showToast(`已创建「${target.name}」${period.label}导出任务，可在顶部「导出报表」查看进度`)
    exportOpen.value = false
  } catch (error) {
    showToast(error instanceof Error ? error.message : String(error), 'error')
  } finally {
    exportBusy.value = false
  }
}

// ───────────────────────────── 模型分析（/api/plan-model-analysis） ─────────────────────────────

const analysisTarget = ref<ProfileRow | null>(null)
const analysisWindow = ref<'7d' | '30d' | 'month'>('30d')
const analysisWindows = [
  { value: '7d' as const, label: '近 7 天' },
  { value: '30d' as const, label: '近 30 天' },
  { value: 'month' as const, label: '本月' },
]

const analysisQuery = useQuery({
  queryKey: computed(() => [
    'profile-model-analysis',
    analysisTarget.value?.suffix ?? '',
    analysisWindow.value,
  ]),
  queryFn: () => getPlanModelAnalysis(analysisTarget.value?.suffix ?? '', analysisWindow.value),
  enabled: computed(() => analysisTarget.value !== null),
  staleTime: 60_000,
})

const analysis = computed(() => analysisQuery.data.value ?? null)
const analysisRows = computed(
  () => analysis.value?.modelAnalysis?.rows ?? analysis.value?.rows ?? [],
)
const analysisTop = computed(() => analysis.value?.modelAnalysis?.topModel ?? null)
const analysisTop2Share = computed(() => analysis.value?.modelAnalysis?.top2Share ?? 0)
const attribution = computed(() => analysis.value?.modelAnalysis?.attribution)

function openAnalysis(row: ProfileRow): void {
  analysisTarget.value = row
  analysisWindow.value = '30d'
}

function analysisWindowLabel(): string {
  return analysis.value?.windowLabel ?? analysisWindow.value
}

function modelShare(row: { billShare?: number; share?: number }): string {
  const value = row.billShare ?? row.share
  return value == null ? '—' : fmtRatio(value)
}

function effRateText(row: { effRate?: number }): string {
  return row.effRate == null ? '—' : `×${fmtPoints(row.effRate)}`
}
</script>

<template>
  <div class="stack ws">
    <section class="metrics">
      <MetricCard
        label="方案总数"
        :value="fmtNum(rows.length)"
        :sub="`当前视图 ${visible.length} 个 · 默认 ${defaultProfiles} 个`"
      />
      <MetricCard
        label="使用中方案"
        :value="fmtNum(activeProfiles)"
        :tone="activeProfiles ? 'ok' : 'default'"
        sub="后端 active 字段为 true"
      />
      <MetricCard label="请求数" :value="fmtNum(totalRequests)" sub="所选周期累计" />
      <MetricCard label="总 Token" :value="fmtCompact(total)" sub="输入 + 输出，不含缓存" />
      <MetricCard
        label="高峰中方案"
        :value="fmtNum(rows.filter((row) => peakNow(row)).length)"
        tone="warn"
        sub="按各方案高峰时段实时判断"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">方案请求情况</h2>
          <p class="card-hint">
            最近 30 个{{ PERIOD_LABELS[filters.period] }}桶 · 堆叠视图，按方案拆分
          </p>
        </div>
        <div class="card-tools">
          <div class="seg" aria-label="协议筛选">
            <button
              type="button"
              :class="{ on: protocolFilter === 'all' }"
              @click="protocolFilter = 'all'"
            >
              全部
            </button>
            <button
              type="button"
              :class="{ on: protocolFilter === 'anthropic' }"
              @click="protocolFilter = 'anthropic'"
            >
              Anthropic
            </button>
            <button
              type="button"
              :class="{ on: protocolFilter === 'responses' }"
              @click="protocolFilter = 'responses'"
            >
              OpenAI
            </button>
          </div>
          <span class="badge badge-plain">当前查看：{{ currentView }}</span>
        </div>
      </header>
      <ChartCanvas
        v-if="chart.data.datasets.length"
        type="bar"
        :data="chart.data"
        :options="chart.options"
        height="320px"
        aria-label="方案请求情况"
      />
      <EmptyState
        v-else
        text="当前筛选暂无方案数据"
        hint="窗口内没有方案归属请求；放宽筛选条件，或确认请求已匹配到方案。"
      />
    </section>

    <section class="grid-3 profile-grid">
      <article v-for="row in visible" :key="row.suffix" class="card profile-card">
        <header class="row-between profile-card-head">
          <div>
            <h3 class="profile-name">{{ row.name }}</h3>
            <p class="small muted mono-sm profile-suffix">{{ row.suffix }}</p>
          </div>
          <span class="badge" :class="row.isDefault ? 'badge-ok' : 'badge-plain'">{{
            row.isDefault ? '默认' : billingLabel(row.billingType)
          }}</span>
        </header>
        <div class="metric-label">所选周期 Token</div>
        <div class="metric-value small-metric">{{ fmtCompact(rowTokens(row)) }}</div>
        <p class="small muted profile-meta">
          {{ fmtNum(row.usage.requests) }} 请求 · {{ row.members }} 位成员
          <span v-if="usageOf(row).label === '使用中'" class="badge badge-ok">使用中</span>
        </p>
        <div class="row-between small">
          <span>{{ protocolLabel(row) }}</span>
          <span class="mono-sm">{{ percentOf(rowTokens(row), total).toFixed(1) }}% 份额</span>
        </div>
        <span class="bar-track">
          <span
            class="bar-fill"
            :style="{ width: `${Math.min(100, percentOf(rowTokens(row), total))}%` }"
          />
        </span>
      </article>
      <EmptyState
        v-if="visible.length === 0"
        class="grid-empty"
        text="当前协议下暂无方案"
        hint="切换协议筛选为「全部」，或在「设置 → 方案」中创建方案。"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">方案状态</h2>
          <p class="card-hint">使用状态与熔断状态来自后端运行态；未下发的字段显示「—」，不做估算</p>
        </div>
        <span class="badge badge-plain">当前查看：{{ currentView }}</span>
      </header>

      <div v-if="groups.length" class="table-wrap">
        <table class="table status-table">
          <thead>
            <tr>
              <th>方案</th>
              <th>入口</th>
              <th>上游</th>
              <th class="num">今日请求</th>
              <th class="num">今日用量</th>
              <th>使用状态</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="group in groups" :key="group.key">
              <tr class="proto-row">
                <td colspan="8" class="small">{{ group.label }}</td>
              </tr>
              <tr v-for="row in group.rows" :key="row.suffix">
                <td>
                  <div class="profile-badges">
                    <strong>{{ row.name }}</strong>
                    <span v-if="row.isDefault" class="badge badge-ok">默认</span>
                    <span class="badge badge-plain">{{ billingLabel(row.billingType) }}</span>
                    <span class="badge badge-info">{{ protocolLabel(row) }}</span>
                    <span v-if="peakNow(row)" class="badge badge-warn">高峰中</span>
                    <span
                      v-if="peakRateOf(row) != null"
                      class="badge badge-plain"
                      :title="`当前倍率 ×${fmtPoints(peakRateOf(row) ?? 0)}（高峰 ×${fmtPoints(row.peakQuotaRate ?? 0)} · 低谷 ×${fmtPoints(row.offPeakQuotaRate ?? 0)}）`"
                    >
                      ×{{ fmtPoints(peakRateOf(row) ?? 0) }}
                    </span>
                  </div>
                  <div class="mono-sm muted">{{ row.suffix }}</div>
                </td>
                <td class="mono-sm">{{ entryOf(row) }}</td>
                <td class="mono-sm upstream-cell" :title="row.upstream">
                  {{ row.upstream || '—' }}
                </td>
                <td class="num mono-sm">
                  {{ row.todayRequests == null ? '—' : fmtNum(row.todayRequests) }}
                </td>
                <td class="num mono-sm">
                  {{ row.todayTokens == null ? '—' : fmtCompact(row.todayTokens) }}
                </td>
                <td>
                  <span class="status-cell">
                    <span class="dot" :class="usageOf(row).tone" />
                    <span :title="usageOf(row).title">{{ usageOf(row).label }}</span>
                    <span v-if="(row.inflight ?? 0) > 0" class="badge badge-info">
                      {{ fmtNum(row.inflight ?? 0) }} 在途
                    </span>
                  </span>
                </td>
                <td>
                  <span v-if="statusOf(row)" class="status-cell">
                    <span class="dot" :class="statusOf(row)?.tone" />
                    <span :title="statusOf(row)?.title">{{ statusOf(row)?.label }}</span>
                    <span v-if="statusOf(row)?.detail" class="mono-sm muted">
                      · {{ statusOf(row)?.detail }}
                    </span>
                    <span v-if="statusOf(row)?.badge" class="badge badge-plain">
                      {{ statusOf(row)?.badge }}
                    </span>
                  </span>
                  <span v-else class="muted" title="后端未返回 rateLimit / breakerState 字段"
                    >—</span
                  >
                </td>
                <td>
                  <div class="table-actions">
                    <button type="button" class="btn btn-xs" @click="openExport(row)">导出</button>
                    <button type="button" class="btn btn-xs" @click="openAnalysis(row)">
                      分析
                    </button>
                    <button
                      type="button"
                      class="btn btn-xs"
                      :title="`手动设置「${row.name}」的限额到期时间`"
                      @click="openLimitDialog(row)"
                    >
                      设到期
                    </button>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      <EmptyState
        v-else
        text="暂无方案状态数据"
        hint="当前协议筛选下没有方案；切换为「全部」，或在「设置 → 方案」中创建方案。"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">方案用量明细</h2>
          <p class="card-hint">
            所选周期 · 方案与额度池、费率、成员数汇总（配置变更请前往「设置」）
          </p>
        </div>
        <span class="badge badge-plain">{{ visible.length }} 个方案</span>
      </header>
      <div v-if="visible.length" class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>方案</th>
              <th>后缀</th>
              <th>协议</th>
              <th>计费类型</th>
              <th class="num">成员</th>
              <th class="num">请求数</th>
              <th class="num">输入</th>
              <th class="num">输出</th>
              <th class="num">缓存写入</th>
              <th class="num">缓存命中</th>
              <th class="num">合计</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in visible" :key="row.suffix">
              <td>
                <strong>{{ row.name }}</strong>
                <span v-if="row.isDefault" class="badge badge-ok">默认</span>
              </td>
              <td class="mono-sm">{{ row.suffix }}</td>
              <td>{{ protocolLabel(row) }}</td>
              <td>{{ billingLabel(row.billingType) }}</td>
              <td class="num mono-sm">{{ row.members }}</td>
              <td class="num mono-sm">{{ fmtNum(row.usage.requests) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.inputTokens) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.outputTokens) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.cacheCreationTokens ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.cacheReadTokens ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtCompact(rowTokens(row)) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <EmptyState v-else text="所选周期暂无方案用量" hint="调整顶部时间范围或协议筛选后重试。" />
    </section>

    <AppDialog :open="exportOpen" title="导出方案报表" width="520px" @close="exportOpen = false">
      <div class="stack">
        <p class="small muted">
          方案：<strong>{{ exportTarget?.name }}</strong
          >（{{ exportTarget?.suffix }}）
        </p>
        <label class="field">
          <span>周期</span>
          <select v-model="exportValue" class="select">
            <optgroup v-if="monthPeriods.length" label="月度">
              <option v-for="item in monthPeriods" :key="item.value" :value="item.value">
                {{ item.label }}
              </option>
            </optgroup>
            <optgroup v-if="weekPeriods.length" label="周度">
              <option v-for="item in weekPeriods" :key="item.value" :value="item.value">
                {{ item.label }}
              </option>
            </optgroup>
          </select>
        </label>
        <p v-if="periodsQuery.isPending.value" class="small muted">正在读取可用周期…</p>
        <p v-else-if="exportPeriods.length === 0" class="small muted">暂无可导出的周期</p>
        <p class="small muted">导出 HTML 报表；任务创建后可在顶部「导出报表」查看进度与下载。</p>
      </div>
      <template #footer>
        <button type="button" class="btn" @click="exportOpen = false">取消</button>
        <button
          type="button"
          class="btn btn-primary"
          :disabled="!exportValue || exportBusy"
          @click="submitExport"
        >
          {{ exportBusy ? '创建中…' : '开始导出' }}
        </button>
      </template>
    </AppDialog>

    <AppDialog
      :open="analysisTarget !== null"
      title="方案模型分析"
      width="760px"
      @close="analysisTarget = null"
    >
      <div class="stack">
        <div class="analysis-head">
          <strong>{{ analysisTarget?.name }}</strong>
          <span class="mono-sm muted">{{ analysisTarget?.suffix }}</span>
          <span class="grow" />
          <div class="seg">
            <button
              v-for="item in analysisWindows"
              :key="item.value"
              type="button"
              :class="{ on: analysisWindow === item.value }"
              @click="analysisWindow = item.value"
            >
              {{ item.label }}
            </button>
          </div>
        </div>

        <p v-if="analysisQuery.isPending.value" class="small muted">正在计算模型明细…</p>
        <EmptyState
          v-else-if="analysisQuery.isError.value"
          text="模型分析加载失败"
          :hint="
            analysisQuery.error.value instanceof Error ? analysisQuery.error.value.message : ''
          "
        />

        <template v-else>
          <p class="small muted">{{ analysisWindowLabel() }} · 按计权消耗归因</p>
          <div class="grid-3">
            <div class="kv">
              <span>请求数</span>
              <strong>{{ fmtNum(analysis?.summary?.requests ?? 0) }}</strong>
            </div>
            <div class="kv">
              <span>计权消耗</span>
              <strong>{{ fmtCompact(analysis?.summary?.weighted ?? 0) }}</strong>
            </div>
            <div class="kv">
              <span>原始 Token</span>
              <strong>{{ fmtCompact(analysis?.summary?.total ?? 0) }}</strong>
            </div>
            <div class="kv">
              <span>活跃成员</span>
              <strong>{{ fmtNum(analysis?.summary?.activeUsers ?? 0) }}</strong>
            </div>
          </div>

          <p v-if="analysisRows.length === 0" class="small muted">
            {{ analysisWindowLabel() }} 范围内没有可归因的模型用量。
          </p>
          <template v-else>
            <p class="small">
              <template v-if="analysisTop">
                计费占比最高的是 <strong>{{ analysisTop.model }}</strong
                >，占 {{ modelShare(analysisTop) }}（实际倍率 {{ effRateText(analysisTop) }}）
              </template>
              <template v-if="analysisTop2Share > 0">
                · 前两名合计 {{ fmtRatio(analysisTop2Share) }}
              </template>
            </p>
            <p v-if="attribution != null && attribution < 0.999" class="notice notice-bad small">
              模型明细仅覆盖 {{ fmtRatio(attribution) }} 的计权消耗（超出 400
              天保留期部分无法归因）。
            </p>

            <div class="table-wrap table-scroll">
              <table class="table">
                <thead>
                  <tr>
                    <th>模型</th>
                    <th class="num">请求</th>
                    <th class="num">计权</th>
                    <th class="num">计费占比</th>
                    <th class="num">累计</th>
                    <th class="num">实际倍率</th>
                    <th class="num">原始 Token</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in analysisRows" :key="row.model">
                    <td class="mono-sm">{{ row.model }}</td>
                    <td class="num mono-sm">{{ fmtNum(row.requests ?? 0) }}</td>
                    <td class="num mono-sm">{{ fmtCompact(row.weighted ?? 0) }}</td>
                    <td class="num mono-sm">{{ modelShare(row) }}</td>
                    <td class="num mono-sm">
                      {{ row.cumShare == null ? '—' : fmtRatio(row.cumShare) }}
                    </td>
                    <td class="num mono-sm">{{ effRateText(row) }}</td>
                    <td class="num mono-sm">{{ fmtCompact(row.raw ?? 0) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="small muted">
              计费占比 = 计权消耗 ÷ 方案总计权（已按方案倍率折算）；实际倍率 = 计权 ÷ 原始 Token。
            </p>
          </template>
        </template>
      </div>
      <template #footer>
        <button type="button" class="btn" @click="analysisTarget = null">关闭</button>
      </template>
    </AppDialog>

    <AppDialog :open="limitOpen" title="设置限额到期时间" width="520px" @close="limitOpen = false">
      <div class="stack">
        <p class="small muted">
          方案：<strong>{{ limitTarget?.name }}</strong
          >（{{ limitTarget?.suffix }}）
        </p>
        <p v-if="limitTarget?.rateLimit" class="small muted">
          当前状态：限额中 · {{ formatResume(limitTarget.rateLimit.resumeAt) }}恢复
          <span v-if="limitTarget.rateLimit.source === 'manual'" class="badge badge-plain">
            手动
          </span>
        </p>
        <label class="field">
          <span>到期时间（北京时间）</span>
          <input v-model="limitUntil" type="datetime-local" class="input" />
        </label>
        <p class="small muted">
          到期后该方案的限流状态自动恢复；留空保存表示清除手动到期时间。默认 now + 15 分钟。
        </p>
        <p v-if="limitError" class="notice notice-bad">{{ limitError }}</p>
      </div>
      <template #footer>
        <button type="button" class="btn btn-ghost" :disabled="limitBusy" @click="clearLimitOverride">
          清空限额
        </button>
        <span class="grow" />
        <button type="button" class="btn" @click="limitOpen = false">取消</button>
        <button
          type="button"
          class="btn btn-primary"
          :disabled="limitBusy"
          @click="submitLimitOverride"
        >
          {{ limitBusy ? '保存中…' : '保存' }}
        </button>
      </template>
    </AppDialog>
  </div>
</template>

<style scoped>
.ws {
  gap: 16px;
}

.ws .card {
  min-width: 0;
}

.ws .card-head {
  flex-wrap: wrap;
}

.card-tools .seg button {
  white-space: nowrap;
}

.profile-grid {
  align-items: stretch;
}

.profile-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.profile-card-head {
  align-items: flex-start;
  gap: 8px;
}

.profile-name {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
}

.profile-suffix {
  margin: 2px 0 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-meta {
  margin: 0;
}

.profile-card .bar-track {
  margin-top: auto;
}

.grid-empty {
  grid-column: 1 / -1;
}

.proto-row td {
  background: var(--surface-subtle);
  font-weight: 600;
  padding-top: 6px;
  padding-bottom: 6px;
}

.profile-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.status-cell {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}

.upstream-cell {
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.status-table {
  min-width: 980px;
}

.table-actions {
  display: flex;
  gap: 4px;
  white-space: nowrap;
}

.ops-disabled {
  display: inline-flex;
}

.ops-disabled .btn:disabled {
  cursor: not-allowed;
}

.analysis-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.bar-track {
  display: block;
  height: 6px;
  border-radius: 3px;
  background: var(--border);
  overflow: hidden;
}

.bar-fill {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: var(--accent);
}

.mono-sm {
  font-family: var(--font-mono);
  font-size: 12px;
}

@media (max-width: 1024px) {
  .status-table {
    min-width: 860px;
  }
}
</style>
