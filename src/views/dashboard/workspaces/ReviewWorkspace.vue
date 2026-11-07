<script setup lang="ts">
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, ref } from 'vue'

import {
  cancelReview,
  deleteReview,
  getReviewRun,
  getReviewRuns,
  getReviewSettings,
  getReviewStatus,
  notifyReview,
  resolveReviewComment,
  startReview,
} from '@/api/endpoints'
import type { CodeReviewComment, CodeReviewRun } from '@/api/types'
import { usePageVisible } from '@/app/usePageVisible'
import AppDialog from '@/components/ui/AppDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { useUiStore } from '@/stores/ui'
import { fmtNum, fmtDuration } from '@/utils/format'
import { bjClock } from '@/utils/time'

defineProps<{ refreshTick: number }>()

const ui = useUiStore()
const client = useQueryClient()
const { pageVisible } = usePageVisible()

const statusQuery = useQuery({
  queryKey: ['review-status'],
  queryFn: getReviewStatus,
  refetchInterval: computed(() => (pageVisible.value ? 10_000 : false)),
})

const settingsQuery = useQuery({
  queryKey: ['review-settings'],
  queryFn: getReviewSettings,
})

const runsQuery = useQuery({
  queryKey: ['review-runs'],
  queryFn: () => getReviewRuns(50),
  refetchInterval: computed(() => (pageVisible.value ? 15_000 : false)),
})

const status = computed(() => statusQuery.data.value)
const repos = computed(() => settingsQuery.data.value?.repos ?? [])
const runs = computed(() => runsQuery.data.value?.rows ?? [])

const statusClass: Record<string, string> = {
  queued: 'plain',
  running: 'info',
  success: 'ok',
  failed: 'bad',
  cancelled: 'plain',
  skipped: 'plain',
}

const selectedRepo = ref('')
const busy = ref(false)

async function doStart(): Promise<void> {
  if (!selectedRepo.value) {
    ui.toast('请先选择仓库', 'error')
    return
  }
  busy.value = true
  try {
    await startReview({ repo: selectedRepo.value })
    ui.toast('评审任务已启动')
    await refreshAll()
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '启动失败', 'error')
  } finally {
    busy.value = false
  }
}

async function refreshAll(): Promise<void> {
  await Promise.all([
    client.invalidateQueries({ queryKey: ['review-status'] }),
    client.invalidateQueries({ queryKey: ['review-runs'] }),
  ])
}

async function doCancel(run: CodeReviewRun): Promise<void> {
  try {
    await cancelReview(run.id)
    ui.toast('已取消')
    await refreshAll()
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '操作失败', 'error')
  }
}

async function doDelete(run: CodeReviewRun): Promise<void> {
  if (!window.confirm(`删除评审记录 #${run.id}？`)) return
  try {
    await deleteReview(run.id)
    ui.toast('已删除')
    await refreshAll()
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '操作失败', 'error')
  }
}

async function doNotify(run: CodeReviewRun): Promise<void> {
  try {
    await notifyReview(run.id)
    ui.toast('已发送通知')
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '操作失败', 'error')
  }
}

// ── 评审报告 ────────────────────────────────────────────────────────────────
const reportTarget = ref<CodeReviewRun | null>(null)
const reportQuery = useQuery({
  queryKey: computed(() => ['review-run', reportTarget.value?.id]),
  queryFn: () => getReviewRun(reportTarget.value?.id ?? ''),
  enabled: computed(() => reportTarget.value !== null),
})
const comments = computed<CodeReviewComment[]>(() => reportQuery.data.value?.comments ?? [])

async function toggleComment(comment: CodeReviewComment, resolved: boolean): Promise<void> {
  try {
    await resolveReviewComment(comment.id, resolved)
    await reportQuery.refetch()
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '操作失败', 'error')
  }
}
</script>

<template>
  <div class="stack">
    <section class="metrics">
      <MetricCard
        label="评审状态"
        :value="status?.enabled ? '已启用' : '未启用'"
        :tone="status?.enabled ? 'default' : 'warn'"
        sub="可在「设置 → 代码评审」配置"
      />
      <MetricCard label="运行中" :value="fmtNum(status?.running ?? 0)" sub="并发执行" />
      <MetricCard label="排队中" :value="fmtNum(status?.queued ?? 0)" sub="等待调度" />
      <MetricCard
        label="待解决意见"
        :value="fmtNum(status?.pendingComments ?? 0)"
        sub="未标记已解决"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2>代码评审</h2>
          <p class="card-sub">对仓库分支执行自动评审，意见可解决 / 忽略 / 通知</p>
        </div>
        <div class="row" style="gap: 8px">
          <select v-model="selectedRepo" class="select">
            <option value="">选择仓库…</option>
            <option v-for="repo in repos" :key="repo.id" :value="repo.id">{{ repo.name }}</option>
          </select>
          <button
            class="btn btn-sm btn-primary"
            type="button"
            :disabled="busy || !status?.enabled"
            @click="doStart"
          >
            开始评审
          </button>
          <button class="btn btn-sm" type="button" @click="refreshAll">刷新</button>
        </div>
      </header>

      <div v-if="!status?.enabled" class="notice warn">
        代码评审未启用：请先在「设置 → 代码评审」中开启并配置仓库。
      </div>

      <div v-if="runsQuery.isPending.value" class="skeleton" style="height: 160px" />
      <div v-else-if="runsQuery.isError.value" class="notice bad">评审记录加载失败</div>
      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>#</th>
              <th>仓库</th>
              <th>分支</th>
              <th>状态</th>
              <th class="num">意见</th>
              <th>触发</th>
              <th>时间</th>
              <th>耗时</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="run in runs" :key="run.id">
              <td class="mono-sm">{{ run.id }}</td>
              <td>{{ run.repo ?? '—' }}</td>
              <td class="mono-sm">{{ run.branch ?? '—' }}</td>
              <td>
                <span class="badge" :class="statusClass[run.status] ?? 'plain'">{{
                  run.statusLabel ?? run.status
                }}</span>
              </td>
              <td class="num mono-sm">{{ fmtNum(run.comments ?? 0) }}</td>
              <td class="small">{{ run.trigger ?? run.author ?? '—' }}</td>
              <td class="mono-sm">{{ bjClock(run.createdAt ?? '') }}</td>
              <td class="mono-sm">{{ run.durationMs ? fmtDuration(run.durationMs) : '—' }}</td>
              <td class="row" style="gap: 4px; flex-wrap: nowrap">
                <button class="btn btn-xs" type="button" @click="reportTarget = run">报告</button>
                <button
                  v-if="run.status === 'running' || run.status === 'queued'"
                  class="btn btn-xs"
                  type="button"
                  @click="doCancel(run)"
                >
                  取消
                </button>
                <button
                  v-if="run.status === 'success' || run.status === 'failed'"
                  class="btn btn-xs"
                  type="button"
                  @click="doNotify(run)"
                >
                  通知
                </button>
                <button
                  v-if="run.status !== 'running'"
                  class="btn btn-xs"
                  type="button"
                  @click="doDelete(run)"
                >
                  删除
                </button>
              </td>
            </tr>
            <tr v-if="runs.length === 0">
              <td colspan="9" class="muted small">暂无评审记录</td>
            </tr>
          </tbody>
        </table>
      </div>
      <EmptyState
        v-if="!runsQuery.isPending.value && runs.length === 0"
        text="暂无评审记录"
        hint="在「设置 → 代码评审」添加仓库并触发首次评审。"
      />
      <p class="small muted" style="margin-top: 8px">
        {{
          status?.repos ? `已配置 ${status.repos} 个仓库 · ` : ''
        }}运行记录按保留策略自动清理，通知方式在「设置 → 代码评审」配置。
      </p>
    </section>

    <AppDialog
      :open="reportTarget !== null"
      :title="`评审报告 #${reportTarget?.id ?? ''}`"
      width="860px"
      @close="reportTarget = null"
    >
      <div v-if="reportQuery.isPending.value" class="skeleton" style="height: 160px" />
      <div v-else-if="reportQuery.isError.value" class="notice bad">报告加载失败</div>
      <div v-else class="stack">
        <p class="small muted">
          {{ reportTarget?.repo }} · {{ reportTarget?.branch }} · {{ comments.length }} 条意见
        </p>
        <article
          v-for="comment in comments"
          :key="comment.id"
          class="comment-card"
          :class="{ 'is-resolved': comment.resolved }"
        >
          <header class="row-between">
            <span class="row" style="gap: 6px">
              <span class="badge plain">{{ comment.severity ?? '建议' }}</span>
              <span class="mono-sm"
                >{{ comment.path }}{{ comment.line ? `:${comment.line}` : '' }}</span
              >
            </span>
            <span class="row" style="gap: 6px">
              <span v-if="comment.resolved" class="badge ok">已解决</span>
              <button
                class="btn btn-xs"
                type="button"
                @click="toggleComment(comment, !comment.resolved)"
              >
                {{ comment.resolved ? '重新打开' : '标记已解决' }}
              </button>
            </span>
          </header>
          <p class="small" style="white-space: pre-wrap">{{ comment.body }}</p>
        </article>
        <EmptyState v-if="comments.length === 0" text="该次评审没有产生意见" />
      </div>
    </AppDialog>
  </div>
</template>
