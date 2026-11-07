<template>
  <section class="section">
    <article class="card">
      <header class="card-head">
        <div>
          <h2>请求明细</h2>
          <p class="muted">按北京时间日期查看最近 90 天请求，分页加载不轮询</p>
        </div>
        <div class="toolbar">
          <input v-model="date" class="input sm" type="date" :max="today" />
          <button class="btn ghost sm" @click="query.refetch()">刷新</button>
        </div>
      </header>

      <p v-if="query.isError.value" class="notice bad">
        {{ (query.error.value as Error)?.message }}
      </p>

      <table class="table">
        <thead>
          <tr>
            <th>时间</th>
            <th>模型</th>
            <th>方案</th>
            <th>客户端</th>
            <th>输入</th>
            <th>输出</th>
            <th>缓存读</th>
            <th>点数</th>
            <th>耗时</th>
            <th>状态</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <td class="mono">{{ bjClock(row.time) }}</td>
            <td class="mono">{{ row.model ?? '—' }}</td>
            <td>{{ row.profile ?? '—' }}</td>
            <td>{{ clientLabel(row.client) }}</td>
            <td>{{ fmtCompact(row.inputTokens ?? 0) }}</td>
            <td>{{ fmtCompact(row.outputTokens ?? 0) }}</td>
            <td>{{ fmtCompact(row.cacheReadTokens ?? 0) }}</td>
            <td>{{ row.points === undefined ? '—' : fmtPoints(row.points) }}</td>
            <td>{{ row.durationMs ? fmtDuration(row.durationMs) : '—' }}</td>
            <td>
              <span
                class="badge"
                :class="row.statusCode && row.statusCode >= 400 ? 'bad' : 'plain'"
              >
                {{ row.statusCode ?? row.status ?? 'ok' }}
              </span>
            </td>
          </tr>
          <tr v-if="rows.length === 0 && !query.isPending.value">
            <td colspan="10" class="muted">当天暂无请求记录</td>
          </tr>
        </tbody>
      </table>

      <div class="toolbar">
        <button
          v-if="query.hasNextPage.value"
          class="btn ghost sm"
          :disabled="query.isFetchingNextPage.value"
          @click="query.fetchNextPage()"
        >
          {{ query.isFetchingNextPage.value ? '加载中…' : '加载更多' }}
        </button>
        <span class="muted">已加载 {{ rows.length }} 条</span>
      </div>
    </article>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useInfiniteQuery } from '@tanstack/vue-query'

import { getMyRequests } from '@/api/endpoints'
import { clientLabel, fmtCompact, fmtDuration, fmtPoints } from '@/utils/format'
import { bjClock, todayBJ } from '@/utils/time'

const today = todayBJ()
const date = ref(today)

const query = useInfiniteQuery({
  queryKey: ['my-requests', date],
  queryFn: ({ pageParam }: { pageParam: string | undefined }) =>
    getMyRequests(date.value, pageParam, 20),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => (lastPage.hasMore ? (lastPage.cursor ?? undefined) : undefined),
})

const rows = computed(() => query.data.value?.pages.flatMap((page) => page.items) ?? [])
</script>
