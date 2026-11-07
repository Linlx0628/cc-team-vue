<template>
  <section class="section">
    <article class="card">
      <header class="card-head">
        <div>
          <h2>会话使用情况</h2>
          <p class="muted">按会话聚合缓存率、每轮新输入与失败率，用于优化上下文使用</p>
        </div>
        <div class="seg">
          <button
            v-for="option in rangeOptions"
            :key="option.value"
            class="seg-btn"
            :class="{ 'is-active': range === option.value }"
            @click="range = option.value"
          >
            {{ option.label }}
          </button>
        </div>
      </header>

      <div class="metrics">
        <MetricCard label="会话数" :value="fmtNum(rows.length)" />
        <MetricCard
          label="平均缓存率"
          :value="fmtPercent(avgCacheRate)"
          :tone="
            avgCacheRate >= thresholds.cache_rate_good * 100
              ? 'ok'
              : avgCacheRate >= thresholds.cache_rate_warn * 100
                ? 'warn'
                : 'bad'
          "
        />
        <MetricCard label="平均每轮新输入" :value="fmtCompact(avgNewInput)" />
        <MetricCard label="平均失败率" :value="fmtPercent(avgFailRate, 2)" />
      </div>

      <table class="table">
        <thead>
          <tr>
            <th>开始时间</th>
            <th>时长</th>
            <th>请求</th>
            <th>缓存率</th>
            <th>每轮新输入</th>
            <th>失败率</th>
            <th>评分</th>
            <th>模型 / 客户端</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <td class="mono">{{ row.start ? bjClock(row.start) : '—' }}</td>
            <td>{{ row.durationMs ? fmtDuration(row.durationMs) : '—' }}</td>
            <td>{{ fmtNum(row.requests ?? 0) }}</td>
            <td>{{ row.cacheRate === undefined ? '—' : fmtPercent(row.cacheRate * 100) }}</td>
            <td>{{ row.newInputPerTurn === undefined ? '—' : fmtCompact(row.newInputPerTurn) }}</td>
            <td>{{ row.failRate === undefined ? '—' : fmtPercent(row.failRate * 100, 2) }}</td>
            <td>
              <span class="badge" :class="statusTone(row.grade)">{{
                row.gradeLabel ?? statusLabel(row.grade)
              }}</span>
            </td>
            <td class="muted">{{ row.model ?? '—' }} · {{ clientLabel(row.client) }}</td>
          </tr>
          <tr v-if="rows.length === 0">
            <td colspan="8" class="muted">所选区间暂无会话</td>
          </tr>
        </tbody>
      </table>
      <p class="muted">
        参考阈值：缓存率 ≥ {{ fmtPercent(thresholds.cache_rate_good * 100) }} 良好，低于
        {{ fmtPercent(thresholds.cache_rate_warn * 100) }} 需关注； 每轮新输入 ≤
        {{ fmtCompact(thresholds.new_input_good) }} 为佳，>
        {{ fmtCompact(thresholds.new_input_bad) }} 偏大。
      </p>
    </article>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { getMyActivity } from '@/api/endpoints'
import { clientLabel, fmtCompact, fmtDuration, fmtNum, fmtPercent } from '@/utils/format'
import { bjClock } from '@/utils/time'
import MetricCard from '@/components/ui/MetricCard.vue'
import { statusLabel, statusTone } from '../helpers'

const rangeOptions = [
  { value: 'week', label: '本周' },
  { value: 'today', label: '今日' },
  { value: 'month', label: '本月' },
]
const range = ref('week')

const query = useQuery({
  queryKey: ['my-activity', range],
  queryFn: () => getMyActivity(range.value),
})

const rows = computed(() => query.data.value?.rows ?? [])
const thresholds = computed(
  () =>
    query.data.value?.thresholds ?? {
      cache_rate_good: 0.9,
      cache_rate_warn: 0.8,
      new_input_good: 3000,
      new_input_bad: 8000,
    },
)

function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
}
const avgCacheRate = computed(() => average(rows.value.map((row) => row.cacheRate ?? 0)) * 100)
const avgNewInput = computed(() => average(rows.value.map((row) => row.newInputPerTurn ?? 0)))
const avgFailRate = computed(() => average(rows.value.map((row) => row.failRate ?? 0)) * 100)
</script>
