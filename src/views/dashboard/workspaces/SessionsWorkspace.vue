<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { computed, ref, watch } from 'vue'

import { getSessions } from '@/api/endpoints'
import type { SessionRow } from '@/api/types'
import { usePageVisible } from '@/app/usePageVisible'
import EmptyState from '@/components/ui/EmptyState.vue'
import { fmtCompact, fmtNum, fmtPercent, fmtRatio } from '@/utils/format'
import { bjClock } from '@/utils/time'

const props = defineProps<{ refreshTick: number; user?: string }>()

const { pageVisible } = usePageVisible()
const range = ref<'week' | '7d' | '30d'>('week')
const selectedUser = ref('')

interface UserAggregate {
  key: string
  label: string
  sessions: number
  requests: number
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheCreationTokens: number
  tokens: number
}

const query = useQuery({
  queryKey: computed(() => ['sessions', range.value, props.user ?? '', props.refreshTick]),
  queryFn: () => getSessions(range.value, props.user ?? '', 500),
  refetchInterval: computed(() => (pageVisible.value ? 60_000 : false)),
})

const data = computed(() => query.data.value)
const rows = computed(() => data.value?.rows ?? [])
const thresholds = computed(() => data.value?.thresholds)

watch(
  () => props.user,
  () => {
    selectedUser.value = ''
  },
)

/** userKey 已由后端掩码，只用作前端分组/筛选标识。 */
function rowKey(row: SessionRow): string {
  return row.userKey || row.user || row.user_name || '未知成员'
}

function rowLabel(row: SessionRow): string {
  return row.user || row.user_name || rowKey(row)
}

function rowTotal(row: SessionRow): number {
  if (typeof row.totalTokens === 'number' && row.totalTokens > 0) return row.totalTokens
  return (row.inputTokens ?? 0) + (row.outputTokens ?? 0)
}

function cacheRateOf(row: {
  inputTokens?: number
  cacheReadTokens?: number
  cacheCreationTokens?: number
}): number | null {
  const input = row.inputTokens ?? 0
  const cacheRead = row.cacheReadTokens ?? 0
  const denominator = cacheRead + input
  return denominator > 0 ? cacheRead / denominator : null
}

function perTurnOf(row: { inputTokens?: number; requests?: number }): number | null {
  const requests = row.requests ?? 0
  return requests > 0 ? (row.inputTokens ?? 0) / requests : null
}

const userRows = computed<UserAggregate[]>(() => {
  const map = new Map<string, UserAggregate>()
  for (const row of rows.value) {
    const key = rowKey(row)
    const agg =
      map.get(key) ??
      ({
        key,
        label: rowLabel(row),
        sessions: 0,
        requests: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheCreationTokens: 0,
        tokens: 0,
      } satisfies UserAggregate)
    agg.sessions += 1
    agg.requests += row.requests ?? 0
    agg.inputTokens += row.inputTokens ?? 0
    agg.outputTokens += row.outputTokens ?? 0
    agg.cacheReadTokens += row.cacheReadTokens ?? 0
    agg.cacheCreationTokens += row.cacheCreationTokens ?? 0
    agg.tokens += rowTotal(row)
    map.set(key, agg)
  }
  return [...map.values()].sort((a, b) => b.tokens - a.tokens)
})

const selectedLabel = computed(
  () => userRows.value.find((row) => row.key === selectedUser.value)?.label ?? '',
)

const visibleRows = computed(() =>
  selectedUser.value ? rows.value.filter((row) => rowKey(row) === selectedUser.value) : rows.value,
)

const totals = computed(() => {
  const summary = data.value?.summary
  const requestSum = rows.value.reduce((sum, row) => sum + (row.requests ?? 0), 0)
  const inputSum = rows.value.reduce((sum, row) => sum + (row.inputTokens ?? 0), 0)
  const cacheReadSum = rows.value.reduce((sum, row) => sum + (row.cacheReadTokens ?? 0), 0)
  const tokenSum = rows.value.reduce((sum, row) => sum + rowTotal(row), 0)
  return {
    users: summary?.users ?? userRows.value.length,
    sessions: summary?.sessions ?? rows.value.length,
    requests: summary?.requests ?? requestSum,
    tokens: summary?.tokens ?? tokenSum,
    cacheRate: cacheRateOf({ inputTokens: inputSum, cacheReadTokens: cacheReadSum }),
    perTurn: perTurnOf({ inputTokens: inputSum, requests: requestSum }),
  }
})

/** 服务端 summary 是全量口径，rows 有 limit；两者不一致时明确提示。 */
const partial = computed(
  () => Boolean(data.value?.truncated) || (data.value?.summary?.sessions ?? 0) > rows.value.length,
)

function selectUser(key: string): void {
  selectedUser.value = selectedUser.value === key ? '' : key
}

function clearDrill(): void {
  selectedUser.value = ''
}

function cacheTone(rate: number | null): string {
  if (rate === null) return ''
  if (rate >= (thresholds.value?.cache_rate_good ?? 0.9)) return 'ok'
  if (rate >= (thresholds.value?.cache_rate_warn ?? 0.8)) return 'warn'
  return 'bad'
}

function newInputTone(value: number | null): string {
  if (value === null) return ''
  if (value <= (thresholds.value?.new_input_good ?? 3000)) return 'ok'
  if (value <= (thresholds.value?.new_input_bad ?? 8000)) return 'warn'
  return 'bad'
}

function failTone(rate: number | undefined): string {
  if (rate === undefined) return ''
  if (rate < 0.1) return 'ok'
  if (rate < 0.3) return 'warn'
  return 'bad'
}

function gradeTone(grade: SessionRow['grade']): string {
  if (grade === 'good') return 'ok'
  if (grade === 'warn') return 'warn'
  if (grade === 'bad') return 'bad'
  return ''
}

function shortSession(value: string | undefined): string {
  if (!value) return '—'
  return value.length > 26 ? `${value.slice(0, 26)}…` : value
}
</script>

<template>
  <div class="stack">
    <section class="card">
      <header class="card-head">
        <div>
          <h2>会话使用情况</h2>
          <p class="card-sub">
            按「成员 + 会话」聚合（北京时间）；汇总为所选周期全量口径，明细表最多展示最近 500 条
          </p>
        </div>
        <div class="row" style="gap: 8px">
          <div class="seg">
            <button type="button" :class="{ on: range === 'week' }" @click="range = 'week'">
              本周
            </button>
            <button type="button" :class="{ on: range === '7d' }" @click="range = '7d'">
              近 7 天
            </button>
            <button type="button" :class="{ on: range === '30d' }" @click="range = '30d'">
              近 30 天
            </button>
          </div>
          <button class="btn btn-sm" type="button" @click="query.refetch()">刷新</button>
        </div>
      </header>

      <div v-if="query.isPending.value" class="skeleton" style="height: 160px" />
      <div v-else-if="query.isError.value" class="notice notice-bad">会话数据加载失败</div>
      <template v-else>
        <div class="sess-summary">
          <span
            >合计 <strong>{{ fmtNum(totals.sessions) }}</strong> 个会话 ·
            <strong>{{ fmtNum(totals.requests) }}</strong> 次请求 ·
            <strong>{{ fmtNum(totals.users) }}</strong> 位成员</span
          >
          <span class="muted">·</span>
          <span>
            缓存率
            <strong :class="`sess-tone-${cacheTone(totals.cacheRate)}`">
              {{ totals.cacheRate === null ? '—' : fmtRatio(totals.cacheRate) }}
            </strong>
          </span>
          <span class="muted">·</span>
          <span>
            单轮新增
            <strong :class="`sess-tone-${newInputTone(totals.perTurn)}`">
              {{ totals.perTurn === null ? '—' : `${fmtNum(Math.round(totals.perTurn))} token` }}
            </strong>
          </span>
          <span class="muted">·</span>
          <span
            >Token <strong>{{ fmtCompact(totals.tokens) }}</strong></span
          >
        </div>
        <p v-if="partial" class="small muted sess-partial">
          明细已截断：汇总数字来自服务端全量口径，下方用户聚合仅基于最近
          {{ fmtNum(rows.length) }} 条会话；需要完整用户聚合请后端返回 users[] 聚合表。
        </p>

        <EmptyState
          v-if="rows.length === 0"
          text="暂无会话数据"
          hint="会话统计保留 90 天；若刚切周期，请稍候或点击刷新。"
        />

        <template v-if="rows.length > 0">
          <div class="card-sub" style="margin: 14px 0 6px; display: flex; gap: 10px">
            <span class="eyebrow" style="margin: 0">用户聚合</span>
            <span class="muted small">点击行可下钻到该成员的会话流水</span>
            <button
              v-if="selectedUser"
              type="button"
              class="btn btn-xs"
              style="margin-left: auto"
              @click="clearDrill"
            >
              清除筛选
            </button>
          </div>
          <div class="table-wrap">
            <table class="table sess-user-table">
              <thead>
                <tr>
                  <th>成员</th>
                  <th class="num">会话</th>
                  <th class="num">请求</th>
                  <th class="num">Token</th>
                  <th class="num">缓存率</th>
                  <th class="num">单轮新增</th>
                  <th class="num">
                    失败率
                    <span class="sess-missing" title="后端 /api/sessions 未返回该字段">—</span>
                  </th>
                  <th class="num">
                    碎片 <span class="sess-missing" title="后端 /api/sessions 未返回该字段">—</span>
                  </th>
                  <th>
                    分档 <span class="sess-missing" title="后端 /api/sessions 未返回该字段">—</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in userRows"
                  :key="row.key"
                  class="sess-row"
                  :class="{ 'is-selected': selectedUser === row.key }"
                  tabindex="0"
                  @click="selectUser(row.key)"
                  @keydown.enter.prevent="selectUser(row.key)"
                  @keydown.space.prevent="selectUser(row.key)"
                >
                  <td>
                    <span class="sess-user">{{ row.label }}</span>
                    <span v-if="selectedUser === row.key" class="badge badge-info">筛选中</span>
                  </td>
                  <td class="num mono-sm">{{ fmtNum(row.sessions) }}</td>
                  <td class="num mono-sm">{{ fmtNum(row.requests) }}</td>
                  <td class="num mono-sm">{{ fmtCompact(row.tokens) }}</td>
                  <td class="num mono-sm" :class="`sess-tone-${cacheTone(cacheRateOf(row))}`">
                    {{ cacheRateOf(row) === null ? '—' : fmtRatio(cacheRateOf(row)) }}
                  </td>
                  <td class="num mono-sm" :class="`sess-tone-${newInputTone(perTurnOf(row))}`">
                    {{ perTurnOf(row) === null ? '—' : fmtNum(Math.round(perTurnOf(row) ?? 0)) }}
                  </td>
                  <td class="num mono-sm muted" title="后端未返回">—</td>
                  <td class="num mono-sm muted" title="后端未返回">—</td>
                  <td class="muted" title="后端未返回">—</td>
                </tr>
                <tr v-if="userRows.length === 0">
                  <td colspan="9" class="muted small">所选周期暂无会话数据</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="row-between" style="margin: 16px 0 6px">
            <div class="row" style="gap: 8px">
              <span class="eyebrow" style="margin: 0">会话流水</span>
              <span v-if="selectedUser" class="small muted">
                已筛选：{{ selectedLabel }} · {{ fmtNum(visibleRows.length) }} 条
              </span>
              <span v-else class="small muted">{{ fmtNum(visibleRows.length) }} 条</span>
            </div>
            <span class="small muted"
              >项目 / 工具调用 / 文件 / 净产出 / 失败率 / 碎片 / 分档 后端暂未返回（列内显示
              —）</span
            >
          </div>
          <div class="table-wrap">
            <table class="table sess-flow-table">
              <thead>
                <tr>
                  <th>成员</th>
                  <th>客户端</th>
                  <th>
                    项目 <span class="sess-missing" title="后端 /api/sessions 未返回该字段">—</span>
                  </th>
                  <th>会话</th>
                  <th>时段</th>
                  <th class="num">请求</th>
                  <th class="num">Token</th>
                  <th class="num">缓存率</th>
                  <th class="num">单轮新增</th>
                  <th class="num">
                    工具调用 <span class="sess-missing" title="后端未返回该字段">—</span>
                  </th>
                  <th class="num">
                    文件 <span class="sess-missing" title="后端未返回该字段">—</span>
                  </th>
                  <th class="num">
                    净产出 <span class="sess-missing" title="后端未返回该字段">—</span>
                  </th>
                  <th class="num">
                    失败率 <span class="sess-missing" title="后端未返回该字段">—</span>
                  </th>
                  <th class="num">
                    分档 <span class="sess-missing" title="后端未返回该字段">—</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, index) in visibleRows" :key="row.id ?? index">
                  <td class="nowrap">{{ rowLabel(row) }}</td>
                  <td class="small nowrap">{{ row.client || '—' }}</td>
                  <td class="muted" title="后端未返回项目维度">—</td>
                  <td class="mono-sm sess-session" :title="row.session || ''">
                    {{ shortSession(row.session ?? (row.id != null ? String(row.id) : '')) }}
                  </td>
                  <td class="mono-sm nowrap">
                    {{ bjClock(row.start ?? row.time ?? row.date ?? '') }}
                    <span class="muted">→</span>
                    {{ bjClock(row.end ?? row.time ?? row.date ?? '') }}
                  </td>
                  <td class="num mono-sm">{{ fmtNum(row.requests ?? 0) }}</td>
                  <td class="num mono-sm">{{ fmtCompact(rowTotal(row)) }}</td>
                  <td class="num mono-sm" :class="`sess-tone-${cacheTone(cacheRateOf(row))}`">
                    {{ cacheRateOf(row) === null ? '—' : fmtRatio(cacheRateOf(row)) }}
                  </td>
                  <td class="num mono-sm" :class="`sess-tone-${newInputTone(perTurnOf(row))}`">
                    {{ perTurnOf(row) === null ? '—' : fmtNum(Math.round(perTurnOf(row) ?? 0)) }}
                  </td>
                  <td class="num mono-sm muted" title="后端未返回">—</td>
                  <td class="num mono-sm muted" title="后端未返回">—</td>
                  <td class="num mono-sm muted" title="后端未返回">—</td>
                  <td class="num mono-sm" :class="`sess-tone-${failTone(row.failRate)}`">
                    {{ row.failRate === undefined ? '—' : fmtRatio(row.failRate) }}
                  </td>
                  <td>
                    <span
                      v-if="row.grade && row.grade !== 'unknown'"
                      class="badge"
                      :class="`badge-${gradeTone(row.grade)}`"
                    >
                      {{ row.gradeLabel || row.grade }}
                    </span>
                    <span v-else class="muted">—</span>
                  </td>
                </tr>
                <tr v-if="visibleRows.length === 0">
                  <td colspan="14" class="muted small">
                    {{ selectedUser ? '该成员在所选周期没有会话记录' : '所选周期暂无会话数据' }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p class="small muted" style="margin-top: 8px">
            参考阈值：缓存命中率 ≥
            {{ fmtPercent((thresholds?.cache_rate_good ?? 0.9) * 100) }} 优、≥
            {{ fmtPercent((thresholds?.cache_rate_warn ?? 0.8) * 100) }} 关注；每轮新输入 ≤
            {{ fmtNum(thresholds?.new_input_good ?? 3000) }} 优、≥
            {{ fmtNum(thresholds?.new_input_bad ?? 8000) }} 偏高。Token 采用后端 total 口径（输入 +
            输出，不含缓存读写）。
            <span v-if="data?.note"> · {{ data.note }}</span>
          </p>
        </template>
      </template>
    </section>
  </div>
</template>

<style scoped>
.sess-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 9px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface-2, #fafafa);
  font-size: 12.5px;
}

.sess-partial {
  margin-top: 6px;
  color: var(--orange, #a1451c);
}

.sess-missing {
  margin-left: 2px;
  color: var(--dim2, #999);
  cursor: help;
}

.sess-tone-ok {
  color: var(--green, #16794a);
}

.sess-tone-warn {
  color: var(--orange, #a35a00);
}

.sess-tone-bad {
  color: var(--red, #b42318);
}

.sess-tone- {
  color: inherit;
}

.sess-row {
  cursor: pointer;
}

.sess-row:hover td {
  background: var(--surface-2, #fafafa);
}

.sess-row.is-selected td {
  background: color-mix(in srgb, var(--blue, #2563eb) 8%, transparent);
}

.sess-row.is-selected td:first-child {
  box-shadow: inset 3px 0 0 var(--blue, #2563eb);
}

.sess-user {
  font-weight: 600;
  margin-right: 6px;
}

.sess-session {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sess-flow-table {
  min-width: 1180px;
}
</style>
