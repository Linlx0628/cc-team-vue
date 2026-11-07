<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { computed, ref } from 'vue'

import { getSessions } from '@/api/endpoints'
import type { SessionGrade } from '@/api/types'
import { usePageVisible } from '@/app/usePageVisible'
import EmptyState from '@/components/ui/EmptyState.vue'
import { fmtNum, fmtPercent, fmtDuration } from '@/utils/format'
import { bjClock } from '@/utils/time'

const props = defineProps<{ refreshTick: number; user?: string }>()

const { pageVisible } = usePageVisible()
const range = ref<'week' | '7d' | '30d'>('week')

const query = useQuery({
  queryKey: computed(() => ['sessions', range.value, props.user ?? '']),
  queryFn: () => getSessions(range.value, props.user ?? ''),
  refetchInterval: computed(() => (pageVisible.value ? 60_000 : false)),
})

const data = computed(() => query.data.value)
const rows = computed(() => data.value?.rows ?? [])
const thresholds = computed(() => data.value?.thresholds)

const gradeClass: Record<SessionGrade, string> = {
  good: 'ok',
  warn: 'warn',
  bad: 'bad',
  unknown: 'plain',
}

function gradeOf(grade?: SessionGrade): string {
  return gradeClass[grade ?? 'unknown'] ?? 'plain'
}
</script>

<template>
  <div class="stack">
    <section class="card">
      <header class="card-head">
        <div>
          <h2>会话使用情况</h2>
          <p class="card-sub">按会话统计缓存命中率、每轮新输入与失败率，自动评级</p>
        </div>
        <div class="row" style="gap: 8px">
          <div class="seg">
            <button
              type="button"
              class="seg-item"
              :class="{ 'is-active': range === 'week' }"
              @click="range = 'week'"
            >
              本周
            </button>
            <button
              type="button"
              class="seg-item"
              :class="{ 'is-active': range === '7d' }"
              @click="range = '7d'"
            >
              近 7 天
            </button>
            <button
              type="button"
              class="seg-item"
              :class="{ 'is-active': range === '30d' }"
              @click="range = '30d'"
            >
              近 30 天
            </button>
          </div>
          <button class="btn btn-sm" type="button" @click="query.refetch()">刷新</button>
        </div>
      </header>

      <div v-if="query.isPending.value" class="skeleton" style="height: 160px" />
      <div v-else-if="query.isError.value" class="notice bad">会话数据加载失败</div>
      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>开始时间</th>
              <th>用户</th>
              <th>客户端</th>
              <th>模型</th>
              <th class="num">请求</th>
              <th>时长</th>
              <th class="num">输入</th>
              <th class="num">输出</th>
              <th class="num">缓存命中率</th>
              <th class="num">每轮新输入</th>
              <th class="num">失败率</th>
              <th>评级</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in rows" :key="row.id ?? index">
              <td class="mono-sm">{{ bjClock(row.start ?? row.time ?? '') }}</td>
              <td>{{ row.user_name ?? row.user ?? '—' }}</td>
              <td class="small">{{ row.client ?? '—' }}</td>
              <td class="mono-sm">{{ row.model ?? '—' }}</td>
              <td class="num mono-sm">{{ fmtNum(row.requests ?? 0) }}</td>
              <td class="mono-sm">{{ row.durationMs ? fmtDuration(row.durationMs) : '—' }}</td>
              <td class="num mono-sm">{{ fmtNum(row.inputTokens ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtNum(row.outputTokens ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtPercent((row.cacheRate ?? 0) * 100) }}</td>
              <td class="num mono-sm">{{ fmtNum(row.newInputPerTurn ?? 0) }}</td>
              <td class="num mono-sm" :class="{ 'text-bad': (row.failRate ?? 0) > 0.2 }">
                {{ fmtPercent((row.failRate ?? 0) * 100) }}
              </td>
              <td>
                <span class="badge" :class="gradeOf(row.grade)">{{
                  row.gradeLabel ?? row.grade ?? '未知'
                }}</span>
              </td>
            </tr>
            <tr v-if="rows.length === 0">
              <td colspan="12" class="muted small">所选周期暂无会话数据</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="small muted" style="margin-top: 8px">
        评级阈值：缓存命中率 ≥ {{ fmtPercent((thresholds?.cache_rate_good ?? 0.9) * 100) }} 优、≥
        {{ fmtPercent((thresholds?.cache_rate_warn ?? 0.8) * 100) }} 良；每轮新输入 ≤
        {{ fmtNum(thresholds?.new_input_good ?? 3000) }} 优、≥
        {{ fmtNum(thresholds?.new_input_bad ?? 8000) }} 差。
        <span v-if="data?.note"> · {{ data.note }}</span>
      </p>
      <EmptyState
        v-if="!query.isPending.value && rows.length === 0"
        text="暂无会话数据"
        hint="会话统计保留 90 天。"
      />
    </section>
  </div>
</template>
