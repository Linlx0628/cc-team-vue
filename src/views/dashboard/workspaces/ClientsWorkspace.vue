<script setup lang="ts">
import { computed } from 'vue'

import type { StatsPayload } from '@/api/types'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { clientLabel, fmtCompact, fmtNum, percentOf } from '@/utils/format'

import { type DashboardFilters, dateInRange, userLabel, visibleUsers } from '../helpers'

const props = defineProps<{ stats?: StatsPayload; filters: DashboardFilters }>()

interface ClientUserRow {
  key: string
  name: string
  requests: number
  input: number
  output: number
  value: number
}

interface ClientRow {
  key: string
  label: string
  requests: number
  input: number
  output: number
  value: number
  users: ClientUserRow[]
}

/**
 * 客户端 × 用户两层聚合，对齐旧版 renderClientBoard：
 * 客户端组按合计降序，组内用户也按合计降序；Token 口径固定为输入+输出（不含缓存）。
 * 数据来自 /api/stats 的 dailyClients（date → user → client → usage），随主查询刷新。
 */
const rows = computed<ClientRow[]>(() => {
  const users = new Set(visibleUsers(props.stats, props.filters))
  const byClient = new Map<string, ClientRow>()
  for (const [date, perUser] of Object.entries(props.stats?.dailyClients ?? {})) {
    if (!dateInRange(date, props.filters)) continue
    for (const [userKey, perClient] of Object.entries(perUser)) {
      if (users.size > 0 && !users.has(userKey)) continue
      for (const [client, usage] of Object.entries(perClient)) {
        const row = byClient.get(client) ?? {
          key: client,
          label: clientLabel(client),
          requests: 0,
          input: 0,
          output: 0,
          value: 0,
          users: [],
        }
        row.requests += usage.requests ?? 0
        row.input += usage.inputTokens ?? 0
        row.output += usage.outputTokens ?? 0
        let member = row.users.find((item) => item.key === userKey)
        if (!member) {
          member = {
            key: userKey,
            name: userLabel(props.stats, userKey),
            requests: 0,
            input: 0,
            output: 0,
            value: 0,
          }
          row.users.push(member)
        }
        member.requests += usage.requests ?? 0
        member.input += usage.inputTokens ?? 0
        member.output += usage.outputTokens ?? 0
        byClient.set(client, row)
      }
    }
  }
  const list = [...byClient.values()]
  for (const row of list) {
    const isRequests = props.filters.metric === 'requests'
    row.value = isRequests ? row.requests : row.input + row.output
    row.users = row.users
      .map((user) => ({
        ...user,
        value: isRequests ? user.requests : user.input + user.output,
      }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'zh-Hans-CN'))
  }
  return list
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'zh-Hans-CN'))
})

const total = computed(() => rows.value.reduce((sum, row) => sum + row.value, 0))
const requestTotal = computed(() => rows.value.reduce((sum, row) => sum + row.requests, 0))
const userCount = computed(
  () => new Set(rows.value.flatMap((row) => row.users.map((u) => u.key))).size,
)
const top = computed(() => rows.value[0] ?? null)
const unknownCount = computed(
  () => rows.value.filter((row) => row.key === 'unknown' || row.label === '未识别').length,
)
const metricLabel = computed(() => (props.filters.metric === 'requests' ? '请求数' : 'Token'))

const chart = computed(() => ({
  data: {
    labels: rows.value.slice(0, 12).map((row) => row.label),
    datasets: [
      {
        label: metricLabel.value,
        data: rows.value.slice(0, 12).map((row) => row.value),
        backgroundColor: [
          '#2f6e50',
          '#4a6fa5',
          '#c2604f',
          '#c4a23a',
          '#7a6bb0',
          '#d4824a',
          '#4a9ba8',
          '#c47a99',
          '#6ba368',
          '#5a6bc4',
          '#8a6db5',
          '#5a9b8e',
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
      <MetricCard label="覆盖用户" :value="fmtNum(userCount)" sub="当前筛选口径" />
      <MetricCard label="总请求" :value="fmtNum(requestTotal)" sub="所选时间范围 · 全部客户端" />
      <MetricCard
        label="Top 客户端"
        :value="top?.label ?? '—'"
        :sub="top ? `${fmtCompact(top.value)} ${metricLabel}` : '暂无数据'"
      />
      <MetricCard
        label="Top 份额"
        :value="top ? `${percentOf(top.value, total).toFixed(1)}%` : '—'"
        sub="占当前筛选总量"
      />
      <MetricCard
        label="未识别客户端"
        :value="fmtNum(unknownCount)"
        sub="请求头缺失的客户端"
        :tone="unknownCount ? 'warn' : 'default'"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">客户端用量</h2>
          <p class="card-hint">
            按客户端聚合 · 客户端标识来自请求头（User-Agent / X-App /
            Originator），可能被客户端自报，未知客户端归入「未识别」
          </p>
        </div>
        <div class="card-tools">
          <span class="badge badge-plain">{{ rows.length }} 种客户端</span>
          <span class="badge badge-plain">{{ fmtCompact(total) }} {{ metricLabel }}合计</span>
        </div>
      </header>
      <ChartCanvas
        v-if="chart.data.labels.length"
        type="bar"
        :data="chart.data"
        :options="chart.options"
        height="300px"
        aria-label="客户端用量"
      />
      <p v-if="rows.length > 12" class="small muted chart-note">
        图表仅展示 Top 12 客户端，完整明细见下表。
      </p>
      <EmptyState
        v-if="rows.length === 0"
        text="当前筛选下没有客户端用量"
        hint="时间范围内没有带客户端标识的请求；放宽日期或用户筛选，或等待客户端上报请求头后重试。"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">客户端明细</h2>
          <p class="card-hint">
            按客户端 × 用户展开 · 组内与组间均按{{ metricLabel }}降序 · Token
            为输入+输出（不含缓存）
          </p>
        </div>
        <div class="card-tools">
          <span class="badge badge-plain">{{ rows.length }} 个客户端</span>
          <span class="badge badge-plain">{{ fmtNum(userCount) }} 位用户</span>
        </div>
      </header>
      <div v-if="rows.length" class="table-wrap">
        <table class="table clients-table">
          <thead>
            <tr>
              <th>客户端 / 用户</th>
              <th class="num">请求数</th>
              <th class="num">输入</th>
              <th class="num">输出</th>
              <th class="num">合计</th>
              <th class="num">占比</th>
              <th>份额</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="row in rows" :key="row.key">
              <tr class="client-group">
                <td>
                  <strong>{{ row.label }}</strong>
                  <span class="group-meta">{{ row.users.length }} 位用户</span>
                </td>
                <td class="num mono-sm">{{ fmtNum(row.requests) }}</td>
                <td class="num mono-sm">{{ fmtCompact(row.input) }}</td>
                <td class="num mono-sm">{{ fmtCompact(row.output) }}</td>
                <td class="num mono-sm">
                  <strong>{{ fmtCompact(row.value) }}</strong>
                </td>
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
              <tr v-for="user in row.users" :key="`${row.key}-${user.key}`" class="client-user">
                <td class="user-cell">
                  <span class="user-name">{{ user.name }}</span>
                  <span class="mono-xs muted" :title="user.key">{{ user.key.slice(0, 8) }}</span>
                </td>
                <td class="num mono-sm">{{ fmtNum(user.requests) }}</td>
                <td class="num mono-sm">{{ fmtCompact(user.input) }}</td>
                <td class="num mono-sm">{{ fmtCompact(user.output) }}</td>
                <td class="num mono-sm">{{ fmtCompact(user.value) }}</td>
                <td class="num mono-sm muted">{{ percentOf(user.value, total).toFixed(1) }}%</td>
                <td />
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      <EmptyState
        v-else
        text="暂无客户端明细"
        hint="当前时间范围内没有可归因到客户端的请求；客户端标识来自请求头，缺失时统一记为「未识别」。"
      />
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

.chart-note {
  margin: 8px 0 0;
}

.clients-table {
  min-width: 760px;
}

.client-group td {
  border-top: 1px solid var(--border);
  background: var(--surface-subtle);
}

.client-group:first-child td {
  border-top: 0;
}

.group-meta {
  margin-left: 8px;
  color: var(--dim);
  font-size: 11.5px;
  font-weight: 400;
}

.client-user .user-cell {
  padding-left: 26px;
}

.user-name {
  margin-right: 8px;
}

.mono-xs {
  font-family: var(--font-mono);
  font-size: 10.5px;
}

.share-cell {
  min-width: 160px;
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
