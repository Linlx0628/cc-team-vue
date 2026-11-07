<script setup lang="ts">
import { computed } from 'vue'

import type { StatsPayload } from '@/api/types'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { fmtBytes, fmtCompact, fmtNum } from '@/utils/format'

import {
  type DashboardFilters,
  clientDistribution,
  hourModelSeries,
  hourSeries,
  horizontalChart,
  modelDistribution,
  profileSeries,
  summaryCards,
  trendChart,
  userDistribution,
  userLabel,
} from '../helpers'

const props = defineProps<{
  stats?: StatsPayload
  filters: DashboardFilters
  refreshTick: number
}>()

const cards = computed(() => summaryCards(props.stats, props.filters))
const trend = computed(() => trendChart(props.stats, props.filters))
const users = computed(() => userDistribution(props.stats, props.filters))
const clients = computed(() => clientDistribution(props.stats, props.filters))
const models = computed(() => modelDistribution(props.stats, props.filters, 'model'))
const modelProfile = computed(() => modelDistribution(props.stats, props.filters, 'modelProfile'))
const hours = computed(() => hourSeries(props.stats, props.filters))
const hourModels = computed(() => hourModelSeries(props.stats, props.filters))
const profiles = computed(() => profileSeries(props.stats, props.filters))

const userChart = computed(() => horizontalChart(users.value.slice(0, 12)))
const clientChart = computed(() => horizontalChart(clients.value.slice(0, 12)))
const modelDim = computed<'model' | 'modelProfile'>(() =>
  modelProfile.value.length > 0 ? 'modelProfile' : 'model',
)
const modelItems = computed(() =>
  modelDim.value === 'modelProfile' ? modelProfile.value : models.value,
)
const modelChartData = computed(() => horizontalChart(modelItems.value.slice(0, 16)))
const modelChartHeight = computed(
  () => `${Math.max(3, Math.min(16, modelItems.value.length)) * 20 + 34}px`,
)

const hourChart = computed(() => ({
  data: {
    labels: hours.value.labels,
    datasets: [
      {
        type: 'bar' as const,
        label: '请求数',
        data: hours.value.rows.map((row) => row.requests),
        backgroundColor: 'rgba(47,110,80,.35)',
        borderColor: '#2f6e50',
        borderWidth: 1,
        borderRadius: 2,
        yAxisID: 'y',
      },
      {
        type: 'line' as const,
        label: '输入 Token',
        data: hours.value.rows.map((row) => row.inputTokens),
        borderColor: '#4a6fa5',
        backgroundColor: '#4a6fa5',
        pointRadius: 0,
        borderWidth: 1.6,
        tension: 0.3,
        yAxisID: 'y1',
      },
      {
        type: 'line' as const,
        label: '输出 Token',
        data: hours.value.rows.map((row) => row.outputTokens),
        borderColor: '#c2604f',
        backgroundColor: '#c2604f',
        pointRadius: 0,
        borderWidth: 1.6,
        tension: 0.3,
        yAxisID: 'y1',
      },
    ],
  },
  options: {
    plugins: {
      legend: {
        display: true,
        position: 'bottom',
        labels: { boxWidth: 10, padding: 8, font: { size: 10 } },
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } },
      y: { beginAtZero: true, position: 'left', title: { display: true, text: '请求数' } },
      y1: {
        beginAtZero: true,
        position: 'right',
        grid: { drawOnChartArea: false },
        title: { display: true, text: 'Token' },
        ticks: { callback: (value: number | string) => fmtCompact(Number(value)) },
      },
    },
  },
}))

const todayTop = computed(() =>
  Object.entries(props.stats?.users ?? {})
    .map(([key, user]) => ({ key, name: user.name || userLabel(props.stats, key), user }))
    .sort((a, b) => (b.user.totalRequests ?? 0) - (a.user.totalRequests ?? 0))
    .slice(0, 8),
)

const topModels = computed(() => models.value.slice(0, 8))
const dominantProfile = computed(
  () => [...profiles.value.data.datasets].sort((a, b) => sum(b) - sum(a))[0],
)
function sum(dataset: { data: unknown[] }): number {
  return dataset.data.reduce<number>((acc, value) => acc + Number(value ?? 0), 0)
}
</script>

<template>
  <div class="stack">
    <section class="metrics">
      <MetricCard
        label="今日用量"
        :value="fmtCompact(cards.todayUsage)"
        :sub="`${fmtNum(cards.todayRequests)} 次请求`"
      />
      <MetricCard label="今日请求" :value="fmtNum(cards.todayRequests)" sub="含全部客户端" />
      <MetricCard
        label="累计用量"
        :value="fmtCompact(cards.totalUsage)"
        :sub="`${fmtNum(cards.totalRequests)} 次请求`"
      />
      <MetricCard
        label="累计请求"
        :value="fmtNum(cards.totalRequests)"
        :sub="`活跃用户 ${cards.activeUsers}`"
      />
      <MetricCard
        label="今日错误"
        :value="fmtNum(cards.todayErrors)"
        :tone="cards.todayErrors > 0 ? 'warn' : 'default'"
        sub="最近 24h 内记录"
      />
      <MetricCard
        label="今日出网"
        :value="fmtBytes(cards.egress.upBytes)"
        :sub="`下行 ${fmtBytes(cards.egress.downBytes)}`"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2>Token 用量趋势</h2>
          <p class="card-sub">最近 30 个桶 · 含缓存写入与缓存命中</p>
        </div>
        <span class="badge plain">{{ filters.metric === 'requests' ? '请求数' : 'Token' }}</span>
      </header>
      <ChartCanvas
        type="bar"
        :data="trend.data"
        :options="trend.options"
        height="tall"
        aria-label="Token 用量趋势"
      />
    </section>

    <section class="grid-2">
      <article class="card">
        <header class="card-head">
          <div>
            <h2>用户分布</h2>
            <p class="card-sub">按用户聚合 · 含缓存</p>
          </div>
          <span class="badge plain">{{ fmtCompact(users.reduce((a, b) => a + b.value, 0)) }}</span>
        </header>
        <ChartCanvas
          v-if="userChart.data.labels?.length"
          type="bar"
          :data="userChart.data"
          :options="userChart.options"
          height="tall"
          aria-label="用户 Token 分布"
        />
        <EmptyState v-else text="当前筛选暂无用户数据" />
      </article>

      <article class="card">
        <header class="card-head">
          <div>
            <h2>模型请求分布</h2>
            <p class="card-sub">不含缓存 · 截断标签可在 tooltip 查看完整模型名</p>
          </div>
          <span class="badge plain">{{
            modelDim === 'modelProfile' ? '模型 × 方案' : '模型'
          }}</span>
        </header>
        <ChartCanvas
          v-if="modelChartData.data.labels?.length"
          type="bar"
          :data="modelChartData.data"
          :options="modelChartData.options"
          :height="modelChartHeight"
          aria-label="模型请求分布"
        />
        <EmptyState v-else text="当前筛选暂无模型数据" />
      </article>
    </section>

    <section class="grid-2">
      <article class="card">
        <header class="card-head">
          <div>
            <h2>24h 趋势</h2>
            <p class="card-sub">半小时粒度 · 左轴请求数 / 右轴 Token</p>
          </div>
        </header>
        <ChartCanvas
          type="bar"
          :data="hourChart.data"
          :options="hourChart.options"
          height="tall"
          aria-label="24 小时趋势"
        />
      </article>

      <article class="card">
        <header class="card-head">
          <div>
            <h2>24h 模型使用</h2>
            <p class="card-sub">Top 6 模型 + 其他</p>
          </div>
        </header>
        <ChartCanvas
          v-if="hourModels"
          type="line"
          :data="hourModels.data"
          :options="hourModels.options"
          height="tall"
          aria-label="24 小时模型使用"
        />
        <EmptyState v-else text="今日暂无模型小时数据" />
      </article>
    </section>

    <section class="grid-2">
      <article class="card">
        <header class="card-head">
          <div>
            <h2>方案请求情况</h2>
            <p class="card-sub">
              最近 30 个桶 · 堆叠视图，{{
                dominantProfile ? `当前领先：${dominantProfile.label}` : '暂无数据'
              }}
            </p>
          </div>
        </header>
        <ChartCanvas
          v-if="profiles.data.datasets.length"
          type="bar"
          :data="profiles.data"
          :options="profiles.options"
          height="tall"
          aria-label="方案请求情况"
        />
        <EmptyState v-else text="当前筛选暂无方案数据" />
      </article>

      <article class="card">
        <header class="card-head">
          <div>
            <h2>客户端与用量速览</h2>
            <p class="card-sub">客户端占比与今日活跃用户</p>
          </div>
        </header>
        <div class="grid-2" style="gap: 16px">
          <div>
            <h3 class="small muted">客户端分布</h3>
            <ul class="list compact-list">
              <li
                v-for="client in clientChart.data.labels ?? []"
                :key="String(client)"
                class="row-between"
              >
                <span>{{ client }}</span>
                <span class="mono-sm">{{
                  fmtCompact(
                    clientChart.data.datasets[0]?.data?.[
                      (clientChart.data.labels ?? []).indexOf(client)
                    ] as number,
                  )
                }}</span>
              </li>
            </ul>
            <EmptyState v-if="!clientChart.data.labels?.length" text="暂无客户端数据" />
          </div>
          <div>
            <h3 class="small muted">今日用户排行</h3>
            <ul class="list compact-list">
              <li v-for="user in todayTop" :key="user.key" class="row-between">
                <span>{{ user.name }}</span>
                <span class="mono-sm">{{ fmtCompact(user.user.totalRequests) }} 请求</span>
              </li>
            </ul>
            <EmptyState v-if="!todayTop.length" text="暂无用户数据" />
          </div>
        </div>
        <div class="divider" />
        <div class="row-between small">
          <span class="muted">模型 Top 3 / 方案用量</span>
          <span>
            <template v-if="topModels.length">
              <span class="mono-sm">{{
                topModels.map((m) => `${m.label} (${fmtCompact(m.value)})`).join(' · ')
              }}</span>
            </template>
            <span v-else class="muted">暂无</span>
          </span>
        </div>
      </article>
    </section>
  </div>
</template>
