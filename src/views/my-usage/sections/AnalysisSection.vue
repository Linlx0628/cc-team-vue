<template>
  <section class="section">
    <article class="card">
      <header class="card-head">
        <div>
          <h2>用量分析</h2>
          <p class="muted">按协议 / 方案 / 日期范围查看趋势、模型与客户端分布</p>
        </div>
        <button class="btn ghost sm" :disabled="!hasFilter" @click="reset">清空筛选</button>
      </header>
      <div class="filters">
        <div class="seg">
          <button
            v-for="option in protocolOptions"
            :key="option.value"
            class="seg-btn"
            :class="{ 'is-active': filters.protocol === option.value }"
            @click="filters.protocol = option.value"
          >
            {{ option.label }}
          </button>
        </div>
        <label class="field inline">
          <span>方案</span>
          <select v-model="filters.profile" class="select sm">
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
          <span>开始</span>
          <input v-model="filters.start" class="input sm" type="date" />
        </label>
        <label class="field inline">
          <span>结束</span>
          <input v-model="filters.end" class="input sm" type="date" />
        </label>
      </div>
    </article>

    <div class="grid-2">
      <article class="card">
        <header class="card-head">
          <div>
            <h2>Token 与点数趋势</h2>
            <p class="muted">{{ usage?.usageRange?.label ?? '近 30 天' }}</p>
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
        <EmptyState v-else title="暂无趋势数据" />
      </article>
      <article class="card">
        <header class="card-head">
          <div>
            <h2>24 小时用量</h2>
            <p class="muted">半小时粒度 · 最近有数据的一天</p>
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
        <EmptyState v-else title="暂无小时数据" hint="小时明细仅保留最近 7 天" />
      </article>
    </div>

    <div class="grid-3">
      <article class="card">
        <header class="card-head"><h2>模型分布</h2></header>
        <table class="table">
          <thead>
            <tr>
              <th>模型</th>
              <th>请求</th>
              <th>Token</th>
              <th>计权</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="[model, row] in modelRows" :key="model">
              <td class="mono">{{ model }}</td>
              <td>{{ fmtNum(row.requests) }}</td>
              <td>{{ fmtCompact(row.total) }}</td>
              <td>{{ fmtCompact(row.weighted ?? 0) }}</td>
            </tr>
            <tr v-if="modelRows.length === 0">
              <td colspan="4" class="muted">暂无</td>
            </tr>
          </tbody>
        </table>
      </article>
      <article class="card">
        <header class="card-head"><h2>客户端分布</h2></header>
        <table class="table">
          <thead>
            <tr>
              <th>客户端</th>
              <th>请求</th>
              <th>Token</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="[client, row] in clientRows" :key="client">
              <td>{{ clientLabel(client) }}</td>
              <td>{{ fmtNum(row.requests) }}</td>
              <td>{{ fmtCompact(row.total) }}</td>
            </tr>
            <tr v-if="clientRows.length === 0">
              <td colspan="3" class="muted">暂无</td>
            </tr>
          </tbody>
        </table>
      </article>
      <article class="card">
        <header class="card-head"><h2>方案用量</h2></header>
        <table class="table">
          <thead>
            <tr>
              <th>方案</th>
              <th>请求</th>
              <th>Token</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="[suffix, row] in profileRows" :key="suffix">
              <td>{{ profileName(suffix) }}</td>
              <td>{{ fmtNum(row.requests) }}</td>
              <td>{{ fmtCompact(row.total) }}</td>
            </tr>
            <tr v-if="profileRows.length === 0">
              <td colspan="3" class="muted">暂无</td>
            </tr>
          </tbody>
        </table>
      </article>
    </div>

    <p v-if="loading" class="muted">正在刷新筛选结果…</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import type { MyUsageResponse } from '@/api/types'
import { clientLabel, fmtCompact, fmtNum } from '@/utils/format'
import { HALF_HOUR_LABELS } from '@/utils/time'
import type { AnalysisFilters } from '../helpers'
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
  plugins: { legend: { position: 'bottom' as const } },
  scales: {
    x: { grid: { display: false } },
    y: { beginAtZero: true, position: 'left' as const },
    ...(trendData.value?.datasets.some((dataset) => dataset.yAxisID === 'y1')
      ? { y1: { beginAtZero: true, position: 'right' as const, grid: { display: false } } }
      : {}),
  },
}))

const hourlyOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { position: 'bottom' as const } },
  scales: {
    x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } },
    y: { beginAtZero: true },
    y1: { beginAtZero: true, position: 'right', grid: { display: false } },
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
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
}
.field.inline {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 8px;
}
</style>
