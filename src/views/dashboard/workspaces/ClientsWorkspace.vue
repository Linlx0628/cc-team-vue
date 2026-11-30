<script setup lang="ts">
import { computed } from 'vue'

import type { StatsPayload } from '@/api/types'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { fmtCompact, fmtNum, percentOf } from '@/utils/format'

import { type DashboardFilters, clientDistribution } from '../helpers'

const props = defineProps<{ stats?: StatsPayload; filters: DashboardFilters }>()

const rows = computed(() => clientDistribution(props.stats, props.filters))
const total = computed(() => rows.value.reduce((sum, row) => sum + row.value, 0))
const requestTotal = computed(() =>
  rows.value.reduce((sum, row) => sum + Number(row.meta?.requests ?? 0), 0),
)
const top = computed(() => rows.value[0] ?? null)
const chart = computed(() => ({
  data: {
    labels: rows.value.map((row) => row.label),
    datasets: [
      {
        label: props.filters.metric === 'requests' ? '请求数' : 'Token',
        data: rows.value.map((row) => row.value),
        backgroundColor: [
          '#2f6e50',
          '#4a6fa5',
          '#c2604f',
          '#c4a23a',
          '#7a6bb0',
          '#d4824a',
          '#4a9ba8',
        ],
        borderRadius: 3,
      },
    ],
  },
  options: {
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { display: false } },
      y: {
        beginAtZero: true,
        ticks: { callback: (value: number | string) => fmtCompact(Number(value)) },
      },
    },
  },
}))
</script>

<template>
  <div class="stack ws">
    <section class="metrics">
      <MetricCard label="客户端种类" :value="fmtNum(rows.length)" sub="按请求头识别" />
      <MetricCard label="总请求" :value="fmtNum(requestTotal)" sub="所选时间范围 · 全部客户端" />
      <MetricCard
        label="Top 客户端"
        :value="top?.label ?? '—'"
        :sub="
          top
            ? `${fmtCompact(top.value)} ${filters.metric === 'requests' ? '请求' : 'Token'}`
            : '暂无数据'
        "
      />
      <MetricCard
        label="Top 份额"
        :value="top ? `${percentOf(top.value, total).toFixed(1)}%` : '—'"
        sub="占当前筛选总量"
      />
      <MetricCard
        label="未识别客户端"
        :value="
          fmtNum(rows.filter((row) => row.key === 'unknown' || row.label === '未识别').length)
        "
        sub="请求头缺失的请求"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">客户端用量</h2>
          <p class="card-hint">按客户端聚合 · 客户端标识来自请求头，未知客户端归入「未识别」</p>
        </div>
        <div class="card-tools">
          <span class="badge badge-plain">{{ rows.length }} 种客户端</span>
        </div>
      </header>
      <ChartCanvas
        v-if="chart.data.labels.length"
        type="bar"
        :data="chart.data"
        :options="chart.options"
        height="320px"
        aria-label="客户端用量"
      />
      <EmptyState
        v-else
        text="当前筛选下没有客户端用量"
        hint="放宽时间范围，或等待客户端带上标识请求头后重试。"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">客户端明细</h2>
          <p class="card-hint">按{{ filters.metric === 'requests' ? '请求数' : 'Token' }}降序</p>
        </div>
        <div class="card-tools">
          <span class="badge badge-plain">{{ fmtCompact(total) }} 合计</span>
        </div>
      </header>
      <div v-if="rows.length" class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>客户端</th>
              <th class="num">请求数</th>
              <th class="num">{{ filters.metric === 'requests' ? '请求' : 'Token' }}</th>
              <th class="num">占比</th>
              <th>份额</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.key">
              <td>
                <strong>{{ row.label }}</strong>
              </td>
              <td class="num mono-sm">{{ fmtNum(row.meta?.requests ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.value) }}</td>
              <td class="num mono-sm">{{ percentOf(row.value, total).toFixed(1) }}%</td>
              <td class="share-cell">
                <span class="bar-track">
                  <span
                    class="bar-fill"
                    :style="{ width: `${Math.min(100, percentOf(row.value, total))}%` }"
                  />
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <EmptyState v-else text="暂无客户端明细" hint="当前时间范围内没有可归因到客户端的请求。" />
    </section>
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

.share-cell {
  min-width: 180px;
}

.bar-track {
  display: block;
  width: 100%;
  height: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--surface-subtle);
}

.bar-fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--accent);
}
</style>
