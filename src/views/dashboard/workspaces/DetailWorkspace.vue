<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { computed, ref } from 'vue'

import { getUserHours } from '@/api/endpoints'
import type { StatsPayload } from '@/api/types'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Pagination from '@/components/ui/Pagination.vue'
import { fmtCompact, fmtNum } from '@/utils/format'
import { HALF_HOUR_LABELS } from '@/utils/time'

import { type DashboardFilters, detailRows, userLabel } from '../helpers'

const props = defineProps<{ stats?: StatsPayload; filters: DashboardFilters }>()

const PAGE_SIZE = 10
const page = ref(1)
const sort = ref<'time' | 'total'>('time')

const rows = computed(() => detailRows(props.stats, props.filters))
const sorted = computed(() => {
  const list = [...rows.value]
  if (sort.value === 'total') list.sort((a, b) => b.total - a.total)
  else list.sort((a, b) => b.date.localeCompare(a.date))
  return list
})
const pageRows = computed(() =>
  sorted.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE),
)

const selected = ref<{ userKey: string; date: string } | null>(null)
const drillOpen = computed({
  get: () => selected.value !== null,
  set: (open: boolean) => {
    if (!open) selected.value = null
  },
})

const hoursQuery = useQuery({
  queryKey: computed(() => ['user-hours', selected.value?.userKey, selected.value?.date]),
  queryFn: () =>
    getUserHours(
      selected.value?.userKey ?? '',
      selected.value?.date ?? '',
      selected.value?.date ?? '',
    ),
  enabled: computed(() => selected.value !== null),
})

const drillChart = computed(() => {
  const hours = hoursQuery.data.value?.hours ?? {}
  return {
    data: {
      labels: HALF_HOUR_LABELS,
      datasets: [
        {
          label: '请求数',
          data: HALF_HOUR_LABELS.map((label) => hours[label]?.requests ?? 0),
          backgroundColor: 'rgba(47,110,80,.35)',
          borderColor: '#2f6e50',
          borderWidth: 1,
          borderRadius: 2,
          yAxisID: 'y',
        },
        {
          label: 'Token',
          data: HALF_HOUR_LABELS.map(
            (label) => (hours[label]?.inputTokens ?? 0) + (hours[label]?.outputTokens ?? 0),
          ),
          type: 'line' as const,
          borderColor: '#4a6fa5',
          backgroundColor: '#4a6fa5',
          pointRadius: 0,
          borderWidth: 1.6,
          tension: 0.3,
          yAxisID: 'y1',
        },
      ],
    },
    options: {
      plugins: {
        legend: { display: true, position: 'bottom', labels: { boxWidth: 10, padding: 8 } },
      },
      scales: {
        x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } },
        y: { beginAtZero: true, title: { display: true, text: '请求数' } },
        y1: {
          beginAtZero: true,
          position: 'right',
          grid: { drawOnChartArea: false },
          title: { display: true, text: 'Token' },
          ticks: { callback: (value: number | string) => fmtCompact(Number(value)) },
        },
      },
    },
  }
})

const drillModels = computed(() => hoursQuery.data.value?.models ?? [])
const drillProfiles = computed(() => hoursQuery.data.value?.profiles ?? [])

function openDrill(row: (typeof rows.value)[number]): void {
  page.value = Math.min(page.value, Math.max(1, Math.ceil(sorted.value.length / PAGE_SIZE)))
  selected.value = { userKey: row.userKey, date: row.date }
}

function onPage(next: number): void {
  page.value = next
}
</script>

<template>
  <div class="stack">
    <section class="card">
      <header class="card-head">
        <div>
          <h2>明细记录</h2>
          <p class="card-sub">
            按「日期 · 用户」汇总，点击行可下钻查看当日半小时分布（保留近 7 天小时数据）
          </p>
        </div>
        <div class="row" style="gap: 8px">
          <select v-model="sort" class="select">
            <option value="time">按时间</option>
            <option value="total">按用量</option>
          </select>
          <span class="badge plain">{{ rows.length }} 条</span>
        </div>
      </header>

      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>日期</th>
              <th>用户</th>
              <th class="num">请求数</th>
              <th class="num">输入</th>
              <th class="num">输出</th>
              <th class="num">缓存写入</th>
              <th class="num">缓存命中</th>
              <th class="num">合计</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in pageRows"
              :key="`${row.date}-${row.userKey}`"
              class="clickable"
              @click="openDrill(row)"
            >
              <td class="mono-sm">{{ row.date }}</td>
              <td>{{ row.user }}</td>
              <td class="num mono-sm">{{ fmtNum(row.usage.requests) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.inputTokens) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.outputTokens) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.cacheCreationTokens ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.cacheReadTokens ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.total) }}</td>
              <td class="small"><span class="link">下钻</span></td>
            </tr>
            <tr v-if="pageRows.length === 0">
              <td colspan="9" class="muted small">当前筛选暂无明细记录</td>
            </tr>
          </tbody>
        </table>
      </div>
      <Pagination :page="page" :page-size="PAGE_SIZE" :total="rows.length" @change="onPage" />
    </section>

    <AppDialog
      v-model:open="drillOpen"
      :title="`${selected ? userLabel(stats, selected.userKey) : ''} · ${selected?.date ?? ''}`"
      width="860px"
      @close="selected = null"
    >
      <div class="stack">
        <div v-if="hoursQuery.isPending.value" class="skeleton" style="height: 240px" />
        <div v-else-if="hoursQuery.isError.value" class="notice bad">小时数据加载失败</div>
        <template v-else>
          <ChartCanvas
            type="bar"
            :data="drillChart.data"
            :options="drillChart.options"
            height="tall"
            aria-label="当日半小时用量"
          />
          <div class="grid-2">
            <div>
              <h3 class="small">按模型（Top 8）</h3>
              <ul class="list compact-list">
                <li v-for="model in drillModels.slice(0, 8)" :key="model.model" class="row-between">
                  <span class="mono-sm">{{ model.model }}</span>
                  <span class="mono-sm muted"
                    >{{ fmtNum(model.requests) }} 请求 ·
                    {{ fmtCompact(model.inputTokens + model.outputTokens) }}</span
                  >
                </li>
              </ul>
              <EmptyState v-if="drillModels.length === 0" text="当日无模型数据" />
            </div>
            <div>
              <h3 class="small">按方案</h3>
              <ul class="list compact-list">
                <li v-for="profile in drillProfiles" :key="profile.name" class="row-between">
                  <span>{{ profile.name }}</span>
                  <span class="mono-sm muted">{{ fmtNum(profile.requests) }} 请求</span>
                </li>
              </ul>
              <EmptyState v-if="drillProfiles.length === 0" text="当日无方案数据" />
            </div>
          </div>
          <p v-if="hoursQuery.data.value?.retentionStart" class="small muted">
            小时数据保留自 {{ hoursQuery.data.value.retentionStart }} 起。
          </p>
        </template>
      </div>
    </AppDialog>
  </div>
</template>
