<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import type { ChartData, ChartOptions, TooltipItem } from 'chart.js'
import { computed, ref } from 'vue'

import { getStats } from '@/api/endpoints'
import type { StatsPayload } from '@/api/types'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { fmtAxis, fmtBytes, fmtCompact, fmtNum, totalTokens } from '@/utils/format'
import { todayBJ } from '@/utils/time'

import {
  type DashboardFilters,
  type NamedValue,
  COLORS,
  clientDistribution,
  dateInRange,
  hourModelSeries,
  hourSeries,
  modelDistribution,
  profileSeries,
  summaryCards,
  trendChart,
  userDistribution,
} from '../helpers'

defineOptions({ name: 'OverviewWorkspace' })

const props = defineProps<{
  stats?: StatsPayload
  filters: DashboardFilters
  effectiveFilters?: DashboardFilters
  refreshTick: number
  generatedAt?: string
  'export-jobs'?: unknown
}>()

type ModelDim = 'model' | 'profile' | 'modelProfile'

const modelDim = ref<ModelDim>('model')
const pieDim = ref<'user' | 'client'>('user')

const cards = computed(() => summaryCards(props.stats, props.effectiveFilters ?? props.filters))

function shiftDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d) + days * 86_400_000)
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
}

const hasCustomRange = computed(() => Boolean(props.filters.start || props.filters.end))

/** KPI 用当前窗口；趋势单独固定近 3 个月，有日期则按日期。 */
const trendFilters = computed<DashboardFilters>(() => {
  const today = todayBJ()
  return hasCustomRange.value
    ? { ...props.filters, period: 'day' }
    : { ...props.filters, start: shiftDays(today, -89), end: today, period: 'day' }
})

/** 方案请求趋势：近 1 个月，有日期则按日期。 */
const schemeFilters = computed<DashboardFilters>(() => {
  const today = todayBJ()
  return hasCustomRange.value
    ? { ...props.filters, period: 'day' }
    : { ...props.filters, start: shiftDays(today, -29), end: today, period: 'day' }
})

/** 用户/模型分布：默认当天，填了日期就按日期范围。 */
const distributionFilters = computed<DashboardFilters>(() => {
  const today = todayBJ()
  return hasCustomRange.value
    ? { ...props.filters, period: 'day' }
    : { ...props.filters, start: today, end: today, period: 'day' }
})

const trendWindowLabel = computed(() =>
  hasCustomRange.value ? '所选日期范围' : '近 3 个月（每日）',
)
const schemeWindowLabel = computed(() =>
  hasCustomRange.value ? '所选日期范围' : '近 1 个月（每日）',
)
const distributionWindowLabel = computed(() =>
  hasCustomRange.value ? '所选日期范围' : '今日（默认）',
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

const trend = computed(() => {
  const chart = trendChart(props.stats, trendFilters.value)
  return { ...chart, options: withReadableXAxis(chart.options) }
})
const profiles = computed(() => {
  const chart = profileSeries(props.stats, schemeFilters.value)
  return { ...chart, options: withReadableXAxis(chart.options) }
})
const pieItems = computed(() =>
  pieDim.value === 'client'
    ? clientDistribution(props.stats, distributionFilters.value)
    : userDistribution(props.stats, distributionFilters.value),
)
const clients = computed(() => clientDistribution(props.stats, distributionFilters.value).slice(0, 8))

/** 24h 两图固定单日：不填日期默认今天；跨日或单边日期不统计。 */
const singleDay = computed<string | null>(() => {
  const { start, end } = props.filters
  if (start && end) return start === end ? start : null
  if (start || end) return null
  return todayBJ()
})

const hourFilters = computed<DashboardFilters>(() =>
  singleDay.value
    ? { ...props.filters, start: singleDay.value, end: singleDay.value }
    : props.filters,
)
const hours = computed(() => hourSeries(props.stats, hourFilters.value))
const hourModels = computed(() => hourModelSeries(props.stats, hourFilters.value))
const hourEmptyReason = '仅统计单日：不填日期默认今天；填写时开始/结束需为同一天'

const pieBasis = computed(() => {
  if (props.filters.metric === 'requests') return '请求数'
  return pieDim.value === 'client' ? 'Token（输入+输出，不含缓存）' : '总 Token（含缓存）'
})
const pieUnit = computed(() => (props.filters.metric === 'requests' ? '次请求' : pieBasis.value))
const trendBasis = computed(() =>
  props.filters.metric === 'requests' ? '请求数' : '总 Token（含缓存）',
)
const profileBasis = computed(() =>
  props.filters.metric === 'requests' ? '请求数' : '总 Token（含缓存）',
)
const modelBasis = computed(() =>
  props.filters.metric === 'requests' ? '请求数' : 'Token（输入+输出，不含缓存）',
)
const modelUnit = computed(() =>
  props.filters.metric === 'requests' ? '次请求' : 'Token（输入+输出，不含缓存）',
)

/**
 * 方案 / 模型×方案维度不在 /api/stats?section=overview 的载荷里，必须按需单独拉
 * profile-daily-models；与旧版 setModelDim 的取舍一致，只在切到这两个视图时请求。
 */
const profileQuery = useQuery({
  queryKey: computed(() => [
    'overview-profile-daily-models',
    props.filters.protocol,
    props.filters.profile,
    distributionFilters.value.start,
    distributionFilters.value.end,
    props.refreshTick,
  ]),
  queryFn: () =>
    getStats({
      section: 'profile-daily-models',
      protocol: props.filters.protocol === 'all' ? undefined : props.filters.protocol,
      profile: props.filters.profile === 'all' ? undefined : props.filters.profile,
      start: distributionFilters.value.start || undefined,
      end: distributionFilters.value.end || undefined,
    }),
  enabled: computed(() => modelDim.value !== 'model'),
  refetchInterval: 30_000,
  retry: 1,
})

interface ModelBar {
  key: string
  label: string
  axisLabel: string | string[]
  tooltip: string
  colorKey: string
  model?: string
  value: number
  requests: number
}

interface ModelBucket {
  model: string
  suffix: string
  profileName: string
  requests: number
  tokens: number
}

const modelBars = computed<ModelBar[]>(() => {
  if (modelDim.value === 'model') {
    return modelDistribution(props.stats, distributionFilters.value, 'model').map((item) => ({
      key: item.key,
      label: item.label,
      axisLabel: shortAxis(item.label),
      tooltip: item.label,
      colorKey: item.label,
      value: item.value,
      requests: Number(item.meta?.requests ?? 0),
    }))
  }

  const payload = profileQuery.data.value
  if (!payload) return []
  const names = new Map((payload.profiles ?? []).map((profile) => [profile.suffix, profile.name]))
  const buckets = new Map<string, ModelBucket>()
  for (const [suffix, perDate] of Object.entries(payload.profileDailyModels ?? {})) {
    if (props.filters.profile !== 'all' && suffix !== props.filters.profile) continue
    for (const [date, perModel] of Object.entries(perDate)) {
      if (!dateInRange(date, distributionFilters.value)) continue
      const profileName = names.get(suffix) ?? suffix
      for (const [model, row] of Object.entries(perModel)) {
        const bucketKey = modelDim.value === 'profile' ? `p:${suffix}` : `m:${model}\u0000${suffix}`
        let bucket = buckets.get(bucketKey)
        if (!bucket) {
          bucket = { model, suffix, profileName, requests: 0, tokens: 0 }
          buckets.set(bucketKey, bucket)
        }
        bucket.requests += Number(row.requests) || 0
        bucket.tokens += Number(row.inputTokens) + Number(row.outputTokens)
      }
    }
  }

  return [...buckets.entries()]
    .map(([key, bucket]) => {
      const value = props.filters.metric === 'requests' ? bucket.requests : bucket.tokens
      const isProfile = modelDim.value === 'profile'
      return {
        key,
        label: isProfile ? bucket.profileName : bucket.model,
        axisLabel: isProfile
          ? shortAxis(bucket.profileName)
          : [shortAxis(bucket.model, 28), `(${shortAxis(bucket.profileName, 20)})`],
        tooltip: isProfile ? bucket.profileName : `${bucket.model}（${bucket.profileName}）`,
        // 按模型×方案时同模型共用一色；按方案时同一方案共用一色。
        colorKey: isProfile ? bucket.suffix : bucket.model,
        model: bucket.model,
        value,
        requests: bucket.requests,
      }
    })
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)
})

function shortAxis(value: string, max = 26): string {
  const text = String(value ?? '').trim()
  if (text.length <= max) return text
  return `${text.slice(0, max - 1)}…`
}

interface BarItem extends NamedValue {
  axisLabel?: string | string[]
}

interface BarChartConfig {
  axisWidthPx?: number
  colors?: string[]
  tooltipTitle?: (index: number) => string
}

/** 横向柱图：完整名称留给 tooltip，轴标签按需截断 / 两行（旧版 fitAxisLines 同目的）。 */
function barChart(
  items: BarItem[],
  unit: string,
  config: BarChartConfig = {},
): { data: ChartData; options: Record<string, unknown> } {
  const colors = config.colors ?? items.map((_, index) => `${COLORS[index % COLORS.length]}cc`)
  const axisWidth = config.axisWidthPx
  const titleFor = config.tooltipTitle
  const callbacks: Record<string, unknown> = {
    label: (context: TooltipItem<'bar'>) => `${fmtNum(context.raw)} ${unit}`,
  }
  if (titleFor) {
    callbacks.title = (contexts: TooltipItem<'bar'>[]) => titleFor(contexts[0]?.dataIndex ?? -1)
  }
  return {
    data: {
      labels: items.map((item) => item.label),
      datasets: [
        {
          label: unit,
          data: items.map((item) => item.value),
          backgroundColor: colors,
          borderRadius: 3,
        },
      ],
    } as ChartData,
    options: {
      indexAxis: 'y',
      plugins: { legend: { display: false }, tooltip: { callbacks } },
      scales: {
        x: {
          beginAtZero: true,
          ticks: { callback: (value: unknown) => fmtAxis(Number(value)) },
        },
        y: {
          grid: { display: false },
          ticks: {
            autoSkip: false,
            font: { size: 10 },
            callback(
              this: { getLabelForValue: (value: number) => string },
              value: number | string,
            ) {
              const item = items[Number(value)]
              const axis = item?.axisLabel
              if (axis) return axis
              return this.getLabelForValue(Number(value))
            },
          },
          ...(axisWidth
            ? { afterFit: (scale: { width: number }) => void (scale.width = axisWidth) }
            : {}),
        },
      },
    },
  }
}

const pieChart = computed(() => {
  const items = pieItems.value.slice(0, 12)
  return barChart(items, pieUnit.value, {
    axisWidthPx: 108,
    colors: items.map((_, index) => `${COLORS[index % COLORS.length]}cc`),
  })
})

const pieTitle = computed(() => (pieDim.value === 'client' ? '客户端分布' : '用户分布'))

const modelBarColors = computed(() => {
  const byKey = new Map<string, string>()
  let index = 0
  return modelBars.value.map((bar) => {
    let color = byKey.get(bar.colorKey)
    if (!color) {
      color = COLORS[index % COLORS.length]
      index += 1
      byKey.set(bar.colorKey, color)
    }
    return `${color}cc`
  })
})

const modelDimLabel = computed(() => {
  if (modelDim.value === 'profile') return '方案'
  if (modelDim.value === 'modelProfile') return '模型 × 方案'
  return '模型'
})

const modelCardSub = computed(() => {
  if (modelDim.value === 'modelProfile') {
    return `${distributionWindowLabel.value} · 按模型+方案拆分 · 口径：${modelBasis.value} · 同模型同色（无用户维度）`
  }
  if (modelDim.value === 'profile') {
    return `${distributionWindowLabel.value} · 按方案汇总 · 口径：${modelBasis.value}（无用户维度）`
  }
  return `${distributionWindowLabel.value} · 累加 · 口径：${modelBasis.value} · 按用量降序`
})

// 图表卡固定高度，避免与同排的分布卡高度不齐；行数超出时 Chart.js 会压缩条形。
const modelHeight = computed(() => '320px')

const modelChart = computed(() =>
  barChart(modelBars.value, modelUnit.value, {
    axisWidthPx: modelDim.value === 'modelProfile' ? 160 : 136,
    colors: modelBarColors.value,
    tooltipTitle: (index) => modelBars.value[index]?.tooltip ?? '',
  }),
)

const hasHourData = computed(() =>
  hours.value.rows.some((row) => row.requests > 0 || totalTokens(row) > 0),
)

const hourChart = computed<{ data: ChartData; options: Record<string, unknown> }>(() => ({
  data: {
    labels: hours.value.labels,
    datasets: [
      {
        type: 'line' as const,
        label: '请求数',
        data: hours.value.rows.map((row) => row.requests),
        borderColor: '#2f6e50',
        backgroundColor: 'rgba(47,110,80,.12)',
        fill: true,
        tension: 0.28,
        pointRadius: 0,
        borderWidth: 2,
        yAxisID: 'y',
      },
      {
        type: 'line' as const,
        label: '总 Token（含缓存）',
        data: hours.value.rows.map((row) => totalTokens(row)),
        borderColor: '#181816',
        backgroundColor: 'rgba(24,24,22,.08)',
        fill: true,
        tension: 0.28,
        pointRadius: 0,
        borderWidth: 2,
        yAxisID: 'y1',
      },
    ],
  } as ChartData,
  options: {
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        display: true,
        position: 'bottom',
        labels: { boxWidth: 10, padding: 8, font: { size: 10 } },
      },
      tooltip: {
        callbacks: {
          label: (context: TooltipItem<'line'>) =>
            `${context.dataset.label}: ${fmtNum(context.raw)}`,
        },
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { maxTicksLimit: 12, font: { size: 9 } } },
      y: {
        beginAtZero: true,
        position: 'left',
        title: { display: true, text: '请求数', color: '#2f6e50', font: { size: 10 } },
        ticks: { callback: (value: unknown) => fmtCompact(Number(value)) },
      },
      y1: {
        beginAtZero: true,
        position: 'right',
        grid: { drawOnChartArea: false },
        title: { display: true, text: 'Tokens', color: '#181816', font: { size: 10 } },
        ticks: { callback: (value: unknown) => fmtCompact(Number(value)) },
      },
    },
  },
}))

const todayTop = computed(() =>
  Object.entries(props.stats?.users ?? {})
    .map(([key, user]) => ({
      key,
      name: user.name || key,
      requests: Number(user.totalRequests ?? 0),
    }))
    .sort((a, b) => b.requests - a.requests)
    .slice(0, 8),
)
const topUserMax = computed(() => Math.max(1, ...todayTop.value.map((user) => user.requests)))
const maxClientValue = computed(() => Math.max(1, ...clients.value.map((client) => client.value)))
function percent(value: number, max: number): string {
  return `${Math.max(2, Math.round((value / max) * 100))}%`
}

function datasetSum(dataset: { data: unknown[] }): number {
  return dataset.data.reduce<number>((acc, value) => acc + Number(value ?? 0), 0)
}
const dominantProfile = computed(
  () => [...profiles.value.data.datasets].sort((a, b) => datasetSum(b) - datasetSum(a))[0],
)

function protocolLabel(value: string): string {
  const raw = String(value ?? '')
    .trim()
    .toLowerCase()
  if (raw === 'anthropic') return 'Anthropic'
  if (raw === 'responses' || raw === 'openai') return 'OpenAI'
  return value
}

const metaProfile = computed(() => {
  if (props.filters.profile !== 'all') {
    return (
      props.stats?.profiles?.find((profile) => profile.suffix === props.filters.profile)?.name ??
      props.filters.profile
    )
  }
  const view = props.stats?.profileView
  return view && view !== 'all' ? view : '全部方案'
})
const metaProtocol = computed(() => {
  if (props.filters.protocol !== 'all') return protocolLabel(props.filters.protocol)
  if (props.filters.profile !== 'all') {
    const profile = props.stats?.profiles?.find((item) => item.suffix === props.filters.profile)
    if (profile?.protocol) return protocolLabel(profile.protocol)
  }
  return props.stats?.protocolView ? protocolLabel(props.stats.protocolView) : '全部协议'
})
const metaUpdatedAt = computed(() => props.generatedAt || '—')
</script>

<template>
  <div class="stack ws">
    <div class="overview-meta">
      <span class="badge badge-plain">方案：{{ metaProfile }} · {{ metaProtocol }}</span>
      <span class="badge badge-plain">更新时间：{{ metaUpdatedAt }}（北京时间）</span>
      <span class="badge badge-plain">每 30 秒刷新</span>
    </div>

    <section class="metrics">
      <MetricCard
        label="今日用量"
        :value="`${fmtCompact(cards.todayUsage)} Token`"
        :sub="`${fmtNum(cards.todayRequests)} 次请求 · 总 Token（含缓存）`"
        title="今日（北京时间）输入 + 输出 + 缓存写入 + 缓存命中"
      />
      <MetricCard
        label="今日请求"
        :value="fmtNum(cards.todayRequests)"
        sub="请求数口径，与 Token 缓存无关"
        title="今日（北京时间）开始的请求数"
      />
      <MetricCard
        label="总用量"
        :value="`${fmtCompact(cards.totalUsage)} Token`"
        :sub="`${fmtNum(cards.totalRequests)} 次请求`"
        title="当前筛选窗口累计；Token 含缓存写入与缓存命中"
      />
      <MetricCard
        label="今日错误"
        :value="fmtNum(cards.todayErrors)"
        :tone="cards.todayErrors > 0 ? 'warn' : 'default'"
        sub="北京时间今日错误记录数"
      />
      <MetricCard
        label="总请求"
        :value="fmtNum(cards.totalRequests)"
        :sub="`筛选窗口内 · 活跃用户 ${fmtNum(cards.activeUsers)}`"
        title="当前筛选窗口累计请求数；活跃用户为窗口内 requests > 0 的去重用户数"
      />
      <MetricCard
        label="今日出网"
        :value="fmtBytes(cards.egress.upBytes)"
        :sub="`下行 ${fmtBytes(cards.egress.downBytes)} · 与 Token 缓存无关`"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">Token 用量趋势</h2>
          <p class="card-hint">{{ trendWindowLabel }} · 口径：{{ trendBasis }} · 堆叠视图</p>
        </div>
        <span class="badge">{{ filters.metric === 'requests' ? '请求数' : '含缓存' }}</span>
      </header>
      <ChartCanvas
        type="bar"
        :data="trend.data"
        :options="trend.options"
        height="320px"
        aria-label="Token 用量趋势"
      />
    </section>

    <section class="grid-2">
      <article class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">{{ pieTitle }}</h2>
            <p class="card-hint">{{ distributionWindowLabel }} · 累加 · 口径：{{ pieBasis }}</p>
          </div>
          <div class="card-tools">
            <div class="seg" aria-label="用户分布维度">
              <button type="button" :class="{ on: pieDim === 'user' }" @click="pieDim = 'user'">
                按用户
              </button>
              <button type="button" :class="{ on: pieDim === 'client' }" @click="pieDim = 'client'">
                按客户端
              </button>
            </div>
            <span class="badge">Top {{ Math.min(pieItems.length, 12) }}</span>
          </div>
        </header>
        <ChartCanvas
          v-if="pieItems.length"
          type="bar"
          :data="pieChart.data"
          :options="pieChart.options"
          height="320px"
          :aria-label="pieTitle"
        />
        <EmptyState
          v-else
          :text="pieDim === 'client' ? '当前筛选暂无客户端数据' : '当前筛选暂无用户数据'"
          :hint="
            pieDim === 'client'
              ? '客户端标识来自请求头；确认客户端已上报标识，或放宽时间范围。'
              : '当前筛选窗口没有请求记录；调整日期或用户筛选后重试。'
          "
        />
      </article>

      <article class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">模型请求分布</h2>
            <p class="card-hint">{{ modelCardSub }}</p>
          </div>
          <div class="card-tools">
            <div class="seg" aria-label="模型分布维度">
              <button
                type="button"
                :class="{ on: modelDim === 'model' }"
                @click="modelDim = 'model'"
              >
                按模型
              </button>
              <button
                type="button"
                :class="{ on: modelDim === 'profile' }"
                @click="modelDim = 'profile'"
              >
                按方案
              </button>
              <button
                type="button"
                :class="{ on: modelDim === 'modelProfile' }"
                @click="modelDim = 'modelProfile'"
              >
                按模型+方案
              </button>
            </div>
            <span class="badge">{{ modelDim === 'model' ? '不含缓存' : modelDimLabel }}</span>
          </div>
        </header>
        <div
          v-if="modelDim !== 'model' && profileQuery.isPending.value"
          class="skeleton"
          :style="{ height: modelHeight }"
        />
        <div v-else-if="modelDim !== 'model' && profileQuery.error.value" class="notice notice-bad">
          按方案数据加载失败：{{ profileQuery.error.value.message }}
          <button class="btn btn-sm retry-btn" type="button" @click="profileQuery.refetch()">
            重试
          </button>
        </div>
        <ChartCanvas
          v-else-if="modelBars.length"
          type="bar"
          :data="modelChart.data"
          :options="modelChart.options"
          :height="modelHeight"
          aria-label="模型请求分布"
        />
        <EmptyState
          v-else
          text="当前筛选暂无模型数据"
          hint="窗口内没有可用模型记录；放宽筛选范围，或开启采集后等待首个请求。"
        />
      </article>
    </section>

    <section class="grid-2">
      <article class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">24h 趋势</h2>
            <p class="card-hint">
              {{
                singleDay
                  ? `单日 ${singleDay} · 左轴请求数，右轴总 Token（含缓存）`
                  : hourEmptyReason
              }}
            </p>
          </div>
        </header>
        <template v-if="singleDay">
          <ChartCanvas
            v-if="hasHourData"
            type="line"
            :data="hourChart.data"
            :options="hourChart.options"
            height="320px"
            aria-label="24 小时趋势"
          />
          <EmptyState
            v-else
            text="该日暂无小时数据"
            hint="该日没有写入小时聚合；换一天查看，或确认采集任务仍在运行。"
          />
          <p v-if="hasHourData" class="small muted chart-note">
            仅统计所选单日的 15 分钟槽位；Token 含缓存写入与缓存命中。
          </p>
        </template>
        <div v-else class="notice">{{ hourEmptyReason }}</div>
      </article>

      <article class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">24h 模型使用</h2>
            <p class="card-hint">
              {{
                singleDay
                  ? filters.metric === 'requests'
                    ? '按请求数统计 · Top 6 模型 + 其他'
                    : 'Token 为输入+输出（不含缓存） · Top 6 模型 + 其他'
                  : hourEmptyReason
              }}
            </p>
          </div>
        </header>
        <template v-if="singleDay">
          <ChartCanvas
            v-if="hourModels"
            type="line"
            :data="hourModels.data"
            :options="hourModels.options"
            height="320px"
            aria-label="24 小时模型使用"
          />
          <EmptyState
            v-else
            text="该日暂无模型小时数据"
            hint="该日没有模型维度的小时聚合；换一天查看，或确认采集任务仍在运行。"
          />
        </template>
        <div v-else class="notice">{{ hourEmptyReason }}</div>
      </article>
    </section>

    <section class="grid-2">
      <article class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">方案请求情况</h2>
            <p class="card-hint">
              {{ schemeWindowLabel }} · 口径：{{ profileBasis }} · 堆叠视图，{{
                dominantProfile ? `当前领先：${dominantProfile.label}` : '暂无数据'
              }}
            </p>
          </div>
        </header>
        <ChartCanvas
          v-if="profiles.data.datasets.length"
          type="bar"
          :data="profiles.data"
          :options="profiles.options"
          height="320px"
          aria-label="方案请求情况"
        />
        <EmptyState
          v-else
          text="当前筛选暂无方案数据"
          hint="窗口内没有方案归属记录；确认请求已匹配到方案，或放宽筛选范围。"
        />
      </article>

      <article class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">客户端与用量速览</h2>
            <p class="card-hint">按当前指标排序 · 客户端日表 Token 仅输入+输出（不含缓存）</p>
          </div>
        </header>
        <div class="overview-lists">
          <div>
            <h3 class="small muted">客户端分布</h3>
            <ul v-if="clients.length" class="overview-list">
              <li v-for="client in clients" :key="client.key" class="bar-item">
                <div class="row-between small">
                  <span>{{ client.label }}</span>
                  <span class="mono-sm">{{ fmtCompact(client.value) }}</span>
                </div>
                <div aria-hidden="true" class="bar-track">
                  <span
                    class="bar-fill"
                    :style="{ width: percent(client.value, maxClientValue) }"
                  />
                </div>
              </li>
            </ul>
            <EmptyState
              v-else
              text="当前筛选暂无客户端数据"
              hint="客户端标识来自请求头；确认客户端已上报标识。"
            />
          </div>
          <div>
            <h3 class="small muted">今日用户排行</h3>
            <ul v-if="todayTop.length" class="overview-list">
              <li v-for="user in todayTop" :key="user.key" class="bar-item">
                <div class="row-between small">
                  <span>{{ user.name }}</span>
                  <span class="mono-sm">{{ fmtCompact(user.requests) }} 请求</span>
                </div>
                <div aria-hidden="true" class="bar-track">
                  <span class="bar-fill" :style="{ width: percent(user.requests, topUserMax) }" />
                </div>
              </li>
            </ul>
            <EmptyState
              v-else
              text="今日暂无用户请求"
              hint="今日还没有用户请求；切换到更长周期查看历史。"
            />
          </div>
        </div>
        <div class="divider" />
        <div class="row-between small">
          <span class="muted">模型 Top 3（不含缓存）</span>
          <span>
            <template v-if="modelBars.length">
              <span class="mono-sm">{{
                modelBars
                  .slice(0, 3)
                  .map((m) => `${m.label} (${fmtCompact(m.value)})`)
                  .join(' · ')
              }}</span>
            </template>
            <span v-else class="muted">暂无</span>
          </span>
        </div>
      </article>
    </section>
  </div>
</template>

<style scoped>
.ws {
  gap: 16px;
}

.overview-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: -4px;
}

.ws .card {
  min-width: 0;
}

.ws .card-head {
  flex-wrap: wrap;
}

.card-tools {
  flex-shrink: 0;
}

.card-tools .seg button {
  white-space: nowrap;
}

.retry-btn {
  margin-left: 8px;
}

.chart-note {
  margin: 6px 0 0;
}

.overview-lists {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.overview-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.bar-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.bar-track {
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--surface-subtle);
}

.bar-fill {
  display: block;
  height: 100%;
  background: var(--accent);
}

@media (max-width: 1024px) {
  .overview-lists {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
