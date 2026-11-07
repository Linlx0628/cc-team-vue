<script setup lang="ts">
import { computed, ref } from 'vue'

import type { StatsPayload } from '@/api/types'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import QuotaBar from '@/components/ui/QuotaBar.vue'
import { fmtCompact, fmtNum } from '@/utils/format'
import { ago } from '@/utils/time'

import {
  type DashboardFilters,
  horizontalChart,
  userAggregates,
  userDistribution,
} from '../helpers'

const props = defineProps<{ stats?: StatsPayload; filters: DashboardFilters }>()

const sort = ref<'total' | 'requests' | 'today'>('total')
const focusOnly = ref(false)

const rows = computed(() => userAggregates(props.stats, props.filters))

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
  horizontalChart(userDistribution(props.stats, props.filters).slice(0, 15)),
)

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
  <div class="stack">
    <section class="card">
      <header class="card-head">
        <div>
          <h2>用户用量分布</h2>
          <p class="card-sub">按用户聚合 · 含缓存 Token（不含缓存写入/命中时口径为输入+输出）</p>
        </div>
        <div class="row" style="gap: 8px">
          <label class="check"
            ><input v-model="focusOnly" type="checkbox" /><span>只看配额高水位</span></label
          >
          <select v-model="sort" class="select">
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
        :height="`${Math.max(3, Math.min(15, chart.data.labels.length)) * 20 + 34}px`"
        aria-label="用户用量分布"
      />
      <EmptyState v-else text="当前筛选暂无用户数据" />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2>用户用量明细</h2>
          <p class="card-sub">
            配额列为各方案/额度池占比，颜色分档：绿 &lt; 70%、橙 70–90%、红 ≥ 90%
          </p>
        </div>
        <span class="badge plain">{{ visible.length }} 位用户</span>
      </header>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>用户</th>
              <th class="num">请求数</th>
              <th class="num">输入</th>
              <th class="num">输出</th>
              <th class="num">缓存写入</th>
              <th class="num">缓存命中</th>
              <th class="num">合计</th>
              <th class="num">今日</th>
              <th>配额</th>
              <th>最后活跃</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in visible" :key="row.key">
              <td>
                <div class="row" style="gap: 6px">
                  <strong>{{ row.name }}</strong>
                  <span class="mono-xs muted">{{ row.key.slice(0, 8) }}****</span>
                </div>
              </td>
              <td class="num mono-sm">{{ fmtNum(row.usage.requests) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.inputTokens) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.outputTokens) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.cacheCreationTokens ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.cacheReadTokens ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtCompact(totalTokensOf(row)) }}</td>
              <td class="num mono-sm">{{ fmtNum(row.today.requests) }}</td>
              <td>
                <div class="stack-xs">
                  <div
                    v-for="[suffix, cell] in quotaCells(row).slice(0, 2)"
                    :key="suffix"
                    class="row"
                    style="gap: 6px"
                  >
                    <span class="mono-xs muted">{{ suffix }}</span>
                    <QuotaBar :pct="cell.pct" :label="suffix" />
                  </div>
                  <span v-if="quotaCells(row).length > 2" class="mono-xs muted"
                    >+{{ quotaCells(row).length - 2 }} 方案</span
                  >
                  <span v-if="quotaCells(row).length === 0" class="mono-xs muted"
                    >未分配额度池</span
                  >
                </div>
              </td>
              <td class="small muted">{{ row.lastActive ? ago(row.lastActive) : '—' }}</td>
            </tr>
            <tr v-if="visible.length === 0">
              <td colspan="10" class="muted small">没有符合条件的用户</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
