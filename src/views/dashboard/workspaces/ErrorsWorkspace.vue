<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { clearErrors } from '@/api/endpoints'
import type { StatsErrorRow, StatsPayload } from '@/api/types'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import Pagination from '@/components/ui/Pagination.vue'
import { useUiStore } from '@/stores/ui'
import { copyText } from '@/utils/browser'
import { fmtNum } from '@/utils/format'
import { addDays, bjClock, bjDateStr, fmtBJ, todayBJ } from '@/utils/time'

import type { DashboardFilters } from '../helpers'

const props = defineProps<{ stats?: StatsPayload; filters: DashboardFilters }>()

type RangeKey = 'all' | '1h' | '24h' | '7d' | 'custom'

const RANGE_OPTIONS: Array<{ value: RangeKey; label: string }> = [
  { value: 'all', label: '全部时间' },
  { value: '1h', label: '近 1 小时' },
  { value: '24h', label: '近 24 小时' },
  { value: '7d', label: '近 7 天' },
  { value: 'custom', label: '自定义日期' },
]

const ui = useUiStore()
const PAGE_SIZE = 20
const page = ref(1)
const statusFilter = ref('')
const userFilter = ref('all')
const range = ref<RangeKey>('all')
const customFrom = ref(addDays(todayBJ(), -6))
const customTo = ref(todayBJ())
const clearing = ref(false)
const expanded = ref<string | number | null>(null)

const rows = computed(() => props.stats?.errors ?? [])
const userOptions = computed(() => [...new Set(rows.value.map((row) => row.user).filter(Boolean))])

/** 服务器时间可能是 RFC3339，也可能是 «YYYY-MM-DD HH:mm:ss»（UTC）。 */
function timeMs(value: string): number {
  if (!value) return Number.NaN
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
    ? `${value.replace(' ', 'T')}Z`
    : value
  return new Date(normalized).getTime()
}

function inRange(row: StatsErrorRow): boolean {
  if (range.value === 'all') return true
  if (range.value === 'custom') {
    const day = bjDateStr(row.time)
    if (!day) return true
    if (customFrom.value && day < customFrom.value) return false
    if (customTo.value && day > customTo.value) return false
    return true
  }
  const ms = timeMs(row.time)
  if (!Number.isFinite(ms)) return true
  const span =
    range.value === '1h' ? 3_600_000 : range.value === '24h' ? 86_400_000 : 7 * 86_400_000
  return Date.now() - ms <= span
}

const filtered = computed(() => {
  const keyword = statusFilter.value.trim()
  return rows.value.filter((row) => {
    if (!inRange(row)) return false
    if (keyword && String(row.statusCode) !== keyword) return false
    if (userFilter.value !== 'all' && row.user !== userFilter.value) return false
    return true
  })
})

const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)))
const pageRows = computed(() =>
  filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE),
)

const rangeLabel = computed(
  () => RANGE_OPTIONS.find((option) => option.value === range.value)?.label ?? '全部时间',
)
const hasActiveFilter = computed(
  () => range.value !== 'all' || statusFilter.value.trim() !== '' || userFilter.value !== 'all',
)

const affectedUsers = computed(
  () => new Set(rows.value.map((row) => row.user).filter(Boolean)).size,
)
const serverErrors = computed(() => rows.value.filter((row) => (row.statusCode ?? 0) >= 500).length)
const clientErrors = computed(
  () =>
    rows.value.filter((row) => (row.statusCode ?? 0) >= 400 && (row.statusCode ?? 0) < 500).length,
)
const latestTime = computed(() => rows.value[0]?.time ?? '')

watch([statusFilter, userFilter, range, customFrom, customTo], () => {
  page.value = 1
  expanded.value = null
})

watch(pageCount, (total) => {
  if (page.value > total) page.value = total
})

function statusBadge(code: number | undefined): string {
  if (!code) return 'badge badge-plain'
  if (code >= 500) return 'badge badge-bad'
  if (code === 429 || code === 403) return 'badge badge-warn'
  if (code >= 400) return 'badge badge-warn'
  return 'badge badge-plain'
}

async function clear(): Promise<void> {
  if (!window.confirm('确认清空全部错误记录？此操作不可恢复。')) return
  clearing.value = true
  try {
    const result = await clearErrors()
    ui.toast(`已清空 ${result.cleared ?? 0} 条错误记录`)
    page.value = 1
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '清空失败', 'error')
  } finally {
    clearing.value = false
  }
}

async function copy(row: StatsErrorRow): Promise<void> {
  const text = `[${fmtBJ(row.time)}] ${row.user} ${row.statusCode} ${row.model} ${row.path}\n${row.error}`
  const ok = await copyText(text)
  ui.toast(ok ? '已复制错误详情' : '复制失败', ok ? 'ok' : 'error')
}

function resetFilters(): void {
  range.value = 'all'
  statusFilter.value = ''
  userFilter.value = 'all'
  customFrom.value = addDays(todayBJ(), -6)
  customTo.value = todayBJ()
}

function rowKey(row: StatsErrorRow, index: number): string | number {
  return row.id ?? `${row.time}-${index}`
}

function toggleRow(row: StatsErrorRow, index: number): void {
  const key = rowKey(row, index)
  expanded.value = expanded.value === key ? null : key
}

function onPage(next: number): void {
  page.value = next
}
</script>

<template>
  <div class="stack ws">
    <section class="metrics">
      <MetricCard
        label="错误总数"
        :value="fmtNum(filtered.length)"
        :sub="`筛选后 · 全部 ${rows.length} 条（最多保留 200）`"
        :tone="filtered.length ? 'bad' : 'default'"
      />
      <MetricCard label="影响用户" :value="fmtNum(affectedUsers)" sub="有错误记录的用户数" />
      <MetricCard
        label="服务端错误"
        :value="fmtNum(serverErrors)"
        :tone="serverErrors ? 'bad' : 'ok'"
        sub="状态码 ≥ 500"
      />
      <MetricCard
        label="客户端错误"
        :value="fmtNum(clientErrors)"
        :tone="clientErrors ? 'warn' : 'default'"
        sub="状态码 400–499"
      />
      <MetricCard label="最近错误" :value="latestTime ? bjClock(latestTime) : '—'" sub="北京时间" />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">错误记录</h2>
          <p class="card-hint">
            服务端按状态码与用户记录错误样本 · 当前窗口：{{ rangeLabel }} · 点击行展开完整错误
          </p>
        </div>
        <div class="card-tools">
          <select v-model="range" class="select range-select" aria-label="时间范围">
            <option v-for="option in RANGE_OPTIONS" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
          <select v-model="userFilter" class="select" aria-label="按用户筛选">
            <option value="all">全部用户</option>
            <option v-for="user in userOptions" :key="user" :value="user">{{ user }}</option>
          </select>
          <input
            v-model="statusFilter"
            class="input status-input"
            placeholder="状态码过滤"
            aria-label="状态码过滤"
          />
          <button v-if="hasActiveFilter" class="btn btn-xs" type="button" @click="resetFilters">
            重置筛选
          </button>
          <button
            class="btn btn-sm btn-danger"
            type="button"
            :disabled="clearing || rows.length === 0"
            @click="clear"
          >
            {{ clearing ? '清空中…' : '清空错误' }}
          </button>
        </div>
      </header>

      <div v-if="range === 'custom'" class="row custom-range">
        <label class="field">
          <span>开始日期</span>
          <input v-model="customFrom" class="input" type="date" :max="customTo || undefined" />
        </label>
        <label class="field">
          <span>结束日期</span>
          <input v-model="customTo" class="input" type="date" :min="customFrom || undefined" />
        </label>
        <span class="small muted">按北京时间自然日筛选（含首尾两天）</span>
      </div>

      <template v-if="pageRows.length">
        <div class="table-wrap">
          <table class="table errors-table">
            <thead>
              <tr>
                <th class="time-col">时间</th>
                <th>用户</th>
                <th class="num">状态码</th>
                <th>模型</th>
                <th>路径</th>
                <th>错误</th>
                <th class="num">次数</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <template v-for="(row, index) in pageRows" :key="rowKey(row, index)">
                <tr
                  class="error-row"
                  :class="{ open: expanded === rowKey(row, index) }"
                  tabindex="0"
                  @click="toggleRow(row, index)"
                  @keydown.enter="toggleRow(row, index)"
                >
                  <td class="mono-sm nowrap">{{ bjClock(row.time) }}</td>
                  <td>{{ row.user || '—' }}</td>
                  <td class="num">
                    <span class="badge" :class="statusBadge(row.statusCode).replace('badge ', '')">
                      {{ row.statusCode || '—' }}
                    </span>
                  </td>
                  <td class="mono-sm">{{ row.model || '—' }}</td>
                  <td class="mono-sm small path-cell" :title="row.path">{{ row.path || '—' }}</td>
                  <td class="small error-cell" :title="row.error">{{ row.error || '—' }}</td>
                  <td class="num mono-sm">{{ fmtNum(row.count ?? 1) }}</td>
                  <td class="nowrap small">
                    <span class="link">{{
                      expanded === rowKey(row, index) ? '收起' : '展开'
                    }}</span>
                  </td>
                </tr>
                <tr v-if="expanded === rowKey(row, index)" class="error-detail-row">
                  <td colspan="8">
                    <div class="error-detail">
                      <div class="error-detail-meta">
                        <span>北京时间 {{ fmtBJ(row.time) }}</span>
                        <span>用户 {{ row.user || '—' }}</span>
                        <span>状态码 {{ row.statusCode || '—' }}</span>
                        <span>模型 {{ row.model || '—' }}</span>
                        <span v-if="row.client">客户端 {{ row.client }}</span>
                        <span v-if="row.count">出现 {{ fmtNum(row.count) }} 次</span>
                      </div>
                      <p class="error-detail-path mono-sm">{{ row.path || '—' }}</p>
                      <pre class="error-detail-body">{{ row.error || '（无错误正文）' }}</pre>
                      <div class="row-between">
                        <span class="small muted">完整错误正文，未做截断</span>
                        <button class="btn btn-xs" type="button" @click.stop="copy(row)">
                          复制详情
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </template>
      <EmptyState
        v-else-if="rows.length === 0"
        text="最近没有捕获错误"
        hint="错误记录会在请求失败时自动写入，最多保留 7 天；可先用「测试连接」确认上游可用。"
      />
      <EmptyState
        v-else
        text="没有符合筛选条件的错误"
        :hint="
          range !== 'all'
            ? `当前窗口「${rangeLabel}」内没有错误；切回「全部时间」或放宽日期范围。`
            : '清除状态码或用户筛选后查看全部记录。'
        "
      />
      <Pagination
        v-if="filtered.length"
        :page="page"
        :page-size="PAGE_SIZE"
        :total="filtered.length"
        @change="onPage"
      />
    </section>
  </div>
</template>

<style scoped>
.ws {
  gap: 16px;
}

.ws .card {
  min-width: 0;
}

.ws .card-head {
  flex-wrap: wrap;
}

.card-tools .select {
  flex: 0 0 180px;
  width: 180px;
}

.card-tools .range-select {
  flex: 0 0 140px;
  width: 140px;
}

.status-input {
  width: 120px;
}

.custom-range {
  gap: 12px;
  align-items: flex-end;
  margin-bottom: 12px;
}

.custom-range .field {
  flex: 0 0 160px;
}

.time-col {
  min-width: 92px;
}

.path-cell {
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.error-cell {
  max-width: 360px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.error-row {
  cursor: pointer;
}

.error-row:hover td {
  background: var(--surface-subtle);
}

.error-row.open td {
  background: var(--surface-subtle);
}

.error-detail-row td {
  padding: 0;
  background: var(--surface-subtle);
}

.error-detail {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  border-top: 1px dashed var(--border);
}

.error-detail-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  color: var(--dim);
  font-size: 12px;
}

.error-detail-path {
  margin: 0;
  color: var(--dim);
}

.error-detail-body {
  max-height: 260px;
  margin: 0;
  padding: 10px 12px;
  overflow: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
