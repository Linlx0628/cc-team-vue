<template>
  <div class="heatmap">
    <div class="heatmap-months" aria-hidden="true">
      <span
        v-for="(month, index) in monthSpans"
        :key="index"
        class="heatmap-month"
        :style="{ flexGrow: month.span, flexBasis: 0 }"
      >
        {{ month.span >= 2 ? month.label : '' }}
      </span>
    </div>
    <div class="heatmap-body">
      <div class="heatmap-weekdays" aria-hidden="true">
        <span>一</span>
        <span />
        <span>三</span>
        <span />
        <span>五</span>
        <span />
        <span>日</span>
      </div>
      <div class="heatmap-grid" role="img" aria-label="近一年用量热力图">
        <div v-for="(week, wi) in weeks" :key="wi" class="heatmap-week">
          <span
            v-for="(cell, ci) in week"
            :key="cell.date || `blank-${wi}-${ci}`"
            class="heatmap-cell"
            :class="{ 'is-blank': !cell.date, 'is-today': cell.date === today }"
            :style="cell.date ? { background: heatTone(cell.total, thresholds) } : undefined"
            :title="cell.date ? cellTitle(cell) : ''"
          />
        </div>
      </div>
    </div>
    <div class="heatmap-foot">
      <span class="muted">
        近 371 天 · 活跃 {{ summary.activeDays }} 天 · 最长连续 {{ summary.longestStreak }} 天 ·
        今日 {{ fmtTokens(todayTotal) }} Token
      </span>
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
    <p v-if="summary.maxDay" class="card-hint">
      峰值 {{ summary.maxDay.date }}：{{ fmtTokens(summary.maxDay.total) }} Token
      <span v-if="heatmap.summary && heatmap.summary.longestStreak === 0" class="heatmap-note">
        （后端未返回连续天数，当前由前端按活跃日推算）
      </span>
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import type { HeatmapData } from '@/api/types'

import { addDays, todayBJ } from '@/utils/time'

import { HEAT_TONES, fmtTokens, heatThresholds, heatTone } from './helpers'

interface Cell {
  date: string
  total: number
  requests: number
  weighted?: number
}

const props = withDefaults(defineProps<{ heatmap: HeatmapData }>(), {})

const today = todayBJ()

const byDate = computed(() => {
  const map = new Map<string, Cell>()
  for (const day of props.heatmap.days ?? []) {
    if (!day.date) continue
    map.set(day.date, {
      date: day.date,
      total: day.total ?? 0,
      requests: day.requests ?? 0,
      weighted: day.weighted,
    })
  }
  return map
})

/** 以今天为终点向前补齐 371 天，后端只返回活跃日。 */
const fullDays = computed<Cell[]>(() => {
  const end = props.heatmap.endDate || today
  const start = props.heatmap.startDate || addDays(end, -370)
  const days: Cell[] = []
  let cursor = start
  for (let index = 0; index < 400; index += 1) {
    const found = byDate.value.get(cursor)
    days.push(found ?? { date: cursor, total: 0, requests: 0 })
    if (cursor >= end) break
    cursor = addDays(cursor, 1)
  }
  return days
})

const thresholds = computed(() => heatThresholds(fullDays.value.map((day) => day.total)))

/** 371 天按周分列，列内按周一到周日补齐。 */
const weeks = computed<Cell[][]>(() => {
  const columns: Cell[][] = []
  let current: Cell[] = []
  for (const day of fullDays.value) {
    const weekday = weekdayIndex(day.date)
    if (weekday === 0 && current.length > 0) {
      columns.push(fillWeek(current))
      current = []
    }
    current.push(day)
  }
  if (current.length > 0) columns.push(fillWeek(current))
  return columns
})

function weekdayIndex(date: string): number {
  const value = new Date(`${date}T00:00:00+08:00`).getUTCDay()
  return value === 0 ? 6 : value - 1
}

function fillWeek(days: Cell[]): Cell[] {
  const filled: Cell[] = []
  const firstIndex = weekdayIndex(days[0]?.date ?? today)
  for (let index = 0; index < firstIndex; index += 1)
    filled.push({ date: '', total: 0, requests: 0 })
  filled.push(...days)
  while (filled.length < 7) filled.push({ date: '', total: 0, requests: 0 })
  return filled
}

/** 月份标签按周合并，span 用于让标签与下方周列对齐。 */
const monthSpans = computed(() => {
  const groups: { label: string; span: number }[] = []
  let lastMonth = ''
  for (const week of weeks.value) {
    const firstDated = week.find((cell) => cell.date)
    const month = firstDated?.date.slice(0, 7) ?? ''
    if (!month) continue
    if (month !== lastMonth) {
      groups.push({ label: `${Number(month.slice(5, 7))}月`, span: 1 })
      lastMonth = month
    } else {
      groups[groups.length - 1].span += 1
    }
  }
  return groups
})

const summary = computed(() => {
  const days = fullDays.value
  const activeDays = days.filter((day) => day.total > 0).length
  const totalTokens = days.reduce((sum, day) => sum + day.total, 0)
  let longestStreak = 0
  let streak = 0
  let maxDay: { date: string; total: number } | undefined
  for (const day of days) {
    if (day.total > 0) {
      streak += 1
      longestStreak = Math.max(longestStreak, streak)
    } else {
      streak = 0
    }
    if (!maxDay || day.total > maxDay.total) maxDay = { date: day.date, total: day.total }
  }
  return {
    activeDays: props.heatmap.summary?.activeDays || activeDays,
    totalTokens: props.heatmap.summary?.totalTokens || totalTokens,
    longestStreak: props.heatmap.summary?.longestStreak || longestStreak,
    maxDay: props.heatmap.summary?.maxDay ?? maxDay,
  }
})

const todayTotal = computed(() => byDate.value.get(today)?.total ?? 0)

function cellTitle(cell: Cell): string {
  const parts = [`${cell.date}`, `${fmtTokens(cell.total)} Token`, `${cell.requests} 次请求`]
  if (cell.weighted !== undefined) parts.push(`计权 ${fmtTokens(cell.weighted)}`)
  return parts.join(' · ')
}
</script>

<style scoped>
.heatmap {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
  padding-bottom: 2px;
}
.heatmap-months {
  display: flex;
  gap: 3px;
  margin-left: 22px;
  min-width: 0;
}
.heatmap-month {
  min-width: 0;
  font-size: 10px;
  line-height: 12px;
  color: var(--dim2);
  white-space: nowrap;
  overflow: hidden;
}
.heatmap-body {
  display: flex;
  gap: 6px;
  width: 100%;
  min-width: 0;
}
.heatmap-weekdays {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 9px;
  color: var(--dim2);
  width: 16px;
  flex: none;
}
.heatmap-weekdays span {
  height: 11px;
  line-height: 11px;
}
.heatmap-grid {
  display: flex;
  gap: 3px;
  flex: 1;
  min-width: 0;
}
.heatmap-week {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1;
  min-width: 0;
}
.heatmap-cell {
  width: 100%;
  height: auto;
  aspect-ratio: 1;
  border-radius: 2px;
  background: #e9e9e3;
  display: inline-block;
}
.heatmap-cell.is-blank {
  background: transparent;
}
.heatmap-cell.is-today {
  outline: 1.5px solid var(--accent);
  outline-offset: 1px;
}
.heatmap-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12px;
}
.heat-legend {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  color: var(--dim);
}
.heat-legend .heatmap-cell {
  width: 10px;
  height: 10px;
  aspect-ratio: auto;
}
.heatmap-note {
  color: var(--dim2);
}
</style>
