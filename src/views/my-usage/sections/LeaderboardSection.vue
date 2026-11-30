<template>
  <section class="section">
    <article class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">成员对比</h2>
          <p class="card-hint">
            {{ data?.hint || '按维度与时间窗口对比团队成员用量，仅统计达到样本门槛的成员' }}
          </p>
        </div>
        <div class="seg">
          <button
            v-for="window in LEADERBOARD_WINDOWS"
            :key="window.key"
            :class="{ on: currentWindow === window.key }"
            @click="currentWindow = window.key"
          >
            {{ window.label }}
          </button>
        </div>
      </header>

      <div class="tabs">
        <button
          v-for="dimension in dimensions"
          :key="dimension.key"
          :class="{ on: currentDimension === dimension.key }"
          :disabled="dimension.available === false"
          :title="dimension.available === false ? '当前版本暂未提供该维度' : ''"
          @click="currentDimension = dimension.key"
        >
          {{ dimension.label }}
        </button>
      </div>

      <p v-if="data?.cohort" class="cohort muted">
        活跃 {{ data.cohort.active ?? 0 }} 人 · 达标 {{ data.cohort.qualified ?? 0 }} 人 · 参与统计
        {{ data.cohort.total ?? 0 }} 人<template v-if="minRequests > 0">
          · 比率类维度需 ≥ {{ minRequests }} 次请求</template
        >
      </p>

      <p v-if="query.isError.value" class="notice notice-bad">
        {{ (query.error.value as Error)?.message }}
      </p>

      <div v-if="podium.length" class="podium">
        <article
          v-for="row in podium"
          :key="row.rank"
          class="podium-card"
          :class="`rank-${row.rank}`"
        >
          <span class="podium-rank">第 {{ row.rank }} 名</span>
          <strong>{{ row.name }}</strong>
          <span class="muted">{{ displayValue(row) }}</span>
        </article>
      </div>

      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>排名</th>
              <th>成员</th>
              <th>{{ data?.dimensionLabel || '数值' }}</th>
              <th>占比</th>
              <th>明细</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.rank" :class="{ 'is-me': row.isMe }">
              <td class="num">{{ row.rank }}</td>
              <td>
                {{ row.name }}<span v-if="row.isMe" class="badge badge-info me-badge">我</span>
              </td>
              <td class="num">{{ displayValue(row) }}</td>
              <td>
                <span class="share"
                  ><span class="share-fill" :style="{ width: `${percent(row.value)}%` }"
                /></span>
                {{ fmtPercent(percent(row.value), 1) }}
              </td>
              <td class="muted small">{{ detailText(row) }}</td>
            </tr>
            <tr v-if="rows.length === 0">
              <td colspan="5" class="table-empty">
                {{
                  data?.note || '当前窗口暂无达到样本门槛的成员；继续使用并产生更多请求后再来看。'
                }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="data?.note && rows.length > 0" class="card-hint">{{ data.note }}</p>
      <p v-if="data?.me" class="card-hint">
        我的排名：第 {{ data.me.rank }} 名 · {{ formatNumber(data.me.value) }} {{ unit }}
        <template v-if="!meListed">（未进入当前展示的榜单）</template>
      </p>
      <p v-else-if="!query.isLoading.value" class="card-hint">
        我暂未进入榜单：样本不足或本窗口暂无数据。
      </p>
    </article>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { LEADERBOARD_DIMENSIONS, LEADERBOARD_WINDOWS } from '@/api/types'
import type { LeaderboardRow } from '@/api/types'
import { getLeaderboard } from '@/api/endpoints'
import { fmtNum, fmtPercent } from '@/utils/format'
import { fmtTokens, leaderboardUnit } from '../helpers'

const currentDimension = ref<string>(LEADERBOARD_DIMENSIONS[0].key)
const currentWindow = ref<string>(LEADERBOARD_WINDOWS[1].key)

const query = useQuery({
  queryKey: ['leaderboard', currentDimension, currentWindow],
  queryFn: () => getLeaderboard(currentDimension.value, currentWindow.value),
})

const data = computed(() => query.data.value)
const allRows = computed(() => data.value?.rows ?? [])
const rows = computed(() => allRows.value)
const dimensions = computed<{ key: string; label: string; available?: boolean }[]>(() => {
  const list = data.value?.dimensions
  if (list && list.length > 0) {
    return list.map((item) => ({ key: item.key, label: item.label, available: item.available }))
  }
  return LEADERBOARD_DIMENSIONS.map((item) => ({ key: item.key, label: item.label }))
})
const unit = computed(() => data.value?.unit ?? leaderboardUnit(currentDimension.value))
const minRequests = computed(() => data.value?.sample?.minRequests ?? 0)
const meListed = computed(() => rows.value.some((row) => row.isMe))

/** 领奖台只展示达到样本门槛的成员（比率类维度后端会过滤，这里再兜一层）。 */
const podium = computed(() => rows.value.filter((row) => row.sampleOk !== false).slice(0, 3))

const maxValue = computed(() => Math.max(1, ...rows.value.map((row) => row.value)))

function percent(value: number): number {
  return Math.max(0, Math.min(100, (value / maxValue.value) * 100))
}

function formatNumber(value: number): string {
  return currentDimension.value === 'requests' ? fmtNum(value) : fmtTokens(value)
}

function displayValue(row: LeaderboardRow): string {
  if (currentDimension.value === 'cacheRate') {
    return `${fmtPercent(row.value, 1)}${row.sampleOk === false ? '（样本不足）' : ''}`
  }
  return `${formatNumber(row.value)} ${row.unit ?? unit.value}`
}

function detailText(row: LeaderboardRow): string {
  const detail = row.detail ?? {}
  const parts: string[] = []
  if (currentDimension.value === 'cacheRate') {
    if (detail.requests !== undefined) parts.push(`${fmtNum(detail.requests)} 次请求`)
    if (detail.activeDays !== undefined) parts.push(`${fmtNum(detail.activeDays)} 活跃天`)
    if (detail.tokens !== undefined) parts.push(`${fmtTokens(detail.tokens)} Token`)
  } else if (currentDimension.value === 'tokens') {
    if (detail.requests !== undefined) parts.push(`${fmtNum(detail.requests)} 次请求`)
    if (detail.cacheRead !== undefined) parts.push(`缓存读 ${fmtTokens(detail.cacheRead)}`)
    if (detail.activeDays !== undefined) parts.push(`${fmtNum(detail.activeDays)} 活跃天`)
  } else if (currentDimension.value === 'output') {
    if (detail.requests !== undefined) parts.push(`${fmtNum(detail.requests)} 次请求`)
    if (detail.tokens !== undefined) parts.push(`合计 ${fmtTokens(detail.tokens)}`)
  } else {
    if (detail.tokens !== undefined) parts.push(`${fmtTokens(detail.tokens)} Token`)
    if (detail.activeDays !== undefined) parts.push(`${fmtNum(detail.activeDays)} 活跃天`)
  }
  if (row.lowSample || row.sampleOk === false) parts.push('样本不足')
  return parts.join(' · ') || '—'
}
</script>

<style scoped>
.cohort {
  font-size: 12px;
  margin: 4px 0 8px;
}
.me-badge {
  margin-left: 6px;
}
.podium {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 16px 0;
}
.podium-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface-subtle);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.podium-card.rank-1 {
  background: var(--accent-soft);
  border-color: var(--accent);
}
.podium-rank {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--dim);
}
.is-me {
  background: var(--accent-soft);
}
.share {
  display: inline-block;
  width: 90px;
  height: 6px;
  border-radius: 3px;
  background: var(--surface-subtle);
  overflow: hidden;
  margin-right: 6px;
  vertical-align: middle;
}
.share-fill {
  display: block;
  height: 100%;
  background: var(--accent);
}
@media (max-width: 760px) {
  .podium {
    grid-template-columns: minmax(0, 1fr);
  }
  .share {
    width: 56px;
  }
}
</style>
