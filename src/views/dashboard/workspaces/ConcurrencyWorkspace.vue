<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import type { ChartData, TooltipItem } from 'chart.js'
import { computed, ref, watch } from 'vue'

import { getConcurrency } from '@/api/endpoints'
import type { ConcurrencyPoint, ConcurrencyResponse } from '@/api/types'
import { usePageVisible } from '@/app/usePageVisible'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { fmtNum } from '@/utils/format'
import { bjClock, fmtBJ } from '@/utils/time'

defineOptions({ name: 'ConcurrencyWorkspace' })

const props = defineProps<{ refreshTick: number }>()

const { pageVisible } = usePageVisible()

interface WindowOption {
  value: string
  label: string
}

/**
 * 粒度声明。`available` 是秒级的唯一开关：当前 cc-team-go 的
 * internal/admin/misc_routes.go 会把 granularity=second 强制成 minute、桶固定 60s，
 * 因此秒级在 UI 上不可选。后端接通秒级桶后，只要把 available 改成 true，
 * 下面的窗口裁剪、bucket 文案、横轴秒标签与 5 秒轮询都会自动生效。
 */
interface GranularityOption {
  value: 'second' | 'minute'
  label: string
  bucketSeconds: number
  retention: string
  windows: WindowOption[]
  available: boolean
}

const GRANULARITY_OPTIONS: GranularityOption[] = [
  {
    value: 'second',
    label: '秒级',
    bucketSeconds: 1,
    retention: '保留最近 6 小时',
    windows: [
      { value: '5m', label: '近 5 分钟' },
      { value: '30m', label: '近 30 分钟' },
      { value: '2h', label: '近 2 小时' },
    ],
    available: false,
  },
  {
    value: 'minute',
    label: '分钟级',
    bucketSeconds: 60,
    retention: '保留最近 30 天',
    windows: [
      { value: '30m', label: '近 30 分钟' },
      { value: '2h', label: '近 2 小时' },
      { value: 'today', label: '今日' },
      { value: '7d', label: '近 7 天' },
      { value: '30d', label: '近 30 天' },
    ],
    available: true,
  },
]

const AVAILABLE_GRANULARITIES = GRANULARITY_OPTIONS.filter((item) => item.available)
const DEFAULT_GRANULARITY = AVAILABLE_GRANULARITIES[0]?.value ?? 'minute'

const granularity = ref<'second' | 'minute'>(DEFAULT_GRANULARITY)
const window = ref('30m')

const currentGranularity = computed<GranularityOption>(
  () =>
    GRANULARITY_OPTIONS.find((item) => item.value === granularity.value) ?? GRANULARITY_OPTIONS[0],
)
const windowOptions = computed(() => currentGranularity.value.windows)

// 切粒度时把不属于新粒度的窗口回落到该粒度第一个合法值（旧版 concRangeOptions 同逻辑）。
watch(currentGranularity, () => {
  if (!windowOptions.value.some((item) => item.value === window.value)) {
    window.value = windowOptions.value[0]?.value ?? '30m'
  }
})

const query = useQuery({
  queryKey: computed(() => ['concurrency', props.refreshTick, granularity.value, window.value]),
  queryFn: () => getConcurrency(granularity.value, window.value),
  refetchInterval: computed(() => {
    if (!pageVisible.value) return false
    // 秒级 5s、分钟级 30s；秒级未开放时上面默认值不会落到 5s 分支。
    return currentGranularity.value.bucketSeconds <= 5 ? 5_000 : 30_000
  }),
})

const data = computed<ConcurrencyResponse | undefined>(() => query.data.value)
const points = computed<ConcurrencyPoint[]>(() => data.value?.points ?? [])
const hasData = computed(() => points.value.length > 0)

interface MergedPoint {
  t: string
  activeMs: number
  denomMs: number
  avg: number
  peak: number
  requests: number
}

/**
 * 分块合并（旧版 dashboard.js concDownsample 同口径）：
 * activeMs/denomMs 累加 → avg=activeMs/denomMs；peak 取块内 max；requests 求和。
 * 绝不按 step 抽样，否则会丢掉块内峰值。
 */
function mergePoints(source: ConcurrencyPoint[], max = 900): MergedPoint[] {
  if (source.length <= max) {
    return source.map((point) => ({
      t: point.t,
      activeMs: point.activeMs,
      denomMs: point.denomMs,
      avg: point.avg,
      peak: point.peak,
      requests: point.requests,
    }))
  }
  const step = Math.ceil(source.length / max)
  const merged: MergedPoint[] = []
  for (let index = 0; index < source.length; index += step) {
    const part = source.slice(index, index + step)
    const first = part[0]
    if (!first) continue
    const activeMs = part.reduce((sum, point) => sum + (point.activeMs || 0), 0)
    const denomMs = part.reduce((sum, point) => sum + (point.denomMs || 0), 0)
    merged.push({
      t: first.t,
      activeMs,
      denomMs,
      avg: denomMs > 0 ? activeMs / denomMs : 0,
      peak: Math.max(...part.map((point) => point.peak || 0)),
      requests: part.reduce((sum, point) => sum + (point.requests || 0), 0),
    })
  }
  return merged
}

const chartPoints = computed(() => mergePoints(points.value))

const effectiveBucketSeconds = computed(() => {
  const bucketMs = data.value?.bucketMs ?? currentGranularity.value.bucketSeconds * 1000
  return Math.max(1, Math.round(bucketMs / 1000))
})

const summaryRange = computed(() => {
  const payload = data.value
  if (!payload?.from || !payload?.to) return ''
  return `${fmtBJ(payload.from)} 至 ${fmtBJ(payload.to)} · ${currentGranularity.value.label}`
})

/** 任务要求的主脚注；后端因 >900 点放大 bucketMs 时追加合并说明，避免文案与坐标轴不一致。 */
const aggregationNote = computed(() => {
  const base = `${currentGranularity.value.label} · 按 ${currentGranularity.value.bucketSeconds} 秒聚合，${currentGranularity.value.retention}`
  if (effectiveBucketSeconds.value > currentGranularity.value.bucketSeconds) {
    return `${base}（超过 900 点，图表按 ${effectiveBucketSeconds.value} 秒分块合并展示）`
  }
  return base
})

function pointLabel(t: string): string {
  const base = bjClock(t)
  if (granularity.value === 'second' && effectiveBucketSeconds.value < 60) {
    const millis = new Date(t).getTime()
    if (Number.isFinite(millis)) {
      const seconds = String(new Date(millis + 8 * 3_600_000).getUTCSeconds()).padStart(2, '0')
      return `${base}:${seconds}`
    }
  }
  return base
}

const chart = computed<{ data: ChartData; options: Record<string, unknown> }>(() => {
  const rows = chartPoints.value
  return {
    data: {
      labels: rows.map((point) => pointLabel(point.t)),
      datasets: [
        {
          label: '平均并发',
          data: rows.map((point) => Number(point.avg) || 0),
          borderColor: '#2f6e50',
          backgroundColor: 'rgba(47,110,80,.12)',
          fill: true,
          tension: 0.25,
          pointRadius: 0,
          borderWidth: 2,
        },
        {
          label: '峰值并发',
          data: rows.map((point) => point.peak || 0),
          borderColor: '#c2604f',
          backgroundColor: 'transparent',
          borderDash: [4, 3],
          fill: false,
          tension: 0.15,
          pointRadius: 0,
          borderWidth: 1.5,
        },
      ],
    } as ChartData,
    options: {
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: true,
          position: 'bottom',
          labels: { boxWidth: 16, font: { size: 10 } },
        },
        tooltip: {
          callbacks: {
            title: (items: TooltipItem<'line'>[]) => items[0]?.label ?? '',
            label: (context: TooltipItem<'line'>) =>
              context.datasetIndex === 0
                ? `平均并发: ${Number(context.raw).toFixed(2)}`
                : `峰值并发: ${fmtNum(context.raw)}`,
            afterBody: (items: TooltipItem<'line'>[]) => {
              const point = rows[items[0]?.dataIndex ?? -1]
              if (!point) return []
              return [
                `请求数: ${fmtNum(point.requests)}`,
                `聚合窗口: ${Math.round((point.denomMs || 0) / 1000)} 秒`,
              ]
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 12, font: { size: 9 } },
        },
        y: {
          beginAtZero: true,
          title: { display: true, text: '在途请求数', font: { size: 10 } },
          ticks: { precision: 0 },
          grid: { color: 'rgba(24,24,22,.08)' },
        },
      },
    },
  }
})

const summary = computed(() => data.value?.summary)
const averageText = computed(() => (Number(summary.value?.avg) || 0).toFixed(2))

/** Top8 用原始点（不做分块合并），与旧版一致按 peak、avg 双键降序。 */
const topPeaks = computed(() =>
  points.value
    .slice()
    .sort((a, b) => b.peak - a.peak || b.avg - a.avg)
    .slice(0, 8),
)
</script>

<template>
  <section class="stack">
    <header class="row-between">
      <div>
        <h2>并发监控</h2>
        <p class="card-sub">按聚合窗口统计 · 超过 900 点分块合并，不丢弃峰值 · 每 30 秒刷新</p>
      </div>
      <div class="row" style="gap: 8px">
        <div v-if="AVAILABLE_GRANULARITIES.length > 1" class="seg" aria-label="聚合粒度">
          <button
            v-for="option in AVAILABLE_GRANULARITIES"
            :key="option.value"
            type="button"
            :class="{ on: granularity === option.value }"
            @click="granularity = option.value"
          >
            {{ option.label }}
          </button>
        </div>
        <span v-else class="badge" title="秒级桶后端尚未接入，当前仅提供分钟级">
          {{ currentGranularity.label }}
        </span>
        <select v-model="window" class="input" aria-label="时间窗口">
          <option v-for="option in windowOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </div>
    </header>

    <div v-if="query.isPending.value" class="skeleton" style="height: 360px" />
    <div v-else-if="query.error.value" class="notice bad">
      并发数据加载失败：{{ query.error.value.message }}
      <button class="btn btn-sm" type="button" style="margin-left: 8px" @click="query.refetch()">
        重试
      </button>
    </div>
    <template v-else>
      <section class="metrics" id="concCards">
        <MetricCard
          label="当前并发"
          :value="fmtNum(data?.current ?? 0)"
          title="最新聚合桶的峰值（接口 current 字段）"
        />
        <MetricCard
          label="平均并发"
          :value="averageText"
          title="窗口内所有在途请求的持续时长 ÷ 窗口时长"
        />
        <MetricCard
          label="峰值并发"
          :value="fmtNum(summary?.peak ?? 0)"
          title="同一时刻的最大在途请求数"
        />
        <MetricCard
          label="窗口请求"
          :value="fmtNum(summary?.requests ?? 0)"
          title="窗口内开始的请求数"
        />
      </section>

      <section class="card">
        <header>
          <h2>在途并发曲线</h2>
          <p class="card-sub">平均并发填充线 · 峰值并发为 #c2604f 虚线（[4,3]）</p>
        </header>
        <p v-if="summaryRange" id="concSummary" class="small muted" style="margin: 0 0 8px">
          {{ summaryRange }}
        </p>
        <ChartCanvas
          v-if="hasData"
          type="line"
          :data="chart.data"
          :options="chart.options"
          height="320px"
          aria-label="并发监控曲线"
        />
        <EmptyState v-else text="该窗口无并发数据" />
        <p id="concNote" class="small muted" style="margin: 8px 0 0">
          {{ aggregationNote }}
        </p>
        <p class="small muted" style="margin: 2px 0 0">
          请求数 = 窗口内开始的请求数；聚合窗口 =
          平均并发计算所用的时间分母；秒级桶后端未接入，故不提供秒级选项。
        </p>
      </section>

      <section class="card">
        <header>
          <h2>峰值 Top 8</h2>
          <p class="card-sub">按峰值降序，峰值相同再按平均并发降序</p>
        </header>
        <div class="table-wrap">
          <table id="concTopTable" class="table">
            <thead>
              <tr>
                <th>时间</th>
                <th class="num">峰值</th>
                <th class="num">平均</th>
                <th class="num">请求数</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="point in topPeaks" :key="`${point.t}-${point.peak}`">
                <td class="mono-sm">{{ pointLabel(point.t) }}</td>
                <td class="num mono-sm">{{ fmtNum(point.peak) }}</td>
                <td class="num mono-sm">{{ (Number(point.avg) || 0).toFixed(2) }}</td>
                <td class="num mono-sm">{{ fmtNum(point.requests) }}</td>
              </tr>
              <tr v-if="topPeaks.length === 0">
                <td colspan="4" class="small muted">该窗口无并发数据</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </section>
</template>
