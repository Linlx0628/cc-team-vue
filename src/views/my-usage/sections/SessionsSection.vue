<template>
  <section class="section">
    <article class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">按会话汇总</h2>
          <p class="card-hint">
            按 Claude Code 会话聚合请求、Token 与缓存命中率，用于优化上下文使用
          </p>
        </div>
        <div class="seg">
          <button
            v-for="option in rangeOptions"
            :key="option.value"
            :class="{ on: range === option.value }"
            @click="range = option.value"
          >
            {{ option.label }}
          </button>
        </div>
      </header>

      <div class="metrics">
        <MetricCard label="会话数" :value="fmtNum(summary.sessions)" :sub="rangeLabel" />
        <MetricCard label="请求数" :value="fmtNum(summary.requests)" />
        <MetricCard label="合计 Token" :value="fmtTokens(summary.tokens)" />
        <MetricCard
          label="缓存命中率"
          :value="fmtPercent(avgCacheRate, 1)"
          :tone="avgCacheRate >= 60 ? 'ok' : avgCacheRate >= 40 ? 'warn' : 'bad'"
        />
      </div>

      <div v-if="query.isLoading.value" class="skeleton skeleton-table" />
      <EmptyState
        v-else-if="rows.length === 0"
        text="所选区间暂无会话"
        hint="会话数据来自 usage_session 聚合，只有产生过请求的会话才会记录。"
      />
      <template v-else>
        <div class="table-wrap table-scroll">
          <table class="table">
            <thead>
              <tr>
                <th>最近活跃</th>
                <th>方案</th>
                <th>客户端</th>
                <th class="num">请求</th>
                <th class="num">输入</th>
                <th class="num">输出</th>
                <th class="num">缓存读</th>
                <th class="num">缓存写</th>
                <th class="num">天数</th>
                <th class="num">命中率</th>
                <th class="num">合计 Token</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in sortedRows" :key="row.session">
                <td class="mono" :title="row.firstSeen ? `首次 ${row.firstSeen}` : ''">
                  {{ formatTime(row.lastSeen) }}
                </td>
                <td>{{ row.profileName ?? row.profile ?? '—' }}</td>
                <td>{{ row.client ? clientLabel(row.client) : '—' }}</td>
                <td class="num">{{ fmtNum(row.requests) }}</td>
                <td class="num">{{ fmtTokens(row.inputTokens) }}</td>
                <td class="num">{{ fmtTokens(row.outputTokens) }}</td>
                <td class="num">{{ fmtTokens(row.cacheRead) }}</td>
                <td class="num">{{ fmtTokens(row.cacheWrite) }}</td>
                <td class="num">{{ fmtNum(row.days) }}</td>
                <td class="num">
                  {{
                    row.cacheRate === undefined || row.cacheRate === null
                      ? '—'
                      : fmtPercent(percentOf(row.cacheRate), 1)
                  }}
                </td>
                <td class="num">{{ fmtTokens(row.tokens) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="card-hint">
          {{
            note ||
            '会话按使用记录聚合，统计口径为北京时间；缓存命中率 = 缓存读取 /（输入 + 缓存读取）。'
          }}
        </p>
      </template>
    </article>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { getMyUsage } from '@/api/endpoints'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { fmtStamp, fmtTokens } from '../helpers'
import { clientLabel, fmtNum, fmtPercent } from '@/utils/format'
import { addDays, todayBJ, weekStart } from '@/utils/time'

interface SessionRowActual {
  session: string
  profile?: string
  profileName?: string
  client?: string
  requests: number
  inputTokens: number
  outputTokens: number
  cacheRead: number
  cacheWrite: number
  days: number
  firstSeen?: string
  lastSeen?: string
  cacheRate?: number
  tokens: number
}

const rangeOptions = [
  { value: 'today', label: '今日' },
  { value: 'week', label: '本周' },
  { value: 'month', label: '本月' },
]
const range = ref('today')

const rangeBounds = computed(() => {
  const today = todayBJ()
  if (range.value === 'today') return { start: today, end: today }
  if (range.value === 'week') {
    const start = weekStart(today)
    return { start, end: addDays(start, 6) }
  }
  return { start: `${today.slice(0, 7)}-01`, end: today }
})

const rangeLabel = computed(() => {
  const option = rangeOptions.find((item) => item.value === range.value)
  return option ? option.label : ''
})

const query = useQuery({
  queryKey: computed(() => ['my-sessions', range.value]),
  queryFn: async () => {
    const payload = await getMyUsage({
      section: 'sessions',
      start: rangeBounds.value.start,
      end: rangeBounds.value.end,
    })
    const raw = payload as Record<string, unknown>
    const list = Array.isArray(raw.rows) ? (raw.rows as SessionRowActual[]) : []
    return {
      rows: list,
      summary: (raw.summary as Record<string, number>) ?? {},
      note: typeof raw.note === 'string' ? raw.note : '',
    }
  },
})

const rows = computed(() => query.data.value?.rows ?? [])
const note = computed(() => query.data.value?.note ?? '')
const summary = computed(() => ({
  sessions: query.data.value?.summary.sessions ?? rows.value.length,
  requests: query.data.value?.summary.requests ?? 0,
  tokens: query.data.value?.summary.tokens ?? 0,
}))

const sortedRows = computed(() =>
  [...rows.value].sort((a, b) => (b.lastSeen ?? '').localeCompare(a.lastSeen ?? '')),
)

/** 缓存命中率后端可能给 0..1 或 0..100，统一成百分比数值。 */
function percentOf(value: number): number {
  return value <= 1 ? value * 100 : value
}

const avgCacheRate = computed(() => {
  const totalTokens = rows.value.reduce((sum, row) => sum + (row.tokens || 0), 0)
  if (totalTokens > 0) {
    const read = rows.value.reduce((sum, row) => sum + (row.cacheRead || 0), 0)
    return (read / totalTokens) * 100
  }
  const values = rows.value.map((row) => percentOf(row.cacheRate ?? 0))
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
})

function formatTime(value?: string): string {
  if (!value) return '—'
  // 后端可能是 RFC3339，也可能是北京时间字符串。
  if (value.includes('T')) return fmtStamp(value)
  return value.slice(0, 16)
}
</script>

<style scoped>
.metrics {
  margin-bottom: 18px;
}
.skeleton-table {
  display: block;
  height: 160px;
}
.table-wrap.table-scroll {
  margin-bottom: 10px;
}
</style>
