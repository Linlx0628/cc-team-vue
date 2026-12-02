<template>
  <section class="section">
    <article class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">筛选条件</h2>
          <p class="card-hint">按协议 / 方案 / 日期范围查看趋势、模型与客户端分布</p>
        </div>
      </header>
      <div class="af-grid">
        <div class="af-field">
          <span class="af-label">协议</span>
          <div class="seg af-seg" role="group" aria-label="协议筛选">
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
        <label class="af-field">
          <span class="af-label">方案</span>
          <select v-model="filters.profile" class="select">
            <option value="">全部方案</option>
            <option
              v-for="profile in usage?.availableProfiles ?? []"
              :key="profile.suffix"
              :value="profile.suffix"
            >
              {{ profile.name }}（{{ profile.suffix }}）
            </option>
          </select>
        </label>
        <label class="af-field">
          <span class="af-label">开始日期</span>
          <input v-model="filters.start" class="input af-date" type="date" />
        </label>
        <label class="af-field">
          <span class="af-label">结束日期</span>
          <input v-model="filters.end" class="input af-date" type="date" />
        </label>
        <div class="af-field">
          <span class="af-label">快捷区间</span>
          <div class="preset-row" role="group" aria-label="日期预设">
            <button
              v-for="preset in presets"
              :key="preset.label"
              class="btn btn-ghost btn-xs"
              type="button"
              :class="{ 'is-active': preset.active }"
              @click="applyPreset(preset)"
            >
              {{ preset.label }}
            </button>
          </div>
        </div>
        <div class="af-actions">
          <button class="btn btn-ghost btn-sm" :disabled="!hasFilter" @click="reset">
            重置筛选
          </button>
        </div>
      </div>
    </article>

    <div class="grid-2">
      <article class="card chart-card">
        <header class="card-head">
          <div>
            <h2 class="card-title">Token 与点数趋势</h2>
            <p class="card-hint">{{ usage?.usageRange?.label ?? '近 30 天' }}</p>
          </div>
        </header>
        <div class="chart-empty">
          <ChartCanvas
            v-if="trendData && hasTrendData"
            type="bar"
            :data="trendData"
            :options="trendOptions"
            height="240px"
            aria-label="Token 与点数趋势"
          />
          <EmptyState v-else text="暂无趋势数据" hint="调整筛选条件或等待数据累积" />
        </div>
        <div v-if="trendData" class="chart-legend">
          <span><i class="legend-dot" />Token</span>
          <span v-if="trendData.datasets.some((dataset) => dataset.yAxisID === 'y1')">
            <i class="legend-dot legend-points" />点数
          </span>
        </div>
      </article>
      <article class="card chart-card">
        <header class="card-head">
          <div>
            <h2 class="card-title">24 小时用量</h2>
            <p class="card-hint">15 分钟粒度 · 最近有数据的一天</p>
          </div>
        </header>
        <div class="chart-empty">
          <ChartCanvas
            v-if="hourlyData"
            type="bar"
            :data="hourlyData"
            :options="hourlyOptions"
            height="240px"
            aria-label="24 小时用量"
          />
          <EmptyState v-else text="暂无小时数据" hint="小时明细仅保留最近 7 天" />
        </div>
        <div v-if="hourlyData" class="chart-legend">
          <span><i class="legend-dot" />Token</span>
          <span><i class="legend-dot legend-points" />请求数</span>
        </div>
      </article>
    </div>

    <article class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">模型与缓存</h2>
          <p class="card-hint">按方案 + 模型聚合，倍率为生效倍率，计权为计入配额的 Token 数</p>
        </div>
        <span v-if="pointsMode" class="badge badge-info">点数模式</span>
      </header>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>方案</th>
              <th>模型</th>
              <th class="num">请求</th>
              <th class="num">Token</th>
              <th class="num">缓存读</th>
              <th class="num">缓存写</th>
              <th class="num">倍率</th>
              <th class="num">计权</th>
              <th v-if="pointsMode" class="num">点数</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in modelStatRows" :key="`${row.profile}:${row.model}`">
              <td>
                <strong>{{ row.profileName || row.profile || '—' }}</strong>
                <span v-if="row.inPeak" class="badge badge-warn">高峰</span>
              </td>
              <td class="mono">
                {{ row.model }}
                <span v-if="row.protocol" class="muted small"> · {{ row.protocol }}</span>
              </td>
              <td class="num">{{ fmtNum(row.requests) }}</td>
              <td class="num">{{ fmtTokens(row.total) }}</td>
              <td class="num">{{ fmtTokens(row.cacheRead) }}</td>
              <td class="num">{{ fmtTokens(row.cacheWrite) }}</td>
              <td class="num">{{ fmtMultiplier(row.rate) }}</td>
              <td class="num">{{ fmtTokens(row.weighted) }}</td>
              <td v-if="pointsMode" class="num">{{ fmtPoints(row.points) }}</td>
            </tr>
            <tr v-if="modelStatRows.length === 0">
              <td :colspan="pointsMode ? 9 : 8" class="table-empty">暂无</td>
            </tr>
          </tbody>
        </table>
      </div>
    </article>

    <div class="grid-2">
      <article class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">方案用量</h2>
            <p class="card-hint">区间与今日分列统计</p>
          </div>
        </header>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>方案</th>
                <th class="num">请求</th>
                <th class="num">Token</th>
                <th v-if="pointsMode" class="num">点数</th>
                <th class="num">今日请求</th>
                <th class="num">今日 Token</th>
                <th v-if="pointsMode" class="num">今日点数</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in profileStatRows" :key="row.suffix">
                <td>
                  <strong>{{ row.name }}</strong>
                  <span class="muted small mono">{{ row.suffix }}</span>
                </td>
                <td class="num">{{ fmtNum(row.requests) }}</td>
                <td class="num">{{ fmtTokens(row.tokens) }}</td>
                <td v-if="pointsMode" class="num">{{ fmtPoints(row.points) }}</td>
                <td class="num">{{ fmtNum(row.todayRequests) }}</td>
                <td class="num">{{ fmtTokens(row.todayTokens) }}</td>
                <td v-if="pointsMode" class="num">{{ fmtPoints(row.todayPoints) }}</td>
              </tr>
              <tr v-if="profileStatRows.length === 0">
                <td :colspan="pointsMode ? 7 : 5" class="table-empty">暂无</td>
              </tr>
            </tbody>
          </table>
        </div>
      </article>
      <article class="card">
        <header class="card-head"><h2 class="card-title">客户端分布</h2></header>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>客户端</th>
                <th class="num">请求</th>
                <th class="num">Token</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="[client, row] in clientRows" :key="client">
                <td>{{ clientLabel(client) }}</td>
                <td class="num">{{ fmtNum(row.requests) }}</td>
                <td class="num">{{ fmtTokens(row.total) }}</td>
              </tr>
              <tr v-if="clientRows.length === 0">
                <td colspan="3" class="table-empty">暂无</td>
              </tr>
            </tbody>
          </table>
        </div>
      </article>
    </div>

    <p v-if="loading" class="muted small">正在刷新筛选结果…</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import type { MyModelStat, MyUsageResponse } from '@/api/types'
import { clientLabel, fmtMultiplier, fmtNum, fmtPoints } from '@/utils/format'
import { QUARTER_HOUR_LABELS, todayBJ, weekStart } from '@/utils/time'
import type { AnalysisFilters } from '../helpers'
import { fmtTokens } from '../helpers'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import EmptyState from '@/components/ui/EmptyState.vue'

const props = defineProps<{
  usage?: MyUsageResponse
  filters: AnalysisFilters
  loading?: boolean
}>()

const protocolOptions = [
  { value: '', label: '全部' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'responses', label: 'OpenAI' },
]
const hasFilter = computed(() =>
  Boolean(
    props.filters.start || props.filters.end || props.filters.profile || props.filters.protocol,
  ),
)

const trendData = computed(() => {
  const trend = props.usage?.trend ?? {}
  const keys = Object.keys(trend).sort()
  if (keys.length === 0) return null
  const points = keys.some((key) => typeof trend[key]?.points === 'number')
  return {
    labels: keys.map((key) => key.slice(5)),
    datasets: [
      {
        type: 'bar' as const,
        label: 'Token',
        data: keys.map((key) => trend[key]?.total ?? 0),
        backgroundColor: '#2f6e50',
        borderRadius: 3,
        maxBarThickness: 16,
      },
      ...(points
        ? [
            {
              type: 'line' as const,
              label: '点数',
              data: keys.map((key) => trend[key]?.points ?? 0),
              borderColor: '#c2604f',
              backgroundColor: '#c2604f',
              borderWidth: 2,
              pointRadius: 0,
              tension: 0.3,
              yAxisID: 'y1',
            },
          ]
        : []),
    ],
  }
})

const hasTrendData = computed(() => {
  const trend = props.usage?.trend ?? {}
  return Object.values(trend).some((row) => (row?.total ?? 0) > 0 || (row?.points ?? 0) > 0)
})

const hourlyData = computed(() => {
  const hourly = props.usage?.hourly ?? {}
  const slots = QUARTER_HOUR_LABELS.filter((slot) => slot in hourly)
  if (slots.length === 0) return null
  return {
    labels: slots,
    datasets: [
      {
        label: 'Token',
        data: slots.map(
          (slot) => (hourly[slot]?.inputTokens ?? 0) + (hourly[slot]?.outputTokens ?? 0),
        ),
        backgroundColor: '#4a6fa5',
        borderRadius: 3,
        maxBarThickness: 10,
        yAxisID: 'y',
      },
      {
        type: 'line' as const,
        label: '请求数',
        data: slots.map((slot) => hourly[slot]?.requests ?? 0),
        borderColor: '#c2604f',
        backgroundColor: '#c2604f',
        borderWidth: 2,
        pointRadius: 0,
        tension: 0.3,
        yAxisID: 'y1',
      },
    ],
  }
})

const trendOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: {
    x: { grid: { display: false } },
    y: {
      beginAtZero: true,
      position: 'left' as const,
      ticks: { callback: (value: string | number) => fmtTokens(Number(value)) },
    },
    ...(trendData.value?.datasets.some((dataset) => dataset.yAxisID === 'y1')
      ? {
          y1: {
            beginAtZero: true,
            position: 'right' as const,
            grid: { display: false },
            ticks: { callback: (value: string | number) => fmtNum(Number(value)) },
          },
        }
      : {}),
  },
}))

const hourlyOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: {
    x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } },
    y: {
      beginAtZero: true,
      ticks: { callback: (value: string | number) => fmtTokens(Number(value)) },
    },
    y1: {
      beginAtZero: true,
      position: 'right',
      grid: { display: false },
      ticks: { callback: (value: string | number) => fmtNum(Number(value)) },
    },
  },
}

const pointsMode = computed(() => Boolean(props.usage?.points?.enabled))

/** 旧版模型表：优先用后端 modelRows（含缓存/倍率/点数），缺失时退回 models。 */
const modelStatRows = computed<MyModelStat[]>(() => {
  const rows = props.usage?.modelRows
  if (rows && rows.length > 0) return rows.slice(0, 12)
  return Object.entries(props.usage?.models ?? {})
    .slice(0, 12)
    .map(([model, row]) => ({
      profile: row.profile ?? '',
      profileName: row.profile ?? '',
      model,
      protocol: undefined,
      requests: row.requests,
      inputTokens: 0,
      outputTokens: 0,
      cacheRead: 0,
      cacheWrite: 0,
      total: row.total,
      weighted: row.weighted ?? 0,
      billingWeightedTokens: row.billingWeighted ?? 0,
      points: 0,
      rate: row.rate ?? 1,
    }))
})

interface ProfileStatRow {
  suffix: string
  name: string
  requests: number
  tokens: number
  points: number
  todayRequests: number
  todayTokens: number
  todayPoints: number
}

const profileStatRows = computed<ProfileStatRow[]>(() =>
  Object.entries(props.usage?.profileStats ?? {})
    .map(([suffix, row]) => ({
      suffix,
      name: profileName(suffix),
      requests: row.requests,
      tokens: row.tokens ?? row.requests,
      points: row.points,
      todayRequests: row.todayRequests ?? 0,
      todayTokens: row.todayTokens ?? 0,
      todayPoints: row.todayPoints ?? 0,
    }))
    .sort((a, b) => b.points - a.points || b.tokens - a.tokens)
    .slice(0, 12),
)
const clientRows = computed(() => Object.entries(props.usage?.clients ?? {}).slice(0, 10))

function profileName(suffix: string): string {
  return (
    props.usage?.availableProfiles?.find((profile) => profile.suffix === suffix)?.name ?? suffix
  )
}

function reset(): void {
  props.filters.start = ''
  props.filters.end = ''
  props.filters.profile = ''
  props.filters.protocol = ''
}

const presets = computed(() => {
  const today = todayBJ()
  const monthStart = `${today.slice(0, 7)}-01`
  const yearStart = `${today.slice(0, 4)}-01-01`
  const week = weekStart(today)
  const items = [
    { label: '今日', start: today, end: today },
    { label: '本周', start: week, end: today },
    { label: '本月', start: monthStart, end: today },
    { label: '今年', start: yearStart, end: today },
  ]
  return items.map((item) => ({
    ...item,
    active: props.filters.start === item.start && props.filters.end === item.end,
  }))
})

function applyPreset(preset: { start: string; end: string }): void {
  props.filters.start = preset.start
  props.filters.end = preset.end
}
</script>

<style scoped>
.af-grid {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 14px 18px;
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px dashed var(--border);
}
.af-field {
  display: flex;
  flex: 0 1 220px;
  max-width: 280px;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.af-label {
  font-size: 11.5px;
  color: var(--dim);
  line-height: 1.2;
}
.af-field .input,
.af-field .select {
  width: 100%;
  height: 34px;
}
.af-date {
  width: 100%;
}
.af-seg {
  display: inline-flex;
  height: 34px;
}
.af-seg .seg-item {
  flex: 1;
  padding: 0 10px;
}
.af-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  min-width: 0;
  margin-left: auto;
}
.preset-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: nowrap;
}
.preset-row .btn.is-active {
  background: var(--accent-soft);
  border-color: var(--accent-soft);
  color: var(--accent);
  font-weight: 600;
}
.chart-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.chart-card .chart-box {
  flex: 1;
}
.chart-empty {
  display: flex;
  flex-direction: column;
  justify-content: center;
  height: 240px;
}
.chart-legend {
  display: flex;
  align-items: center;
  gap: 14px;
  padding-top: 10px;
  color: var(--dim);
  font-size: 11.5px;
}
.chart-legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.legend-dot {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  background: #2f6e50;
}
.legend-points {
  background: #c2604f;
}
@media (max-width: 760px) {
  .af-field {
    flex: 1 1 100%;
    max-width: none;
  }
  .af-actions {
    margin-left: 0;
    justify-content: flex-start;
  }
}

.preset-row {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.preset-row .btn.is-active {
  background: var(--bg-strong, #e8e6df);
  color: var(--ink);
}
</style>
