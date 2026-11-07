<script setup lang="ts">
import { computed, ref } from 'vue'

import type { StatsPayload } from '@/api/types'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { fmtCompact, fmtNum, percentOf } from '@/utils/format'
import { PERIOD_LABELS } from '@/utils/time'

import { type DashboardFilters, profileAggregates, profileSeries } from '../helpers'

const props = defineProps<{ stats?: StatsPayload; filters: DashboardFilters }>()

const rows = computed(() => profileAggregates(props.stats, props.filters))
const chart = computed(() => profileSeries(props.stats, props.filters))
const total = computed(() =>
  rows.value.reduce((sum, row) => sum + row.usage.inputTokens + row.usage.outputTokens, 0),
)
const protocolFilter = ref<'all' | 'anthropic' | 'responses'>('all')
const visible = computed(() =>
  protocolFilter.value === 'all'
    ? rows.value
    : rows.value.filter((row) => row.protocol === protocolFilter.value),
)

function rowTokens(row: (typeof rows.value)[number]): number {
  return row.usage.inputTokens + row.usage.outputTokens
}

function billingLabel(value: string | undefined): string {
  if (value === 'coding_plan') return '编程套餐'
  if (value === 'token_plan') return 'Token 套餐'
  if (value === 'on_demand') return '按量付费'
  return value || '未设置'
}
</script>

<template>
  <div class="stack">
    <section class="card">
      <header class="card-head">
        <div>
          <h2>方案请求情况</h2>
          <p class="card-sub">
            最近 30 个{{ PERIOD_LABELS[filters.period] }}桶 · 堆叠视图，按方案拆分
          </p>
        </div>
        <div class="seg">
          <button
            type="button"
            class="seg-item"
            :class="{ 'is-active': protocolFilter === 'all' }"
            @click="protocolFilter = 'all'"
          >
            全部
          </button>
          <button
            type="button"
            class="seg-item"
            :class="{ 'is-active': protocolFilter === 'anthropic' }"
            @click="protocolFilter = 'anthropic'"
          >
            Anthropic
          </button>
          <button
            type="button"
            class="seg-item"
            :class="{ 'is-active': protocolFilter === 'responses' }"
            @click="protocolFilter = 'responses'"
          >
            OpenAI
          </button>
        </div>
      </header>
      <ChartCanvas
        v-if="chart.data.datasets.length"
        type="bar"
        :data="chart.data"
        :options="chart.options"
        height="tall"
        aria-label="方案请求情况"
      />
      <EmptyState v-else text="当前筛选暂无方案数据" />
    </section>

    <section class="grid-3">
      <article v-for="row in visible" :key="row.suffix" class="card profile-card">
        <header class="row-between">
          <div>
            <h3 style="margin: 0">{{ row.name }}</h3>
            <p class="small muted mono-sm">{{ row.suffix }}</p>
          </div>
          <span class="badge" :class="row.isDefault ? 'ok' : 'plain'">{{
            row.isDefault ? '默认' : billingLabel(row.billingType)
          }}</span>
        </header>
        <div class="metric-value small-metric">{{ fmtCompact(rowTokens(row)) }}</div>
        <p class="small muted">{{ fmtNum(row.usage.requests) }} 请求 · {{ row.members }} 位成员</p>
        <div class="row-between small">
          <span>{{ row.protocol === 'responses' ? 'OpenAI' : 'Anthropic' }}</span>
          <span class="mono-sm">{{ percentOf(rowTokens(row), total).toFixed(1) }}% 份额</span>
        </div>
        <span class="bar-track"
          ><span
            class="bar-fill"
            :style="{ width: `${Math.min(100, percentOf(rowTokens(row), total))}%` }"
        /></span>
      </article>
      <EmptyState v-if="visible.length === 0" text="暂无方案" />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2>方案明细</h2>
          <p class="card-sub">方案与额度池、费率、成员数汇总（配置变更请前往「设置」）</p>
        </div>
      </header>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>方案</th>
              <th>后缀</th>
              <th>协议</th>
              <th>计费类型</th>
              <th class="num">成员</th>
              <th class="num">请求数</th>
              <th class="num">输入</th>
              <th class="num">输出</th>
              <th class="num">缓存写入</th>
              <th class="num">缓存命中</th>
              <th class="num">合计</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in visible" :key="row.suffix">
              <td>
                <strong>{{ row.name }}</strong>
                <span v-if="row.isDefault" class="badge ok">默认</span>
              </td>
              <td class="mono-sm">{{ row.suffix }}</td>
              <td>{{ row.protocol === 'responses' ? 'OpenAI' : 'Anthropic' }}</td>
              <td>{{ billingLabel(row.billingType) }}</td>
              <td class="num mono-sm">{{ row.members }}</td>
              <td class="num mono-sm">{{ fmtNum(row.usage.requests) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.inputTokens) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.outputTokens) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.cacheCreationTokens ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtCompact(row.usage.cacheReadTokens ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtCompact(rowTokens(row)) }}</td>
            </tr>
            <tr v-if="visible.length === 0">
              <td colspan="11" class="muted small">暂无方案数据</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
