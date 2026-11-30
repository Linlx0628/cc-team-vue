<template>
  <section class="section">
    <article class="card">
      <header class="card-head">
        <div>
          <h2>请求明细</h2>
          <p class="muted">
            点数模式按请求逐条记录，可查看最近 90 天；分页加载，不自动轮询
          </p>
        </div>
        <div class="toolbar">
          <input v-model="date" class="input sm" type="date" :max="today" />
          <button class="btn ghost sm" @click="query.refetch()">刷新</button>
        </div>
      </header>

      <p v-if="query.isError.value" class="notice bad">
        {{ (query.error.value as Error)?.message }}
      </p>

      <template v-if="enabled === false">
        <div class="notice warn">
          <strong>当前为额度池模式，请求明细仅在点数模式记录。</strong>
          <p class="muted" style="margin: 6px 0 0">
            额度池模式按计权用量扣减额度，不产生点数明细；用量可在「概览」「用量分析」「会话使用情况」中查看。
          </p>
        </div>
        <EmptyState
          title="暂无点数请求明细"
          hint="切换到点数模式（由管理员在「点数预算」中配置）后即可查看逐条记录"
        />
      </template>

      <template v-else>
        <div class="metrics">
          <MetricCard
            label="区间扣点"
            :value="`${fmtPoints(summary.points ?? 0)} 点`"
            sub="按点数计费汇总"
          />
          <MetricCard
            label="计费计权"
            :value="fmtCompact(summary.billingWeightedTokens ?? 0)"
            sub="billing weighted tokens"
          />
          <MetricCard label="区间请求" :value="fmtNum(summary.requests ?? 0)" />
          <MetricCard
            label="明细条数"
            :value="fmtNum(total)"
            :sub="query.hasNextPage.value ? `已加载 ${rows.length} 条` : '已全部加载'"
          />
        </div>

        <table class="table">
          <thead>
            <tr>
              <th>时间</th>
              <th>类型</th>
              <th>客户端</th>
              <th>方案</th>
              <th>模型</th>
              <th>输入</th>
              <th>输出</th>
              <th>缓存读</th>
              <th>缓存写</th>
              <th>计权</th>
              <th>扣点</th>
              <th>倍率</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.id">
              <td class="mono">{{ row.time ? bjClock(row.time) : '—' }}</td>
              <td>{{ turnKindLabel(row.turnKind) }}</td>
              <td>{{ clientLabel(row.client) }}</td>
              <td>{{ row.profile ?? '—' }}</td>
              <td class="mono">{{ row.model ?? '—' }}</td>
              <td>{{ fmtCompact(row.inputTokens ?? 0) }}</td>
              <td>{{ fmtCompact(row.outputTokens ?? 0) }}</td>
              <td>{{ fmtCompact(row.cacheReadTokens ?? 0) }}</td>
              <td>{{ fmtCompact(row.cacheCreationTokens ?? 0) }}</td>
              <td>{{ fmtCompact(row.weightedTokens ?? row.billingWeightedTokens ?? 0) }}</td>
              <td>{{ fmtPoints(row.points ?? 0) }}</td>
              <td>{{ row.pointRate === undefined ? '—' : fmtRatio(row.pointRate) }}</td>
            </tr>
            <tr v-if="rows.length === 0 && !query.isPending.value">
              <td colspan="12" class="muted">当天暂无请求记录</td>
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
          <span class="muted">
            已加载 {{ rows.length }} / {{ total }} 条
            <template v-if="!query.hasNextPage.value">（已全部加载）</template>
          </span>
        </div>

        <p class="muted">
          仅记录点数模式下的成功请求；每次请求按「点数倍率」折算成点并计入当期预算，明细保留
          {{ retentionDays }} 天。额度池模式的请求不产生点数明细。
        </p>
      </template>
    </article>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useInfiniteQuery } from '@tanstack/vue-query'

import { getMyRequests } from '@/api/endpoints'
import { clientLabel, fmtCompact, fmtNum, fmtPoints, fmtRatio } from '@/utils/format'
import { bjClock, todayBJ } from '@/utils/time'
import MetricCard from '@/components/ui/MetricCard.vue'
import EmptyState from '@/components/ui/EmptyState.vue'

const today = todayBJ()
const date = ref(today)

const query = useInfiniteQuery({
  queryKey: ['my-requests', date],
  queryFn: ({ pageParam }: { pageParam: string | undefined }) =>
    getMyRequests(date.value, pageParam, 20),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => (lastPage.hasMore ? (lastPage.cursor ?? undefined) : undefined),
})

const firstPage = computed(() => query.data.value?.pages[0])
const rows = computed(() => query.data.value?.pages.flatMap((page) => page.items) ?? [])
const enabled = computed(() => firstPage.value?.enabled)
const summary = computed(() => firstPage.value?.summary ?? {})
const total = computed(() => firstPage.value?.total ?? rows.value.length)
const retentionDays = computed(() => firstPage.value?.retentionDays ?? 90)

function turnKindLabel(kind?: string): string {
  if (!kind) return '—'
  const map: Record<string, string> = {
    main: '主请求',
    primary: '主请求',
    request: '主请求',
    side: '子代理',
    subagent: '子代理',
    title: '标题生成',
    compact: '上下文压缩',
  }
  return map[kind] ?? kind
}
</script>
