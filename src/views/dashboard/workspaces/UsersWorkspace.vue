<script setup lang="ts">
import { computed, ref } from 'vue'

import type { StatsPayload } from '@/api/types'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import QuotaBar from '@/components/ui/QuotaBar.vue'
import { fmtCompact, fmtNum } from '@/utils/format'
import { ago } from '@/utils/time'

import {
  type DashboardFilters,
  horizontalChart,
  userAggregates,
  userDistribution,
} from '../helpers'

const props = defineProps<{
  stats?: StatsPayload
  filters: DashboardFilters
  userNames?: Record<string, string>
}>()

const sort = ref<'total' | 'requests' | 'today'>('total')
const tokenMode = ref<'inputOutput' | 'total'>('inputOutput')
const focusOnly = ref(false)

const rows = computed(() =>
  userAggregates(props.stats, props.filters).map((row) => ({
    ...row,
    name: props.userNames?.[row.key] ?? row.name,
  })),
)

const sorted = computed(() => {
  const list = [...rows.value]
  if (sort.value === 'requests') list.sort((a, b) => b.usage.requests - a.usage.requests)
  else if (sort.value === 'today') list.sort((a, b) => b.today.requests - a.today.requests)
  else
    list.sort(
      (a, b) =>
        b.usage.inputTokens + b.usage.outputTokens - (a.usage.inputTokens + a.usage.outputTokens),
    )
  return list
})

const visible = computed(() =>
  focusOnly.value
    ? sorted.value.filter((row) => quotaCells(row).some(([, cell]) => cell.pct >= 70))
    : sorted.value,
)

const chart = computed(() =>
  horizontalChart(
    userDistribution(
      props.stats,
      props.filters,
      tokenMode.value === 'inputOutput' ? 'inputOutput' : 'total',
    ).slice(0, 12),
  ),
)
const rangeLabel = computed(() =>
  props.filters.start && props.filters.end
    ? `${props.filters.start} ~ ${props.filters.end}`
    : '',
)

const totalRequests = computed(() => rows.value.reduce((sum, row) => sum + row.usage.requests, 0))
const totalTokenCount = computed(() => rows.value.reduce((sum, row) => sum + totalTokensOf(row), 0))
const todayRequests = computed(() => rows.value.reduce((sum, row) => sum + row.today.requests, 0))
const hotUsers = computed(
  () => rows.value.filter((row) => quotaCells(row).some(([, cell]) => cell.pct >= 70)).length,
)
const quotaPoolCount = computed(
  () => new Set(rows.value.flatMap((row) => quotaCells(row).map(([suffix]) => suffix))).size,
)
const pools = computed(() => props.stats?.userQuotaMatrix?.pools ?? [])
const hasPoolColumns = computed(() => pools.value.length > 0)

function poolCell(
  row: (typeof rows.value)[number],
  poolKey: string,
): { pct: number; used: number; limit: number; rate?: number | null } | null {
  const cell = row.quota[poolKey]
  return cell && cell.limit > 0 ? cell : null
}

function quotaCells(
  row: (typeof rows.value)[number],
): [string, { pct: number; used: number; limit: number; rate?: number | null }][] {
  return Object.entries(row.quota).filter(([, cell]) => cell.limit > 0)
}

function totalTokensOf(row: (typeof rows.value)[number]): number {
  return row.usage.inputTokens + row.usage.outputTokens
}
</script>

<template>
  <div class="stack ws">
    <section class="metrics">
      <MetricCard label="覆盖用户" :value="fmtNum(rows.length)" sub="当前筛选口径" />
      <MetricCard label="总请求" :value="fmtNum(totalRequests)" sub="所选时间范围" />
      <MetricCard label="输入 + 输出" :value="fmtCompact(totalTokenCount)" sub="Token · 不含缓存" />
      <MetricCard label="今日请求" :value="fmtNum(todayRequests)" sub="北京时间当日" />
      <MetricCard
        label="配额高水位"
        :value="fmtNum(hotUsers)"
        :tone="hotUsers > 0 ? 'warn' : 'default'"
        :sub="`≥ 70% 的用户 · ${quotaPoolCount} 个额度池`"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">用户用量分布</h2>
          <p class="card-hint">
            <template v-if="rangeLabel">{{ rangeLabel }} · </template>按用户聚合 ·
            {{ tokenMode === 'inputOutput' ? '输入 + 输出（不含缓存）' : '总 Token（含缓存）' }}
          </p>
        </div>
        <div class="card-tools">
          <label class="check-line">
            <input v-model="focusOnly" type="checkbox" />
            <span>只看配额高水位</span>
          </label>
          <select v-model="tokenMode" class="select" aria-label="Token 统计口径">
            <option value="inputOutput">输入 + 输出</option>
            <option value="total">总 Token（含缓存）</option>
          </select>
          <select v-model="sort" class="select" aria-label="用户排序">
            <option value="total">按总用量</option>
            <option value="requests">按请求数</option>
            <option value="today">按今日请求</option>
          </select>
        </div>
      </header>
      <ChartCanvas
        v-if="chart.data.labels?.length"
        type="bar"
        :data="chart.data"
        :options="chart.options"
        height="320px"
        aria-label="用户用量分布"
      />
      <EmptyState
        v-else
        text="当前筛选下没有可绘制的用户用量"
        hint="放宽时间范围或切换用户 / 协议筛选后再看。"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">用户用量明细</h2>
          <p v-if="hasPoolColumns" class="card-hint">额度池列为各池当日占比：绿 &lt; 70%、橙 70–90%、红 ≥ 90%；未配置该池显示 “-”</p>
          <p v-else class="card-hint">当前没有可显示的额度池。</p>
        </div>
        <div class="card-tools">
          <span class="badge badge-plain">{{ visible.length }} 位用户</span>
        </div>
      </header>
      <div v-if="visible.length" class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th class="user-col">用户</th>
              <th class="num">请求数</th>
              <th class="num">输入</th>
              <th class="num">输出</th>
              <th class="num">缓存写入</th>
              <th class="num">缓存命中</th>
              <th class="num">合计</th>
              <th class="num">今日</th>
              <th v-for="pool in pools" :key="pool.key" class="num quota-col" :title="pool.label">
                {{ pool.label }}
              </th>
              <th>最后活跃</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in visible" :key="row.key">
              <td class="user-col">
                <div class="user-cell">
                  <strong>{{ row.name }}</strong>
                </div>
              </td>
              <td class="num mono-sm">{{ fmtNum(row.usage.requests) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.inputTokens) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.outputTokens) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.cacheCreationTokens ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.cacheReadTokens ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtCompact(totalTokensOf(row)) }}</td>
              <td class="num mono-sm">{{ fmtNum(row.today.requests) }}</td>
              <td v-for="pool in pools" :key="pool.key" class="num quota-col">
                <QuotaBar
                  v-if="poolCell(row, pool.key)"
                  :pct="poolCell(row, pool.key)!.pct"
                  :label="pool.label"
                  :width="54"
                  :title="`${pool.label} · 已用 ${fmtCompact(poolCell(row, pool.key)!.used)} / ${fmtCompact(poolCell(row, pool.key)!.limit)}`"
                />
                <span v-else class="muted">-</span>
              </td>
              <td class="small muted nowrap">{{ row.lastActive ? ago(row.lastActive) : '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <EmptyState
        v-else
        :text="focusOnly ? '没有配额 ≥ 70% 的用户' : '当前筛选下暂无用户'"
        :hint="
          focusOnly
            ? '取消「只看配额高水位」可查看全部用户。'
            : '检查时间范围与协议筛选，或等待用户产生请求。'
        "
      />
    </section>
  </div>
</template>

<style scoped>
.ws {
  gap: 16px;
}

.card-tools .select {
  flex: 0 0 150px;
  width: 150px;
}

.ws .card {
  min-width: 0;
}

.ws .card-head {
  flex-wrap: wrap;
}

.user-cell {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
}

.quota-col {
  min-width: 86px;
  white-space: nowrap;
}

.user-col {
  min-width: 116px;
  white-space: nowrap;
}

.mono-xs {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
}

@media (max-width: 1024px) {
  .ws .card-head {
    align-items: flex-start;
  }
}
</style>
