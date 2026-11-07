<template>
  <div class="heatmap">
    <div class="heatmap-grid" role="img" aria-label="近一年用量热力图">
      <div v-for="(week, wi) in weeks" :key="wi" class="heatmap-week">
        <span
          v-for="cell in week"
          :key="cell.date"
          class="heatmap-cell"
          :style="{ background: heatTone(cell.total, thresholds) }"
          :title="`${cell.date} · ${fmtCompact(cell.total)} token · ${cell.requests} 次请求`"
        />
      </div>
    </div>
    <div class="heatmap-foot">
      <span class="muted"
        >近 371 天 · 活跃 {{ summary.activeDays }} 天 · 最长连续
        {{ summary.longestStreak }} 天</span
      >
      <span class="heat-legend">
        少
        <span
          v-for="tone in HEAT_TONES"
          :key="tone"
          class="heatmap-cell"
          :style="{ background: tone }"
        />
        多
      </span>
    </div>
    <p v-if="summary.maxDay" class="muted">
      峰值 {{ summary.maxDay.date }}：{{ fmtCompact(summary.maxDay.total) }} token
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import type { HeatmapData } from '@/api/types'
import { fmtCompact } from '@/utils/format'

import { HEAT_TONES, heatThresholds, heatTone } from './helpers'

const props = defineProps<{ heatmap: HeatmapData }>()

const thresholds = computed(() => heatThresholds(props.heatmap.days.map((day) => day.total)))
const summary = computed(() => props.heatmap.summary)

/** 371 天按周分列，列内按周一到周日补齐。 */
const weeks = computed(() => {
  const days = [...props.heatmap.days].sort((a, b) => a.date.localeCompare(b.date))
  const columns: { date: string; total: number; requests: number }[][] = []
  let current: { date: string; total: number; requests: number }[] = []
  for (const day of days) {
    const weekday = new Date(`${day.date}T00:00:00+08:00`).getUTCDay()
    const index = weekday === 0 ? 6 : weekday - 1
    if (index === 0 && current.length > 0) {
      columns.push(current)
      current = []
    }
    while (current.length < index) {
      current.push({ date: '', total: 0, requests: 0 })
    }
    current.push(day)
  }
  if (current.length > 0) columns.push(current)
  return columns
})
</script>
