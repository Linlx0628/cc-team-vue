<script setup lang="ts">
import { computed } from 'vue'

import type { StatsPayload } from '@/api/types'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { fmtCompact, fmtNum, percentOf } from '@/utils/format'

import { type DashboardFilters, clientDistribution } from '../helpers'

const props = defineProps<{ stats?: StatsPayload; filters: DashboardFilters }>()

const rows = computed(() => clientDistribution(props.stats, props.filters))
const total = computed(() => rows.value.reduce((sum, row) => sum + row.value, 0))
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
  <div class="stack">
    <section class="card">
      <header class="card-head">
        <div>
          <h2>客户端用量</h2>
          <p class="card-sub">按客户端聚合 · 客户端标识来自请求头，未知客户端归入「未识别」</p>
        </div>
        <span class="badge plain">{{ rows.length }} 种客户端</span>
      </header>
      <ChartCanvas
        v-if="chart.data.labels.length"
        type="bar"
        :data="chart.data"
        :options="chart.options"
        height="short"
        aria-label="客户端用量"
      />
      <EmptyState v-else text="当前筛选暂无客户端数据" />
    </section>

    <section class="card">
      <div class="table-wrap">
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
              <td style="min-width: 180px">
                <span class="bar-track"
                  ><span
                    class="bar-fill"
                    :style="{ width: `${Math.min(100, percentOf(row.value, total))}%` }"
                /></span>
              </td>
            </tr>
            <tr v-if="rows.length === 0">
              <td colspan="5" class="muted small">暂无客户端数据</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
