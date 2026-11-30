<template>
  <section class="section">
    <article class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">筛选条件</h2>
          <p class="card-hint">按协议 / 方案 / 日期范围查看趋势、模型与客户端分布</p>
        </div>
        <button class="btn btn-ghost btn-sm" :disabled="!hasFilter" @click="reset">清空筛选</button>
      </header>
      <div class="toolbar filters">
        <div class="filter-group">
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
        </div>
        <label class="field inline">
          <span class="toolbar-label">方案</span>
          <select v-model="filters.profile" class="select filter-select">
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
        <label class="field inline">
          <span class="toolbar-label">开始</span>
          <input v-model="filters.start" class="input date-input" type="date" />
        </label>
        <label class="field inline">
          <span class="toolbar-label">结束</span>
          <input v-model="filters.end" class="input date-input" type="date" />
        </label>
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
        <ChartCanvas
          v-if="trendData"
          type="bar"
          :data="trendData"
          :options="trendOptions"
          height="240px"
          aria-label="Token 与点数趋势"
        />
        <EmptyState v-else text="暂无趋势数据" hint="调整筛选条件或等待数据累积" />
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
            <p class="card-hint">半小时粒度 · 最近有数据的一天</p>
          </div>
        </header>
        <ChartCanvas
          v-if="hourlyData"
          type="bar"
          :data="hourlyData"
          :options="hourlyOptions"
          height="240px"
          aria-label="24 小时用量"
        />
        <EmptyState v-else text="暂无小时数据" hint="小时明细仅保留最近 7 天" />
        <div v-if="hourlyData" class="chart-legend">
          <span><i class="legend-dot" />Token</span>
          <span><i class="legend-dot legend-points" />请求数</span>
        </div>
      </article>
    </div>

    <div class="grid-3">
      <article class="card">
        <header class="card-head"><h2 class="card-title">模型分布</h2></header>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>模型</th>
                <th class="num">请求</th>
                <th class="num">Token</th>
                <th class="num">计权</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="[model, row] in modelRows" :key="model">
                <td class="mono">{{ model }}</td>
                <td class="num">{{ fmtNum(row.requests) }}</td>
                <td class="num">{{ fmtTokens(row.total) }}</td>
                <td class="num">{{ fmtTokens(row.weighted ?? 0) }}</td>
              </tr>
              <tr v-if="modelRows.length === 0">
                <td colspan="4" class="table-empty">暂无</td>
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
      <article class="card">
        <header class="card-head"><h2 class="card-title">方案用量</h2></header>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>方案</th>
                <th class="num">请求</th>
                <th class="num">Token</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="[suffix, row] in profileRows" :key="suffix">
                <td>{{ profileName(suffix) }}</td>
                <td class="num">{{ fmtNum(row.requests) }}</td>
                <td class="num">{{ fmtTokens(row.total) }}</td>
              </tr>
              <tr v-if="profileRows.length === 0">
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

import type { MyUsageResponse } from '@/api/types'
import { clientLabel, fmtNum } from '@/utils/format'
import { HALF_HOUR_LABELS } from '@/utils/time'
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

const hourlyData = computed(() => {
  const hourly = props.usage?.hourly ?? {}
  const slots = HALF_HOUR_LABELS.filter((slot) => slot in hourly)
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

const modelRows = computed(() => Object.entries(props.usage?.models ?? {}).slice(0, 10))
const clientRows = computed(() => Object.entries(props.usage?.clients ?? {}).slice(0, 10))
const profileRows = computed(() => Object.entries(props.usage?.profileStats ?? {}).slice(0, 10))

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
</script>

<style scoped>
.filters {
  align-items: center;
  gap: 12px 18px;
}
.filter-group {
  display: flex;
  align-items: center;
  gap: 8px;
}
.field.inline {
  flex-direction: row;
  align-items: center;
  gap: 8px;
}
.filter-select {
  width: 190px;
}
.date-input {
  width: 150px;
}
.chart-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.chart-card .chart-box {
  flex: 1;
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
  .field.inline {
    flex: 1 1 100%;
  }
  .filter-select,
  .date-input {
    flex: 1;
    width: auto;
  }
}
</style>
