<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { clearErrors } from '@/api/endpoints'
import type { StatsPayload } from '@/api/types'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import Pagination from '@/components/ui/Pagination.vue'
import { useUiStore } from '@/stores/ui'
import { copyText } from '@/utils/browser'
import { fmtNum } from '@/utils/format'
import { bjClock } from '@/utils/time'

import type { DashboardFilters } from '../helpers'

const props = defineProps<{ stats?: StatsPayload; filters: DashboardFilters }>()

const ui = useUiStore()
const PAGE_SIZE = 20
const page = ref(1)
const statusFilter = ref('')
const userFilter = ref('all')
const clearing = ref(false)

const rows = computed(() => props.stats?.errors ?? [])
const userOptions = computed(() => [...new Set(rows.value.map((row) => row.user).filter(Boolean))])
const filtered = computed(() => {
  const keyword = statusFilter.value.trim()
  return rows.value.filter((row) => {
    if (keyword && String(row.statusCode) !== keyword) return false
    if (userFilter.value !== 'all' && row.user !== userFilter.value) return false
    return true
  })
})
const pageRows = computed(() =>
  filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE),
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

watch([statusFilter, userFilter], () => {
  page.value = 1
})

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

async function copy(row: (typeof rows.value)[number]): Promise<void> {
  const text = `[${row.time}] ${row.user} ${row.statusCode} ${row.model} ${row.path}\n${row.error}`
  const ok = await copyText(text)
  ui.toast(ok ? '已复制错误详情' : '复制失败', ok ? 'ok' : 'error')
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
        :sub="`全部 ${rows.length} 条 · 最多保留 200 条`"
        :tone="rows.length ? 'bad' : 'default'"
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
          <p class="card-hint">最近 7 天 · 服务端按状态码与用户记录错误样本</p>
        </div>
        <div class="card-tools">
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

      <div v-if="pageRows.length" class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>时间</th>
              <th>用户</th>
              <th class="num">状态码</th>
              <th>模型</th>
              <th>路径</th>
              <th>错误</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in pageRows" :key="row.id">
              <td class="mono-sm nowrap">{{ bjClock(row.time) }}</td>
              <td>{{ row.user || '—' }}</td>
              <td class="num">
                <span class="badge badge-bad">{{ row.statusCode }}</span>
              </td>
              <td class="mono-sm">{{ row.model || '—' }}</td>
              <td class="mono-sm small path-cell" :title="row.path">{{ row.path || '—' }}</td>
              <td class="small error-cell" :title="row.error">{{ row.error }}</td>
              <td class="nowrap">
                <button class="btn btn-xs" type="button" @click="copy(row)">复制</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <EmptyState
        v-else-if="rows.length === 0"
        text="最近没有捕获错误"
        hint="错误记录会在请求失败时自动写入，最多保留 7 天；可先用「测试连接」确认上游可用。"
      />
      <EmptyState
        v-else
        text="没有符合筛选条件的错误"
        hint="清除状态码或用户筛选后查看全部记录。"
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

.status-input {
  width: 120px;
}

.path-cell {
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.error-cell {
  max-width: 420px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
