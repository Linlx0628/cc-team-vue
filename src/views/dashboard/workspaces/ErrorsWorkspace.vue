<script setup lang="ts">
import { computed, ref } from 'vue'

import { clearErrors } from '@/api/endpoints'
import type { StatsPayload } from '@/api/types'
import EmptyState from '@/components/ui/EmptyState.vue'
import Pagination from '@/components/ui/Pagination.vue'
import { useUiStore } from '@/stores/ui'
import { copyText } from '@/utils/browser'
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
  <div class="stack">
    <section class="card">
      <header class="card-head">
        <div>
          <h2>错误记录</h2>
          <p class="card-sub">最近 7 天 · 最多保留 200 条；服务端按状态码与用户记录错误样本</p>
        </div>
        <div class="row" style="gap: 8px">
          <select v-model="userFilter" class="select">
            <option value="all">全部用户</option>
            <option v-for="user in userOptions" :key="user" :value="user">{{ user }}</option>
          </select>
          <input
            v-model="statusFilter"
            class="input"
            style="width: 120px"
            placeholder="状态码过滤"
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

      <div class="table-wrap">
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
              <td class="mono-sm">{{ bjClock(row.time) }}</td>
              <td>{{ row.user || '—' }}</td>
              <td class="num">
                <span class="badge bad">{{ row.statusCode }}</span>
              </td>
              <td class="mono-sm">{{ row.model || '—' }}</td>
              <td class="mono-sm small">{{ row.path || '—' }}</td>
              <td
                class="small"
                style="
                  max-width: 420px;
                  overflow: hidden;
                  text-overflow: ellipsis;
                  white-space: nowrap;
                "
                :title="row.error"
              >
                {{ row.error }}
              </td>
              <td><button class="btn btn-xs" type="button" @click="copy(row)">复制</button></td>
            </tr>
            <tr v-if="pageRows.length === 0">
              <td colspan="7" class="muted small">暂无错误记录</td>
            </tr>
          </tbody>
        </table>
      </div>
      <Pagination :page="page" :page-size="PAGE_SIZE" :total="filtered.length" @change="onPage" />
      <EmptyState
        v-if="rows.length === 0"
        text="最近没有捕获错误"
        hint="错误记录会在请求失败时自动写入，最多保留 7 天。"
      />
    </section>
  </div>
</template>
