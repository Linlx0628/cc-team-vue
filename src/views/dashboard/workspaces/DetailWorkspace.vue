<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { computed, ref, watch } from 'vue'

import { getUserHours } from '@/api/endpoints'
import type { StatsPayload } from '@/api/types'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import Pagination from '@/components/ui/Pagination.vue'
import { fmtCompact, fmtNum } from '@/utils/format'
import { addDays, QUARTER_HOUR_LABELS, todayBJ } from '@/utils/time'

import { type DashboardFilters, detailRows, userLabel } from '../helpers'

const props = defineProps<{ stats?: StatsPayload; filters: DashboardFilters }>()

const PAGE_SIZE = 10
const page = ref(1)
type SortKey = 'time' | 'total' | 'requests'
const sort = ref<SortKey>('time')
const keyword = ref('')
const range = ref<'all' | '7' | '30' | '90'>('all')

const rangeDays = computed(() => (range.value === 'all' ? 0 : Number(range.value)))
const cutoff = computed(() =>
  rangeDays.value > 0 ? addDays(todayBJ(), -(rangeDays.value - 1)) : '',
)

const rows = computed(() => detailRows(props.stats, props.filters))
const filtered = computed(() => {
  const text = keyword.value.trim().toLowerCase()
  const since = cutoff.value
  return rows.value.filter((row) => {
    if (since && row.date < since) return false
    if (
      text &&
      !row.user.toLowerCase().includes(text) &&
      !row.userKey.toLowerCase().includes(text)
    ) {
      return false
    }
    return true
  })
})
const sorted = computed(() => {
  const list = [...filtered.value]
  if (sort.value === 'total') {
    list.sort((a, b) => b.total - a.total || b.date.localeCompare(a.date))
  } else if (sort.value === 'requests') {
    list.sort((a, b) => b.usage.requests - a.usage.requests || b.date.localeCompare(a.date))
  } else {
    list.sort((a, b) => b.date.localeCompare(a.date) || b.total - a.total)
  }
  return list
})
const pageCount = computed(() => Math.max(1, Math.ceil(sorted.value.length / PAGE_SIZE)))
const pageRows = computed(() =>
  sorted.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE),
)
const hasFilter = computed(
  () => keyword.value.trim() !== '' || range.value !== 'all' || sort.value !== 'time',
)

const totalRequests = computed(() =>
  filtered.value.reduce((sum, row) => sum + row.usage.requests, 0),
)
const totalTokenCount = computed(() => filtered.value.reduce((sum, row) => sum + row.total, 0))
const userCount = computed(() => new Set(filtered.value.map((row) => row.userKey)).size)
const dayCount = computed(() => new Set(filtered.value.map((row) => row.date)).size)

/** 同日合计，用于「占比」列：与旧版一致，按周期组内占比而不是全表占比。 */
const totalByDate = computed(() => {
  const map = new Map<string, number>()
  for (const row of filtered.value) map.set(row.date, (map.get(row.date) ?? 0) + row.total)
  return map
})

function shareOf(row: (typeof rows.value)[number]): number {
  const dayTotal = totalByDate.value.get(row.date) ?? 0
  return dayTotal > 0 ? (row.total / dayTotal) * 100 : 0
}

function resetFilters(): void {
  keyword.value = ''
  range.value = 'all'
  sort.value = 'time'
}

watch([keyword, range, sort], () => {
  page.value = 1
})

watch(pageCount, (total) => {
  if (page.value > total) page.value = total
})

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
      labels: QUARTER_HOUR_LABELS,
      datasets: [
        {
          label: '请求数',
          data: QUARTER_HOUR_LABELS.map((label) => hours[label]?.requests ?? 0),
          backgroundColor: 'rgba(30,92,67,.25)',
          borderColor: '#2f6e50',
          borderWidth: 1,
          borderRadius: 2,
          yAxisID: 'y',
        },
        {
          label: 'Token',
          data: QUARTER_HOUR_LABELS.map(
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
  <div class="stack ws">
    <section class="metrics">
      <MetricCard label="明细记录" :value="fmtNum(rows.length)" sub="日期 × 用户" />
      <MetricCard label="覆盖用户" :value="fmtNum(userCount)" sub="当前筛选口径" />
      <MetricCard label="覆盖天数" :value="fmtNum(dayCount)" sub="有请求的日期数" />
      <MetricCard label="总请求" :value="fmtNum(totalRequests)" sub="所选时间范围" />
      <MetricCard label="总 Token" :value="fmtCompact(totalTokenCount)" sub="输入 + 输出 + 缓存" />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">明细记录</h2>
          <p class="card-hint">
            按「日期 · 用户」汇总，点击行可下钻查看当日 15 分钟分布与模型/方案构成（小时明细仅保留近 7
            天）
          </p>
        </div>
        <div class="card-tools">
          <select v-model="range" class="select range-select" aria-label="明细时间范围">
            <option value="all">全部时间</option>
            <option value="7">近 7 天</option>
            <option value="30">近 30 天</option>
            <option value="90">近 90 天</option>
          </select>
          <input v-model="keyword" class="input search-input" placeholder="搜索用户名 / Key" />
          <select v-model="sort" class="select sort-select" aria-label="明细排序">
            <option value="time">按时间</option>
            <option value="total">按 Token</option>
            <option value="requests">按请求数</option>
          </select>
          <button v-if="hasFilter" class="btn btn-xs" type="button" @click="resetFilters">
            重置
          </button>
          <span class="badge badge-plain">{{ sorted.length }} 条</span>
        </div>
      </header>

      <div v-if="pageRows.length" class="table-wrap">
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
              <th class="num" title="占当日合计 Token">占比</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in pageRows"
              :key="`${row.date}-${row.userKey}`"
              class="clickable"
              tabindex="0"
              @click="openDrill(row)"
              @keydown.enter="openDrill(row)"
            >
              <td class="mono-sm nowrap">{{ row.date }}</td>
              <td>{{ row.user }}</td>
              <td class="num mono-sm">{{ fmtNum(row.usage.requests) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.inputTokens) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.outputTokens) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.cacheCreationTokens ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.cacheReadTokens ?? 0) }}</td>
              <td class="num mono-sm">
                <strong>{{ fmtCompact(row.total) }}</strong>
              </td>
              <td class="num mono-sm muted">{{ shareOf(row).toFixed(1) }}%</td>
              <td class="small nowrap"><span class="link">下钻</span></td>
            </tr>
          </tbody>
        </table>
      </div>
      <EmptyState
        v-else
        :text="hasFilter ? '没有符合筛选条件的明细记录' : '当前筛选暂无明细记录'"
        :hint="
          hasFilter
            ? '清除用户名搜索或把时间范围切回「全部时间」后重试。'
            : '放宽开始 / 结束日期，或清除用户筛选后重试。'
        "
      />
      <Pagination
        v-if="sorted.length"
        :page="page"
        :page-size="PAGE_SIZE"
        :total="sorted.length"
        @change="onPage"
      />
    </section>

    <AppDialog
      v-model:open="drillOpen"
      :title="`${selected ? userLabel(stats, selected.userKey) : ''} · ${selected?.date ?? ''}`"
      width="860px"
      @close="selected = null"
    >
      <div class="stack">
        <div v-if="hoursQuery.isPending.value" class="skeleton" style="height: 320px" />
        <div v-else-if="hoursQuery.isError.value" class="notice notice-bad">
          小时数据加载失败，请稍后重试。
        </div>
        <template v-else>
          <ChartCanvas
            type="bar"
            :data="drillChart.data"
            :options="drillChart.options"
            height="320px"
            aria-label="当日 15 分钟用量"
          />
          <div class="grid-2">
            <section class="drill-block">
              <h3 class="drill-title">按模型（Top 8）</h3>
              <ul v-if="drillModels.length" class="compact-list">
                <li v-for="model in drillModels.slice(0, 8)" :key="model.model">
                  <span class="mono-sm">{{ model.model }}</span>
                  <span class="mono-sm muted">
                    {{ fmtNum(model.requests) }} 请求 ·
                    {{ fmtCompact(model.inputTokens + model.outputTokens) }}
                  </span>
                </li>
              </ul>
              <p v-if="drillModels.length > 8" class="small muted list-more">
                另有 {{ drillModels.length - 8 }} 项未显示
              </p>
              <EmptyState
                v-if="drillModels.length === 0"
                text="当日无模型数据"
                hint="该用户当日可能只有缓存或后台请求。"
              />
            </section>
            <section class="drill-block">
              <h3 class="drill-title">按方案</h3>
              <ul v-if="drillProfiles.length" class="compact-list">
                <li v-for="profile in drillProfiles" :key="profile.name">
                  <span>{{ profile.name }}</span>
                  <span class="mono-sm muted">{{ fmtNum(profile.requests) }} 请求</span>
                </li>
              </ul>
              <EmptyState v-else text="当日无方案数据" hint="该用户当日没有可归因到方案的请求。" />
            </section>
          </div>
          <p class="small muted">
            小时明细仅保留近 7 天<template v-if="hoursQuery.data.value?.retentionStart">
              ，最早可追溯到 {{ hoursQuery.data.value.retentionStart }}</template
            >；超出保留期时图表为空。
          </p>
        </template>
      </div>
    </AppDialog>
  </div>
</template>

<style scoped>
.ws {
  gap: 16px;
}

.card-tools .select {
  flex: 0 0 120px;
  width: 120px;
}

.card-tools .range-select {
  flex: 0 0 110px;
  width: 110px;
}

.search-input {
  width: 170px;
}

.ws .card {
  min-width: 0;
}

.ws .card-head {
  flex-wrap: wrap;
}

.clickable {
  cursor: pointer;
}

.clickable:hover td {
  background: var(--surface-subtle);
}

.drill-block {
  min-width: 0;
}

.drill-title {
  margin: 0 0 6px;
  color: var(--dim);
  font-size: 12px;
  font-weight: 650;
}

.list-more {
  margin: 6px 0 0;
}

.compact-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.compact-list li {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 5px 0;
  border-bottom: 1px dashed var(--border);
  font-size: 12.5px;
}

.compact-list li:last-child {
  border-bottom: 0;
}
</style>
