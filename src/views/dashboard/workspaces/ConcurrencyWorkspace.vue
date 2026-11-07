<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { computed, ref } from 'vue'

import { getConcurrency } from '@/api/endpoints'
import { usePageVisible } from '@/app/usePageVisible'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { fmtNum } from '@/utils/format'
import { bjClock } from '@/utils/time'

defineProps<{ refreshTick: number }>()

const { pageVisible } = usePageVisible()
const granularity = ref<'second' | 'minute'>('minute')
const window = ref('30m')

const query = useQuery({
  queryKey: computed(() => ['concurrency', granularity.value, window.value]),
  queryFn: () => getConcurrency(granularity.value, window.value),
  refetchInterval: computed(() =>
    pageVisible.value ? (granularity.value === 'second' ? 5_000 : 30_000) : false,
  ),
})

const data = computed(() => query.data.value)
const points = computed(() => data.value?.points ?? [])
const summary = computed(() => data.value?.summary)

const chartRows = computed(() => {
  if (points.value.length <= 900) return points.value
  const step = Math.ceil(points.value.length / 900)
  return points.value.filter((_, index) => index % step === 0)
})

const chart = computed(() => ({
  data: {
    labels: chartRows.value.map((point) => bjClock(point.t)),
    datasets: [
      {
        label: '平均并发',
        data: chartRows.value.map((point) => point.avg),
        borderColor: '#2f6e50',
        backgroundColor: 'rgba(47,110,80,.12)',
        fill: true,
        pointRadius: 0,
        borderWidth: 1.6,
        tension: 0.25,
      },
      {
        label: '峰值并发',
        data: chartRows.value.map((point) => point.peak),
        borderColor: '#c2604f',
        backgroundColor: '#c2604f',
        pointRadius: 0,
        borderWidth: 1.2,
        tension: 0.25,
      },
    ],
  },
  options: {
    plugins: {
      legend: { display: true, position: 'bottom', labels: { boxWidth: 10, padding: 8 } },
      tooltip: {
        callbacks: {
          title: (items: { label: string }[]) => items[0]?.label ?? '',
        },
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { maxTicksLimit: 10 } },
      y: { beginAtZero: true, title: { display: true, text: '并发数' } },
    },
  },
}))
</script>

<template>
  <div class="stack">
    <section class="metrics">
      <MetricCard
        label="当前并发"
        :value="fmtNum(data?.current ?? 0)"
        :tone="(data?.current ?? 0) > 5 ? 'warn' : 'default'"
        sub="实时活动请求"
      />
      <MetricCard label="平均并发" :value="(summary?.avg ?? 0).toFixed(2)" sub="所选窗口" />
      <MetricCard label="峰值并发" :value="fmtNum(summary?.peak ?? 0)" sub="所选窗口" />
      <MetricCard label="窗口请求数" :value="fmtNum(summary?.requests ?? 0)" sub="窗口内累计" />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2>并发监控</h2>
          <p class="card-sub">
            按{{ granularity === 'second' ? '秒' : '分钟' }}采样 · 超过 900 点自动降采样展示
          </p>
        </div>
        <div class="row" style="gap: 8px">
          <div class="seg">
            <button
              type="button"
              class="seg-item"
              :class="{ 'is-active': granularity === 'second' }"
              @click="granularity = 'second'"
            >
              秒级
            </button>
            <button
              type="button"
              class="seg-item"
              :class="{ 'is-active': granularity === 'minute' }"
              @click="granularity = 'minute'"
            >
              分钟级
            </button>
          </div>
          <select v-model="window" class="select">
            <option value="5m">近 5 分钟</option>
            <option value="30m">近 30 分钟</option>
            <option value="2h">近 2 小时</option>
            <option value="today">今日</option>
            <option value="7d">近 7 天</option>
            <option value="30d">近 30 天</option>
          </select>
          <button class="btn btn-sm" type="button" @click="query.refetch()">刷新</button>
        </div>
      </header>
      <div v-if="query.isPending.value" class="skeleton" style="height: 240px" />
      <div v-else-if="query.isError.value" class="notice bad">并发数据加载失败</div>
      <ChartCanvas
        v-else
        type="line"
        :data="chart.data"
        :options="chart.options"
        height="tall"
        aria-label="并发趋势"
      />
      <EmptyState v-if="points.length === 0" text="窗口内暂无并发采样" />
      <p class="small muted" style="margin-top: 8px">
        采样间隔：秒级 5 秒 / 分钟级 30 秒；页面隐藏时自动暂停轮询。
      </p>
    </section>
  </div>
</template>
