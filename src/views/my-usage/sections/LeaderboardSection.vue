<template>
  <section class="section">
    <article class="card">
      <header class="card-head">
        <div>
          <h2>排行榜</h2>
          <p class="muted">按维度与时间窗口对比团队成员用量，仅统计达到样本门槛的成员</p>
        </div>
        <div class="seg">
          <button
            v-for="window in LEADERBOARD_WINDOWS"
            :key="window.key"
            class="seg-btn"
            :class="{ 'is-active': currentWindow === window.key }"
            @click="currentWindow = window.key"
          >
            {{ window.label }}
          </button>
        </div>
      </header>

      <div class="tabs">
        <button
          v-for="dimension in LEADERBOARD_DIMENSIONS"
          :key="dimension.key"
          class="tab"
          :class="{ 'is-active': currentDimension === dimension.key }"
          @click="currentDimension = dimension.key"
        >
          {{ dimension.label }}
        </button>
      </div>

      <p v-if="query.isError.value" class="notice bad">
        {{ (query.error.value as Error)?.message }}
      </p>

      <div v-if="podium.length" class="podium">
        <article
          v-for="row in podium"
          :key="row.rank"
          class="podium-card"
          :class="`rank-${row.rank}`"
        >
          <span class="podium-rank">{{ row.rank }}</span>
          <strong>{{ row.name }}</strong>
          <span class="muted">{{ fmtCompact(row.value) }} {{ unit }}</span>
        </article>
      </div>

      <table class="table">
        <thead>
          <tr>
            <th>排名</th>
            <th>成员</th>
            <th>数值</th>
            <th>占比</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.rank" :class="{ 'is-me': row.isMe }">
            <td>{{ row.rank }}</td>
            <td>
              {{ row.name
              }}<span v-if="row.isMe" class="badge info" style="margin-left: 6px">我</span>
            </td>
            <td>{{ fmtCompact(row.value) }} {{ row.unit ?? unit }}</td>
            <td>
              <span class="share"
                ><span class="share-fill" :style="{ width: `${percent(row.value)}%` }"
              /></span>
              {{ fmtPercent(percent(row.value)) }}
            </td>
          </tr>
          <tr v-if="rows.length === 0">
            <td colspan="4" class="muted">暂无排行数据</td>
          </tr>
        </tbody>
      </table>
      <p v-if="data?.note" class="muted">{{ data.note }}</p>
      <p v-if="data?.me" class="muted">
        我的排名：第 {{ data.me.rank }} 名 · {{ fmtCompact(data.me.value) }} {{ unit }}
      </p>
    </article>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { LEADERBOARD_DIMENSIONS, LEADERBOARD_WINDOWS } from '@/api/types'
import { getLeaderboard } from '@/api/endpoints'
import { fmtCompact, fmtPercent } from '@/utils/format'
import { leaderboardUnit } from '../helpers'

const currentDimension = ref<string>(LEADERBOARD_DIMENSIONS[0].key)
const currentWindow = ref<string>(LEADERBOARD_WINDOWS[1].key)

const query = useQuery({
  queryKey: ['leaderboard', currentDimension, currentWindow],
  queryFn: () => getLeaderboard(currentDimension.value, currentWindow.value),
})

const data = computed(() => query.data.value)
const rows = computed(() => data.value?.rows ?? [])
const podium = computed(() => rows.value.slice(0, 3))
const unit = computed(() => leaderboardUnit(currentDimension.value))
const maxValue = computed(() => Math.max(1, ...rows.value.map((row) => row.value)))

function percent(value: number): number {
  return Math.max(0, Math.min(100, (value / maxValue.value) * 100))
}
</script>

<style scoped>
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
  width: 80px;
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
</style>
