<script setup lang="ts">
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, ref } from 'vue'

import {
  getProductionAlerts,
  getProductionProjects,
  getProductionSummary,
  markProductionAlertsSeen,
} from '@/api/endpoints'
import { usePageVisible } from '@/app/usePageVisible'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { useUiStore } from '@/stores/ui'
import { fmtNum, fmtPercent, fmtPoints, fmtRatio } from '@/utils/format'
import { bjClock } from '@/utils/time'

defineProps<{ refreshTick: number }>()

const ui = useUiStore()
const client = useQueryClient()
const { pageVisible } = usePageVisible()
const range = ref<'7d' | '30d'>('7d')

const summaryQuery = useQuery({
  queryKey: computed(() => ['production-summary', range.value]),
  queryFn: () => getProductionSummary(range.value),
  refetchInterval: computed(() => (pageVisible.value ? 30_000 : false)),
})

const projectsQuery = useQuery({
  queryKey: ['production-projects'],
  queryFn: getProductionProjects,
  refetchInterval: computed(() => (pageVisible.value ? 60_000 : false)),
})

const alertsQuery = useQuery({
  queryKey: ['production-alerts'],
  queryFn: getProductionAlerts,
  refetchInterval: computed(() => (pageVisible.value ? 30_000 : false)),
})

const summary = computed(() => summaryQuery.data.value)
const rows = computed(() => summary.value?.rows ?? [])
const alerts = computed(() => alertsQuery.data.value?.rows ?? [])
const projects = computed(() => projectsQuery.data.value?.rows ?? [])
const unseenCount = computed(() => alerts.value.filter((alert) => !alert.seen).length)
const totalLines = computed(() => rows.value.reduce((sum, row) => sum + (row.net_lines ?? 0), 0))
const totalFiles = computed(() => rows.value.reduce((sum, row) => sum + (row.files ?? 0), 0))

async function markSeen(all = false): Promise<void> {
  try {
    const targets = all ? alerts.value : alerts.value.filter((alert) => !alert.seen)
    for (const alert of targets) await markProductionAlertsSeen(alert.id)
    await client.invalidateQueries({ queryKey: ['production-alerts'] })
    ui.toast(all ? '全部告警已标记为已读' : '告警已标记为已读')
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '操作失败', 'error')
  }
}
</script>

<template>
  <div class="stack">
    <section class="metrics">
      <MetricCard label="净增行数" :value="fmtNum(totalLines)" sub="所选周期" />
      <MetricCard label="改动文件" :value="fmtNum(totalFiles)" sub="去重文件数" />
      <MetricCard
        label="未读告警"
        :value="fmtNum(unseenCount)"
        :tone="unseenCount > 0 ? 'warn' : 'default'"
        sub="产出质量告警"
      />
      <MetricCard
        label="零产出用户"
        :value="fmtNum(summary?.zeroOutput?.length ?? 0)"
        sub="周期内无产出"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2>产出质量</h2>
          <p class="card-sub">
            按用户统计净增行数、文件数、失败率与 Token 效率 · 数据来自生产环境工具事件
          </p>
        </div>
        <div class="row" style="gap: 8px">
          <div class="seg">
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
          <button class="btn btn-sm" type="button" @click="summaryQuery.refetch()">刷新</button>
        </div>
      </header>

      <div v-if="summaryQuery.isPending.value" class="skeleton" style="height: 140px" />
      <div v-else-if="summaryQuery.isError.value" class="notice bad">产出质量数据加载失败</div>
      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>用户</th>
              <th class="num">净增行数</th>
              <th class="num">文件数</th>
              <th class="num">失败率</th>
              <th class="num">返工率</th>
              <th class="num">验证密度</th>
              <th class="num">Token / 行</th>
              <th class="num">告警</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.user_key">
              <td>
                <strong>{{ row.user_name }}</strong>
              </td>
              <td class="num mono-sm">{{ fmtNum(row.net_lines ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtNum(row.files ?? 0) }}</td>
              <td class="num mono-sm" :class="{ 'text-warn': (row.fail_rate ?? 0) > 0.2 }">
                {{ fmtPercent((row.fail_rate ?? 0) * 100) }}
              </td>
              <td class="num mono-sm">{{ fmtPercent((row.rewrite_rate ?? 0) * 100) }}</td>
              <td class="num mono-sm">{{ fmtRatio(row.verify_density ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtPoints(row.token_per_line ?? 0) }}</td>
              <td class="num">
                <span v-if="summary?.alertCounts?.[row.user_key]" class="badge warn">{{
                  summary.alertCounts[row.user_key]
                }}</span>
                <span v-else class="muted small">—</span>
              </td>
            </tr>
            <tr v-if="rows.length === 0">
              <td colspan="8" class="muted small">所选周期暂无产出数据</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="summary?.zeroOutput?.length" class="small muted" style="margin-top: 8px">
        零产出用户：{{ summary.zeroOutput.map((item) => item.user_name).join('、') }}
      </p>
      <EmptyState
        v-if="!summaryQuery.isPending.value && rows.length === 0"
        text="暂无产出质量数据"
        hint="开启「设置 → 产出与成本 → 产出追踪」后才有数据。"
      />
    </section>

    <div class="grid-2">
      <section class="card">
        <header class="card-head">
          <div>
            <h2>项目产出</h2>
            <p class="card-sub">按项目聚合的文件与行数变化</p>
          </div>
        </header>
        <div v-if="projectsQuery.isPending.value" class="skeleton" style="height: 120px" />
        <div v-else class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>项目</th>
                <th class="num">用户</th>
                <th class="num">文件</th>
                <th class="num">新增</th>
                <th class="num">删除</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="project in projects" :key="project.project">
                <td class="mono-sm">{{ project.project }}</td>
                <td class="num mono-sm">{{ fmtNum(project.users ?? 0) }}</td>
                <td class="num mono-sm">{{ fmtNum(project.files ?? 0) }}</td>
                <td class="num mono-sm text-ok">+{{ fmtNum(project.lines_add ?? 0) }}</td>
                <td class="num mono-sm text-bad">-{{ fmtNum(project.lines_del ?? 0) }}</td>
              </tr>
              <tr v-if="projects.length === 0">
                <td colspan="5" class="muted small">暂无项目数据</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <header class="card-head">
          <div>
            <h2>产出告警</h2>
            <p class="card-sub">未读 {{ unseenCount }} 条</p>
          </div>
          <div class="row" style="gap: 6px">
            <button
              class="btn btn-xs"
              type="button"
              :disabled="unseenCount === 0"
              @click="markSeen(false)"
            >
              全部已读
            </button>
          </div>
        </header>
        <div v-if="alertsQuery.isPending.value" class="skeleton" style="height: 120px" />
        <div v-else class="stack-xs" style="max-height: 360px; overflow: auto">
          <article
            v-for="alert in alerts"
            :key="alert.id"
            class="alert-row"
            :class="{ 'is-unseen': !alert.seen }"
          >
            <div class="row-between">
              <span class="row" style="gap: 6px">
                <span class="badge warn">{{ alert.kindLabel }}</span>
                <strong class="small">{{ alert.user_name }}</strong>
              </span>
              <span class="mono-xs muted">{{ bjClock(alert.time) }}</span>
            </div>
            <p class="small" style="margin: 4px 0">{{ alert.detailText }}</p>
            <div class="row" style="gap: 6px">
              <button v-if="!alert.seen" class="btn btn-xs" type="button" @click="markSeen(false)">
                已读
              </button>
              <span v-else class="muted small">已读</span>
            </div>
          </article>
          <p v-if="alerts.length === 0" class="muted small">暂无告警</p>
        </div>
      </section>
    </div>
  </div>
</template>
