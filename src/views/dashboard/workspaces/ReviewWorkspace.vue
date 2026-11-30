<script setup lang="ts">
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, ref, watch } from 'vue'

import {
  cancelReview,
  deleteReview,
  dismissReviewComment,
  getReviewBranches,
  getReviewReport,
  getReviewRun,
  getReviewRuns,
  getReviewSettings,
  getReviewStatus,
  notifyReview,
  resolveReviewRun,
  startReview,
} from '@/api/endpoints'
import type { CodeReviewComment, CodeReviewRun } from '@/api/types'
import { usePageVisible } from '@/app/usePageVisible'
import AppDialog from '@/components/ui/AppDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { useUiStore } from '@/stores/ui'
import { fmtCompact, fmtDuration, fmtNum } from '@/utils/format'
import { bjClock } from '@/utils/time'

const props = defineProps<{ refreshTick: number }>()

const ui = useUiStore()
const client = useQueryClient()
const { pageVisible } = usePageVisible()

const statusQuery = useQuery({
  queryKey: computed(() => ['review-status', props.refreshTick]),
  queryFn: getReviewStatus,
  refetchInterval: computed(() => (pageVisible.value ? 10_000 : false)),
})

const settingsQuery = useQuery({
  queryKey: computed(() => ['review-settings', props.refreshTick]),
  queryFn: getReviewSettings,
})

const runsQuery = useQuery({
  queryKey: computed(() => ['review-runs', props.refreshTick]),
  queryFn: () => getReviewRuns(200),
  refetchInterval: computed(() => (pageVisible.value ? 15_000 : false)),
})

const status = computed(() => statusQuery.data.value)
const repos = computed(() => settingsQuery.data.value?.repos ?? status.value?.repoList ?? [])
const runs = computed(() => runsQuery.data.value?.rows ?? [])

const STATUS_BADGE: Record<string, string> = {
  queued: 'badge-plain',
  syncing: 'badge-info',
  running: 'badge-info',
  parsing: 'badge-info',
  success: 'badge-ok',
  failed: 'badge-bad',
  cancelled: 'badge-plain',
  skipped: 'badge-plain',
}

const ACTIVE_STATUSES = new Set(['queued', 'syncing', 'running', 'parsing'])

const selectedRepo = ref('')
const selectedBranch = ref('')
const manualRange = ref(false)
const fromSha = ref('')
const toSha = ref('')
const busy = ref(false)
const exporting = ref(false)

const selectedRepoObj = computed(() =>
  repos.value.find((repo) => String(repo.id) === selectedRepo.value),
)

const branchesQuery = useQuery({
  queryKey: computed(() => [
    'review-branches',
    selectedRepo.value,
    selectedRepoObj.value?.url ?? '',
  ]),
  queryFn: () =>
    getReviewBranches({ id: selectedRepo.value, url: selectedRepoObj.value?.url ?? '' }),
  enabled: computed(() => selectedRepo.value !== ''),
  retry: false,
  staleTime: 60_000,
})

const branchOptions = computed(() => {
  const base = selectedRepoObj.value?.branch ? [selectedRepoObj.value.branch] : []
  const remote = branchesQuery.data.value?.branches ?? []
  return [...new Set([...base, ...remote].filter(Boolean))]
})

const branchUnavailable = computed(
  () =>
    selectedRepo.value !== '' &&
    (branchesQuery.isError.value ||
      (branchesQuery.isSuccess.value && branchOptions.value.length === 0)),
)

const branchError = computed(() => {
  const branchesError = branchesQuery.error.value
  const apiError = branchesQuery.data.value?.error
  if (apiError) return apiError
  if (branchesError instanceof Error) return branchesError.message
  return ''
})

watch(selectedRepo, () => {
  selectedBranch.value = selectedRepoObj.value?.branch ?? ''
  manualRange.value = false
  fromSha.value = ''
  toSha.value = ''
})

watch(branchesQuery.data, (data) => {
  if (!selectedBranch.value && data?.branches?.length) selectedBranch.value = data.branches[0]
})

const shaPattern = /^[0-9a-f]{7,40}$/i

const rangeError = computed(() => {
  if (!manualRange.value) return ''
  if (!fromSha.value.trim() || !toSha.value.trim())
    return '按范围补评需要同时填写起始与结束提交 SHA'
  if (!shaPattern.test(fromSha.value.trim())) return '起始提交不是合法的 Git SHA（7~40 位十六进制）'
  if (!shaPattern.test(toSha.value.trim())) return '结束提交不是合法的 Git SHA（7~40 位十六进制）'
  return ''
})

const startHint = computed(() => {
  if (!status.value?.enabled) return '代码评审未启用：请先在「设置 → 代码评审」中开启。'
  if (!selectedRepo.value) return '请选择仓库后再触发评审。'
  if (branchesQuery.isPending.value) return '正在读取仓库分支…'
  if (branchUnavailable.value) {
    return `分支列表不可用${branchError.value ? `（${branchError.value}）` : ''}，已禁用手动触发；请检查仓库地址、git 凭据或后端 git 是否可用。`
  }
  if (!selectedBranch.value) return '请选择要评审的分支。'
  if (rangeError.value) return rangeError.value
  return ''
})

const canStart = computed(() => !busy.value && startHint.value === '')

async function doStart(): Promise<void> {
  if (startHint.value) {
    ui.toast(startHint.value, 'error')
    return
  }
  busy.value = true
  try {
    await startReview({
      repo: selectedRepo.value,
      branch: selectedBranch.value || undefined,
      from: manualRange.value ? fromSha.value.trim() : undefined,
      to: manualRange.value ? toSha.value.trim() : undefined,
    })
    ui.toast(manualRange.value ? '按范围补评任务已启动' : '评审任务已启动')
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
    client.invalidateQueries({ queryKey: ['review-run'] }),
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
    if (String(detailId.value) === String(run.id)) detailId.value = null
    await refreshAll()
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '操作失败', 'error')
  }
}

async function doNotify(run: CodeReviewRun): Promise<void> {
  try {
    await notifyReview(run.id)
    ui.toast('已发送给负责人')
    await refreshAll()
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '发送失败', 'error')
  }
}

// ── 筛选 / 分页 ────────────────────────────────────────────────────────────
const search = ref('')
const statusFilter = ref('all')
const page = ref(1)
const pageSize = 15

const statusOptions = computed(() => {
  const map = new Map<string, string>()
  for (const run of runs.value) {
    if (!map.has(run.status)) map.set(run.status, run.statusLabel || run.status)
  }
  return [...map.entries()]
})

const filteredRuns = computed(() => {
  const keyword = search.value.trim().toLowerCase()
  return runs.value.filter((run) => {
    if (statusFilter.value !== 'all' && run.status !== statusFilter.value) return false
    if (!keyword) return true
    const haystack = [
      run.id,
      run.repo,
      run.branch,
      run.commit,
      run.toCommit,
      run.author,
      run.triggerLabel,
      run.trigger,
      run.note,
      run.error,
      run.rangeNote,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return haystack.includes(keyword)
  })
})

const pageCount = computed(() => Math.max(1, Math.ceil(filteredRuns.value.length / pageSize)))
const pagedRuns = computed(() =>
  filteredRuns.value.slice((page.value - 1) * pageSize, page.value * pageSize),
)

watch([search, statusFilter], () => {
  page.value = 1
})

watch(pageCount, (count) => {
  if (page.value > count) page.value = count
})

const unresolvedRuns = computed(
  () =>
    runs.value.filter((run) => (run.commentsCount ?? run.comments ?? 0) > 0 && !run.resolved)
      .length,
)

const todayBudgetText = computed(() => {
  const used = status.value?.todayTokens
  if (typeof used !== 'number') return '今日 token 用量未知'
  const budget = status.value?.dailyTokenBudget ?? 0
  if (!budget) return `今日已用 ${fmtCompact(used)} token · 未设日预算`
  return `今日已用 ${fmtCompact(used)} / ${fmtCompact(budget)} token`
})

// ── 运行详情 ──────────────────────────────────────────────────────────────
const detailId = ref<string | number | null>(null)
const detailQuery = useQuery({
  queryKey: computed(() => ['review-run', detailId.value, props.refreshTick]),
  queryFn: () => getReviewRun(detailId.value ?? ''),
  enabled: computed(() => detailId.value !== null),
  retry: false,
})

const detailRun = computed(() => {
  if (detailId.value === null) return null
  const fromDetail = detailQuery.data.value?.run
  if (fromDetail) return fromDetail
  return runs.value.find((run) => String(run.id) === String(detailId.value)) ?? null
})

const comments = computed<CodeReviewComment[]>(() => detailQuery.data.value?.comments ?? [])
const commentsCount = computed(() => detailRun.value?.commentsCount ?? comments.value.length)

const coverage = computed(() => detailRun.value?.coverage)
const covSelected = computed(() => coverage.value?.selected ?? detailRun.value?.filesReviewed ?? 0)
const covCompleted = computed(
  () => coverage.value?.completed ?? detailRun.value?.filesReviewed ?? 0,
)
const covFailed = computed(() =>
  Math.max(0, coverage.value?.failed ?? detailRun.value?.unreviewedCount ?? 0),
)
const incomplete = computed(
  () => covFailed.value > 0 || Boolean(detailRun.value?.coverageIncomplete),
)

const coverWhy = computed(() => {
  const byClass = coverage.value?.byClass ?? {}
  const entries = Object.entries(byClass).filter(([, count]) => Number(count) > 0)
  if (!entries.length) return ''
  const label: Record<string, string> = { budget: '超出单次 token 预算' }
  return entries.map(([key, count]) => `${count} 个${label[key] ?? key}`).join(' / ')
})

const unreviewedFiles = computed(() => coverage.value?.sample ?? [])
const completedPaths = computed(() => coverage.value?.completedPaths ?? [])

/** 覆盖率 10 段条：绿 = 已评，橙 = 未评审，灰 = 未落入本次选取。 */
const COVERAGE_SEGMENTS = 10
const coveragePct = computed(() => {
  const total = covSelected.value
  if (total <= 0) return 0
  return Math.min(100, (covCompleted.value / total) * 100)
})
const coverageSegments = computed<Array<'done' | 'failed' | 'empty'>>(() => {
  const total = covSelected.value
  if (total <= 0) return Array.from({ length: COVERAGE_SEGMENTS }, () => 'empty')
  const doneCells = Math.round((covCompleted.value / total) * COVERAGE_SEGMENTS)
  const failedCells = Math.round(
    ((covCompleted.value + covFailed.value) / total) * COVERAGE_SEGMENTS,
  )
  return Array.from({ length: COVERAGE_SEGMENTS }, (_, index) => {
    if (index < doneCells) return 'done'
    if (index < Math.max(doneCells, failedCells)) return 'failed'
    return 'empty'
  })
})
const coverageSummary = computed(() => {
  const selected = covSelected.value || detailRun.value?.filesReviewed || 0
  if (!selected) return '无选取文件数据'
  return `已评 ${fmtNum(covCompleted.value)} / 选取 ${fmtNum(selected)} 个文件 · ${coveragePct.value.toFixed(0)}%`
})

const RANGE_LABEL: Record<string, string> = {
  cold: '冷启动回溯',
  rewritten: '游标失效回溯',
  manual: '手动补评',
  cursor: '增量',
}

function shortSha(value: string | undefined): string {
  return value ? value.slice(0, 8) : ''
}

function rangeText(run: CodeReviewRun | null): string {
  if (!run) return '—'
  const src = run.rangeSource || (run.rangeMode === 'single' ? 'single' : 'cursor')
  const tag = RANGE_LABEL[src] || (run.rangeMode === 'single' ? '单提交' : '增量')
  const from = shortSha(run.fromCommit)
  const to = shortSha(run.toCommit || run.commit)
  if (!to) return tag
  return run.rangeMode === 'single' || !run.fromCommit ? `${tag} ${to}` : `${tag} ${from}→${to}`
}

function resumeText(run: CodeReviewRun | null): string {
  const autoResume = run?.autoResume
  if (!autoResume) return ''
  const plan = Number(autoResume.configured) || 0
  if (plan <= 0) return '已关闭（轮数 0），未评项不会自动补'
  const rounds = Number(autoResume.rounds) || 0
  if (!rounds) return `未触发（已配置上限 ${plan} 轮）`
  const stopLabel: Record<string, string> = {
    cap: '已达续评轮数上限',
    dailybudget: '当日 token 预算已用尽',
    noprogress: '续评没有带来新增进展',
    nosession: '引擎未提供会话标识',
    unreadable: '续评输出不可用，已保留上一轮结果',
    regressed: '续评结果反而更少，已保留上一轮结果',
  }
  const why = autoResume.stopped ? (stopLabel[autoResume.stopped] ?? autoResume.stopped) : ''
  return `已续评 ${rounds} 轮（复用 ${Number(autoResume.reused) || 0} 项已评结果）${why ? `，${why}` : ''}`
}

function factTokenText(run: CodeReviewRun | null): string {
  if (!run) return '—'
  const gateway = (run.attributedInput ?? 0) + (run.attributedOutput ?? 0)
  const engine = (run.inputTokens ?? 0) + (run.outputTokens ?? 0)
  return `网关计 ${fmtCompact(gateway)} · 引擎自报 ${fmtCompact(engine)}`
}

function runDuration(run: CodeReviewRun | null): string {
  const ms = run?.elapsedMs ?? run?.durationMs
  return ms ? fmtDuration(ms) : '—'
}

function authorText(run: CodeReviewRun | null): string {
  if (!run) return '—'
  const name = run.authorName || run.author || '—'
  return run.authorEmail ? `${name} <${run.authorEmail}>` : name
}

// ── 意见列表 ──────────────────────────────────────────────────────────────
const commentSearch = ref('')
const onlyOpen = ref(false)
const commentPage = ref(1)
const commentPageSize = 8

watch(detailId, () => {
  commentSearch.value = ''
  onlyOpen.value = false
  commentPage.value = 1
})

const filteredComments = computed(() => {
  const keyword = commentSearch.value.trim().toLowerCase()
  return comments.value.filter((comment) => {
    if (onlyOpen.value && comment.dismissed) return false
    if (!keyword) return true
    return `${comment.path ?? ''} ${comment.body}`.toLowerCase().includes(keyword)
  })
})

const commentPageCount = computed(() =>
  Math.max(1, Math.ceil(filteredComments.value.length / commentPageSize)),
)
const pagedComments = computed(() =>
  filteredComments.value.slice(
    (commentPage.value - 1) * commentPageSize,
    commentPage.value * commentPageSize,
  ),
)

watch([commentSearch, onlyOpen], () => {
  commentPage.value = 1
})

watch(commentPageCount, (count) => {
  if (commentPage.value > count) commentPage.value = count
})

function openDetail(run: CodeReviewRun): void {
  detailId.value = run.id
}

async function toggleDismiss(comment: CodeReviewComment): Promise<void> {
  let reason = ''
  if (!comment.dismissed) {
    const input = window.prompt('标记「不处理」需要填写理由：', comment.dismissedReason ?? '')
    if (input === null) return
    reason = input.trim()
    if (!reason) {
      ui.toast('请填写不处理的理由', 'error')
      return
    }
  }
  try {
    await dismissReviewComment(comment.id, !comment.dismissed, reason)
    ui.toast(comment.dismissed ? '已撤销不处理' : '已标记不处理')
    await Promise.all([
      detailQuery.refetch(),
      client.invalidateQueries({ queryKey: ['review-runs'] }),
    ])
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '操作失败', 'error')
  }
}

async function doResolveRun(): Promise<void> {
  const run = detailRun.value
  if (!run) return
  try {
    await resolveReviewRun(run.id, !run.resolved)
    ui.toast(run.resolved ? '已撤销「已解决」' : '已整体标记为已解决')
    await refreshAll()
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '操作失败', 'error')
  }
}

async function doExport(): Promise<void> {
  const run = detailRun.value
  if (!run) return
  exporting.value = true
  try {
    const html = await getReviewReport(run.id)
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const opened = window.open(url, '_blank')
    if (opened) opened.opener = null
    else {
      const link = document.createElement('a')
      link.href = url
      link.download = `code-review-${run.id}.html`
      link.click()
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '导出失败', 'error')
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <div class="stack ws">
    <section class="metrics">
      <MetricCard
        label="评审状态"
        :value="status?.enabled ? '已启用' : '未启用'"
        :tone="status?.enabled ? 'default' : 'warn'"
        :sub="status?.enabled ? todayBudgetText : '可在「设置 → 代码评审」配置'"
      />
      <MetricCard
        label="运行中"
        :value="fmtNum(status?.running ?? 0)"
        sub="并发执行中"
        :tone="(status?.running ?? 0) > 0 ? 'ok' : 'default'"
      />
      <MetricCard
        label="排队中"
        :value="fmtNum(status?.queued ?? 0)"
        sub="等待调度"
        :tone="(status?.queued ?? 0) > 0 ? 'warn' : 'default'"
      />
      <MetricCard
        label="未解决运行"
        :value="fmtNum(unresolvedRuns)"
        sub="产生过意见且未整体标记已解决"
        :tone="unresolvedRuns > 0 ? 'warn' : 'ok'"
      />
      <MetricCard
        label="已配置仓库"
        :value="fmtNum(status?.repos ?? repos.length)"
        sub="可在「设置 → 代码评审」维护"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">发起代码评审</h2>
          <p class="card-hint">
            选择仓库与分支执行评审；支持按提交范围补评，运行详情含覆盖率与未评文件清单
          </p>
        </div>
        <div class="card-tools">
          <select v-model="selectedRepo" class="select repo-select" aria-label="仓库">
            <option value="">选择仓库…</option>
            <option v-for="repo in repos" :key="repo.id" :value="repo.id">
              {{ repo.name || repo.id }}{{ repo.branch ? ` · ${repo.branch}` : '' }}
            </option>
          </select>
          <select
            v-model="selectedBranch"
            class="select branch-select"
            aria-label="分支"
            :disabled="!selectedRepo || branchUnavailable"
          >
            <option value="">
              {{ branchesQuery.isPending.value ? '读取分支…' : '选择分支…' }}
            </option>
            <option v-for="branch in branchOptions" :key="branch" :value="branch">
              {{ branch }}
            </option>
          </select>
          <div class="seg" aria-label="评审范围">
            <button type="button" :class="{ on: !manualRange }" @click="manualRange = false">
              自动范围
            </button>
            <button type="button" :class="{ on: manualRange }" @click="manualRange = true">
              按范围补评
            </button>
          </div>
          <button
            class="btn btn-sm btn-primary"
            type="button"
            :disabled="!canStart"
            :title="startHint"
            @click="doStart"
          >
            {{ busy ? '启动中…' : manualRange ? '按范围补评' : '开始评审' }}
          </button>
          <button class="btn btn-sm" type="button" @click="refreshAll">刷新</button>
        </div>
      </header>

      <div v-if="manualRange" class="range-bar">
        <label class="field range-field">
          <span class="label">起始提交</span>
          <input
            v-model="fromSha"
            class="input mono-sm"
            placeholder="如 1a2b3c4d（7~40 位 SHA）"
            spellcheck="false"
          />
        </label>
        <span class="muted range-arrow">→</span>
        <label class="field range-field">
          <span class="label">结束提交</span>
          <input
            v-model="toSha"
            class="input mono-sm"
            placeholder="如 9f8e7d6c（7~40 位 SHA）"
            spellcheck="false"
          />
        </label>
        <span class="small muted range-note">
          补评只检查 from→to 之间的提交，不推进增量游标；两侧都填 Git 提交 SHA。
        </span>
      </div>

      <div class="review-notices">
        <div v-if="!status?.enabled" class="notice notice-warn">
          代码评审未启用：请先在「设置 → 代码评审」中开启并配置仓库。
        </div>
        <div v-if="selectedRepo && branchUnavailable" class="notice notice-warn">
          分支列表不可用{{
            branchError ? `：${branchError}` : '（接口无返回）'
          }}。已禁用手动触发，请检查仓库地址、git 凭据或服务器 git 环境。
        </div>
        <div
          v-if="startHint && status?.enabled && selectedRepo && !branchUnavailable"
          class="notice"
        >
          {{ startHint }}
        </div>
        <div v-if="status?.probe && status.probe.gitOk === false" class="notice notice-warn">
          服务器 git 探测未通过{{
            status.probe.gitVersion ? `（${status.probe.gitVersion}）` : ''
          }}，分支读取和评审可能失败。
        </div>
        <div v-if="status?.budgetExhausted" class="notice notice-bad">
          今日评审 token 预算已用尽（{{ todayBudgetText }}），新的评审任务可能被拒绝。
        </div>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">评审记录</h2>
          <p class="card-hint">
            {{
              runsQuery.data.value?.total
                ? `服务端共 ${fmtNum(runsQuery.data.value.total)} 条，`
                : ''
            }}最多加载最近 200 条 · 当前筛选 {{ fmtNum(filteredRuns.length) }} 条
          </p>
        </div>
        <span class="badge badge-plain">第 {{ page }} / {{ pageCount }} 页</span>
      </header>

      <div class="runs-toolbar">
        <div class="filters">
          <input
            v-model="search"
            class="input search-runs"
            placeholder="搜索 # / 仓库 / 分支 / 提交 / 结论"
            aria-label="搜索评审运行"
          />
          <select v-model="statusFilter" class="select" aria-label="按状态筛选">
            <option value="all">全部状态</option>
            <option v-for="[value, label] in statusOptions" :key="value" :value="value">
              {{ label }}
            </option>
          </select>
          <span class="small muted">共 {{ fmtNum(filteredRuns.length) }} 条</span>
        </div>
      </div>

      <div v-if="runsQuery.isPending.value" class="skeleton" style="height: 160px" />
      <div v-else-if="runsQuery.isError.value" class="notice notice-bad">
        评审记录加载失败，请稍后重试。
      </div>
      <template v-else-if="pagedRuns.length">
        <div class="table-wrap">
          <table class="table runs-table">
            <thead>
              <tr>
                <th>#</th>
                <th>仓库 / 分支</th>
                <th>状态</th>
                <th>范围</th>
                <th class="num">覆盖</th>
                <th class="num">意见</th>
                <th>触发</th>
                <th>时间</th>
                <th>耗时</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <tr v-for="run in pagedRuns" :key="run.id">
                <td class="mono-sm">
                  {{ run.id }}
                  <span v-if="run.resolved" class="badge badge-ok" title="运行级已解决"
                    >已解决</span
                  >
                </td>
                <td>
                  <div>{{ run.repo || run.repoName || '—' }}</div>
                  <div class="mono-sm muted">{{ run.branch || '—' }}</div>
                </td>
                <td>
                  <span class="badge" :class="STATUS_BADGE[run.status] ?? 'badge-plain'">
                    {{ run.statusLabel || run.status }}
                  </span>
                </td>
                <td class="small">
                  <div>{{ rangeText(run) }}</div>
                  <div v-if="run.rangeNote" class="muted run-note" :title="run.rangeNote">
                    {{ run.rangeNote }}
                  </div>
                </td>
                <td class="num mono-sm">
                  <template
                    v-if="
                      run.filesReviewed ||
                      run.coverage?.selected ||
                      run.coverage?.completed ||
                      run.coverageIncomplete
                    "
                  >
                    {{ fmtNum(run.coverage?.completed ?? run.filesReviewed ?? 0) }}/{{
                      fmtNum(run.coverage?.selected ?? run.filesReviewed ?? 0)
                    }}
                    <span v-if="run.coverageIncomplete" class="badge badge-warn">未评全</span>
                  </template>
                  <span v-else class="muted">—</span>
                </td>
                <td class="num mono-sm">
                  {{ fmtNum(run.commentsCount ?? run.comments ?? 0) }}
                  <span
                    v-if="run.droppedComments"
                    class="badge badge-warn"
                    title="缺少取证推理，未入库"
                  >
                    丢弃 {{ run.droppedComments }}
                  </span>
                  <span v-if="run.dismissedCount" class="small muted" title="已标记不处理">
                    · {{ run.dismissedCount }} 不处理
                  </span>
                </td>
                <td class="small">
                  <div>{{ run.triggerLabel || run.trigger || '—' }}</div>
                  <div class="muted">{{ run.actor || run.author || '' }}</div>
                </td>
                <td class="mono-sm nowrap">{{ bjClock(run.createdAt ?? '') }}</td>
                <td class="mono-sm nowrap">{{ runDuration(run) }}</td>
                <td>
                  <div class="run-actions">
                    <button class="btn btn-xs" type="button" @click="openDetail(run)">详情</button>
                    <button
                      v-if="ACTIVE_STATUSES.has(run.status)"
                      class="btn btn-xs"
                      type="button"
                      @click="doCancel(run)"
                    >
                      取消
                    </button>
                    <button
                      v-if="
                        (run.commentsCount ?? run.comments ?? 0) > 0 &&
                        !ACTIVE_STATUSES.has(run.status)
                      "
                      class="btn btn-xs"
                      type="button"
                      @click="doNotify(run)"
                    >
                      通知
                    </button>
                    <button
                      v-if="!ACTIVE_STATUSES.has(run.status)"
                      class="btn btn-xs"
                      type="button"
                      @click="doDelete(run)"
                    >
                      删除
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="pageCount > 1" class="row-between pager">
          <span class="small muted">第 {{ page }} / {{ pageCount }} 页</span>
          <div class="pager-actions">
            <button class="btn btn-xs" type="button" :disabled="page <= 1" @click="page -= 1">
              上一页
            </button>
            <button
              class="btn btn-xs"
              type="button"
              :disabled="page >= pageCount"
              @click="page += 1"
            >
              下一页
            </button>
          </div>
        </div>
      </template>
      <EmptyState
        v-else-if="runs.length === 0"
        text="暂无评审记录"
        hint="在「设置 → 代码评审」添加仓库并触发首次评审后，运行记录会出现在这里。"
      />
      <EmptyState
        v-else
        text="没有符合筛选条件的评审记录"
        hint="清除搜索关键字或把状态筛选改回「全部状态」。"
      />

      <p class="small muted runs-note">
        {{
          status?.repos ? `已配置 ${status.repos} 个仓库 · ` : ''
        }}运行记录按保留策略自动清理；通知方式与保留天数在「设置 → 代码评审」配置。
      </p>
    </section>

    <AppDialog
      :open="detailId !== null"
      :title="`评审运行 #${detailRun?.id ?? detailId ?? ''}`"
      width="1040px"
      @close="detailId = null"
    >
      <template #sub>
        <p v-if="detailRun" class="small muted run-sub">
          {{ detailRun.repo || detailRun.repoName || '—' }} · {{ detailRun.branch || '—' }} ·
          <span class="badge" :class="STATUS_BADGE[detailRun.status] ?? 'badge-plain'">
            {{ detailRun.statusLabel || detailRun.status }}
          </span>
          <span v-if="detailRun.resolved" class="badge badge-ok">已解决</span>
          <span v-if="detailRun.notified" class="badge badge-info">已通知</span>
          <span v-if="detailRun.resolvedBy" class="muted">
            · 由 {{ detailRun.resolvedBy }} 标记
          </span>
        </p>
      </template>

      <div v-if="detailQuery.isPending.value" class="skeleton" style="height: 220px" />
      <div v-else-if="detailQuery.isError.value" class="notice notice-bad">
        运行详情加载失败：{{
          detailQuery.error.value instanceof Error ? detailQuery.error.value.message : '未知错误'
        }}
      </div>
      <div v-else-if="detailRun" class="stack">
        <div class="fact-grid">
          <div class="fact">
            <span class="fact-label">结论</span>
            <span class="fact-value">{{ detailRun.note || '—' }}</span>
          </div>
          <div class="fact">
            <span class="fact-label">评审范围</span>
            <span class="fact-value">{{ rangeText(detailRun) }}</span>
          </div>
          <div v-if="incomplete" class="fact">
            <span class="fact-label">覆盖率</span>
            <span class="fact-value">
              {{ fmtNum(covCompleted) }}/{{ fmtNum(covSelected || detailRun.filesReviewed || 0) }}
              个文件
              <template v-if="coverWhy">（{{ coverWhy }}）</template>
            </span>
          </div>
          <div v-if="incomplete && detailRun.autoResume" class="fact">
            <span class="fact-label">自动续评</span>
            <span class="fact-value">{{ resumeText(detailRun) }}</span>
          </div>
          <div v-if="detailRun.rangeNote" class="fact">
            <span class="fact-label">范围来源</span>
            <span class="fact-value">{{ detailRun.rangeNote }}</span>
          </div>
          <div v-if="(detailRun.commitsCount ?? 0) > 0" class="fact">
            <span class="fact-label">覆盖提交</span>
            <span class="fact-value">{{ fmtNum(detailRun.commitsCount) }} 个</span>
          </div>
          <div class="fact">
            <span class="fact-label">提交人</span>
            <span class="fact-value">{{ authorText(detailRun) }}</span>
          </div>
          <div class="fact">
            <span class="fact-label">模型</span>
            <span class="fact-value">
              {{ detailRun.ocrModel || '—' }}
              <span v-if="detailRun.ocrProvider" class="muted"
                >（{{ detailRun.ocrProvider }}）</span
              >
            </span>
          </div>
          <div class="fact">
            <span class="fact-label">评审标准</span>
            <span class="fact-value">
              {{
                detailRun.standardVersion
                  ? `v${detailRun.standardVersion}`
                  : '—（此记录早于统一标准）'
              }}
            </span>
          </div>
          <div v-if="(detailRun.droppedComments ?? 0) > 0" class="fact">
            <span class="fact-label">丢弃意见</span>
            <span class="fact-value"
              >{{ fmtNum(detailRun.droppedComments) }} 条（缺少取证推理，未入库）</span
            >
          </div>
          <div class="fact">
            <span class="fact-label">token</span>
            <span class="fact-value">{{ factTokenText(detailRun) }}</span>
          </div>
          <div class="fact">
            <span class="fact-label">耗时</span>
            <span class="fact-value">{{ runDuration(detailRun) }}</span>
          </div>
        </div>

        <div v-if="coverage || covSelected > 0" class="coverage-strip" :class="{ incomplete }">
          <div class="row-between coverage-head">
            <span class="coverage-title">覆盖率</span>
            <span class="small muted">{{ coverageSummary }}</span>
          </div>
          <div
            class="coverage-segments"
            role="img"
            :aria-label="`覆盖率 10 段：${coverageSummary}`"
            :title="coverageSummary"
          >
            <span
              v-for="(state, index) in coverageSegments"
              :key="index"
              class="coverage-seg"
              :class="state"
            />
          </div>
          <p class="small muted coverage-legend">
            10 段 × 10%：绿色为已评文件，橙色为未评审文件，灰色为未选取部分
            <template v-if="incomplete"> · 本次未评完，结论只覆盖已评部分</template>
          </p>
        </div>

        <div v-if="detailRun.error" class="notice notice-bad">
          {{ detailRun.error }}
          <span v-if="detailRun.errorClass" class="muted">（{{ detailRun.errorClass }}）</span>
        </div>

        <div v-if="incomplete" class="degraded-banner">
          <div class="degraded-title">本次没有评完，结论只覆盖已评部分</div>
          <p class="small">
            选取
            <strong>{{ fmtNum(covSelected || detailRun.filesReviewed || 0) }}</strong> 个文件，评了
            <strong>{{ fmtNum(covCompleted) }}</strong> 个，
            <strong>{{ fmtNum(covFailed) }}</strong> 个未评审
            <template v-if="coverWhy">（{{ coverWhy }}）</template
            >。下面的结论与意见仅覆盖已评部分； 未评审的文件没有被检查过，不能说它们没问题。
          </p>
          <p v-if="coverage?.budgetNotice" class="small muted degraded-extra">
            {{ coverage.budgetNotice }}
          </p>
          <p
            v-if="coverage?.ocrVersion || coverage?.terminalState"
            class="small muted degraded-extra"
          >
            引擎 {{ coverage.ocrVersion || '—' }}
            <template v-if="coverage.terminalState">
              · terminal_state={{ coverage.terminalState }}</template
            >
          </p>
          <div v-if="unreviewedFiles.length" class="file-list">
            <div class="file-list-title">未评审文件（{{ fmtNum(unreviewedFiles.length) }} 条）</div>
            <div v-for="file in unreviewedFiles" :key="file.path" class="file-item">
              <span class="mono-sm" :title="file.path">{{ file.path }}</span>
              <span v-if="file.reason" class="small muted">— {{ file.reason }}</span>
              <span v-if="file.classification" class="badge badge-warn">{{
                file.classification
              }}</span>
            </div>
            <div v-if="covFailed > unreviewedFiles.length" class="small muted">
              … 另有 {{ fmtNum(covFailed - unreviewedFiles.length) }} 个未列出
            </div>
          </div>
        </div>

        <details v-if="completedPaths.length" class="files-details">
          <summary>已评文件清单（{{ fmtNum(completedPaths.length) }} 个）</summary>
          <div class="file-list">
            <div v-for="path in completedPaths" :key="path" class="file-item mono-sm" :title="path">
              {{ path }}
            </div>
          </div>
        </details>

        <div class="row-between comments-head">
          <div class="comment-title">
            <span class="eyebrow">评审意见</span>
            <span class="small muted">
              共 {{ fmtNum(commentsCount) }} 条<template v-if="detailRun.dismissedCount">
                · {{ fmtNum(detailRun.dismissedCount) }} 条不处理</template
              >
            </span>
          </div>
          <div class="comment-filters">
            <input
              v-model="commentSearch"
              class="input search-comments"
              placeholder="搜索路径或意见内容"
              aria-label="搜索评审意见"
            />
            <label class="check-line comment-filter">
              <input v-model="onlyOpen" type="checkbox" />
              <span>仅看未处理</span>
            </label>
            <span class="small muted">
              未处理 {{ fmtNum(comments.filter((c) => !c.dismissed).length) }} 条
            </span>
          </div>
        </div>

        <div v-if="incomplete && commentsCount === 0" class="notice notice-warn">
          未评完，结论不完整：本次只评审了
          {{ fmtNum(covCompleted) }}/{{ fmtNum(covSelected || detailRun.filesReviewed || 0) }}
          个文件，已评部分没有提出意见——这不等于「没有问题」，未评审的文件没有被检查过。
        </div>
        <template v-else-if="commentsCount === 0">
          <EmptyState
            text="该次评审没有产生意见"
            hint="本次范围（已评文件）未发现需要修改的问题。"
          />
        </template>

        <article
          v-for="comment in pagedComments"
          :key="comment.id"
          class="comment-card"
          :class="{ 'is-dismissed': comment.dismissed }"
        >
          <header class="row-between comment-head">
            <span class="comment-path-row">
              <span class="badge badge-plain">#{{ comment.idx ?? comment.id }}</span>
              <span class="mono-sm comment-path" :title="comment.path">
                {{ comment.path || '—'
                }}{{
                  comment.startLine
                    ? `:${comment.startLine}${comment.endLine && comment.endLine !== comment.startLine ? `–${comment.endLine}` : ''}`
                    : ''
                }}
              </span>
            </span>
            <span class="comment-actions">
              <span
                v-if="comment.dismissed"
                class="badge badge-warn"
                :title="comment.dismissedReason"
              >
                不处理
              </span>
              <button class="btn btn-xs" type="button" @click="toggleDismiss(comment)">
                {{ comment.dismissed ? '撤销不处理' : '标记不处理' }}
              </button>
            </span>
          </header>
          <p v-if="comment.dismissed && comment.dismissedReason" class="small muted dismiss-reason">
            理由：{{ comment.dismissedReason }}
          </p>
          <p class="small comment-body">{{ comment.body }}</p>
          <details v-if="comment.existingCode || comment.suggestionCode" class="code-details">
            <summary>查看代码上下文</summary>
            <div v-if="comment.existingCode" class="code-block">
              <div class="code-label">现有代码</div>
              <pre>{{ comment.existingCode }}</pre>
            </div>
            <div v-if="comment.suggestionCode" class="code-block">
              <div class="code-label">建议代码</div>
              <pre>{{ comment.suggestionCode }}</pre>
            </div>
          </details>
          <p v-if="comment.truncated" class="small muted">（该条意见内容被截断）</p>
        </article>

        <div v-if="filteredComments.length > 0 && commentPageCount > 1" class="row-between pager">
          <span class="small muted">第 {{ commentPage }} / {{ commentPageCount }} 页</span>
          <div class="pager-actions">
            <button
              class="btn btn-xs"
              type="button"
              :disabled="commentPage <= 1"
              @click="commentPage -= 1"
            >
              上一页
            </button>
            <button
              class="btn btn-xs"
              type="button"
              :disabled="commentPage >= commentPageCount"
              @click="commentPage += 1"
            >
              下一页
            </button>
          </div>
        </div>
        <p v-if="comments.length > 0 && filteredComments.length === 0" class="small muted">
          没有匹配「{{ commentSearch }}」的意见。
        </p>

        <p class="small muted backend-gap">
          提交清单、选取文件清单、引擎警告与工具调用统计后端 run detail
          暂未返回，本页不展示；逐条意见只能「不处理/撤销」， 单条「已解决」需后端补 comment resolve
          接口，整体解决请用下方「整体标记已解决」。
        </p>
      </div>

      <template #footer>
        <div class="dialog-actions footer-actions">
          <button
            class="btn btn-sm"
            type="button"
            :disabled="!detailRun || exporting"
            @click="doExport"
          >
            {{ exporting ? '导出中…' : '导出报告' }}
          </button>
          <button
            class="btn btn-sm"
            type="button"
            :disabled="!detailRun || commentsCount === 0"
            :title="commentsCount === 0 ? '本次评审没有意见，无需发送' : ''"
            @click="detailRun && doNotify(detailRun)"
          >
            发送给负责人
          </button>
          <button
            class="btn btn-sm"
            :class="{ 'btn-primary': !detailRun?.resolved }"
            type="button"
            :disabled="!detailRun || commentsCount === 0"
            :title="commentsCount === 0 ? '本次评审没有意见，无需标记解决' : ''"
            @click="doResolveRun"
          >
            {{ detailRun?.resolved ? '撤销已解决' : '整体标记已解决' }}
          </button>
        </div>
      </template>
    </AppDialog>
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

.card-tools {
  flex-shrink: 0;
}

.repo-select {
  width: 220px;
}

.branch-select {
  width: 160px;
}

.review-notices {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.review-notices:empty {
  display: none;
}

.runs-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin: 0 0 10px;
}

.filters {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: nowrap;
  min-width: 0;
}

.filters .select {
  flex: 0 0 190px;
  width: 190px;
}

.search-runs {
  width: 280px;
  max-width: 100%;
}

.pager-actions {
  display: flex;
  gap: 6px;
}

.runs-note {
  margin: 8px 0 0;
}

.run-sub {
  margin: 4px 0 0;
}

.runs-table {
  min-width: 1000px;
}

.runs-table th,
.runs-table td {
  padding-right: 7px;
  padding-left: 7px;
  vertical-align: top;
}

.run-note {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.run-actions {
  display: flex;
  gap: 4px;
  flex-wrap: nowrap;
}

.run-actions .btn {
  padding-right: 6px;
  padding-left: 6px;
}

.range-bar {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  flex-wrap: wrap;
  margin: 4px 0 12px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
}

.range-field {
  flex: 1 1 220px;
  min-width: 180px;
}

.range-note {
  flex-basis: 100%;
}

.range-arrow {
  padding-bottom: 8px;
}

.pager {
  margin-top: 8px;
}

.fact-grid {
  display: grid;
  gap: 1px;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--border);
  overflow: hidden;
}

.fact {
  display: flex;
  gap: 8px;
  padding: 8px 10px;
  background: var(--surface);
  font-size: 12px;
}

.fact-label {
  flex: none;
  width: 64px;
  color: var(--dim);
}

.fact-value {
  min-width: 0;
  overflow-wrap: anywhere;
}

.degraded-banner {
  padding: 11px 13px;
  border: 1px solid var(--amber-soft);
  border-left: 3px solid var(--amber);
  border-radius: var(--radius-sm);
  background: var(--amber-soft);
  color: var(--amber);
}

.degraded-title {
  margin-bottom: 4px;
  font-weight: 650;
  color: var(--amber);
}

.degraded-extra {
  margin-top: 4px;
}

.file-list {
  max-height: 220px;
  margin-top: 8px;
  overflow: auto;
}

.file-list-title {
  margin-bottom: 4px;
  color: var(--dim);
  font-size: 11.5px;
  font-weight: 650;
}

.file-item {
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding: 3px 0;
  border-bottom: 1px dashed var(--border);
  font-size: 11.5px;
}

.files-details {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
}

.files-details summary {
  cursor: pointer;
  color: var(--dim);
  font-size: 12px;
  font-weight: 650;
}

.comments-head {
  margin-top: 4px;
  gap: 10px;
  flex-wrap: wrap;
}

.comment-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.comment-title .eyebrow {
  margin: 0;
}

.comment-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.search-comments {
  width: 190px;
  max-width: 100%;
}

.comment-filter {
  font-size: 12px;
}

.comment-head {
  align-items: flex-start;
  gap: 8px;
}

.comment-path-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.comment-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.dialog-actions {
  display: flex;
  gap: 8px;
}

.footer-actions {
  margin-right: auto;
}

.comment-card {
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface);
}

.comment-card.is-dismissed {
  opacity: 0.62;
  background: var(--surface-subtle);
}

.comment-path {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.comment-body {
  margin: 7px 0 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dismiss-reason {
  margin: 5px 0 0;
}

.code-details {
  margin-top: 7px;
}

.code-details summary {
  cursor: pointer;
  color: var(--dim);
  font-size: 11.5px;
}

.code-block {
  margin-top: 6px;
}

.code-label {
  color: var(--dim2);
  font-size: 10.5px;
  font-weight: 650;
  text-transform: uppercase;
}

.code-block pre {
  margin: 3px 0 0;
  padding: 8px 10px;
  overflow: auto;
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
  font-size: 11.5px;
  line-height: 1.5;
}

.backend-gap {
  padding-top: 6px;
  border-top: 1px dashed var(--border);
}

@media (max-width: 1024px) {
  .card-head {
    align-items: flex-start;
  }

  .card-tools {
    width: 100%;
    justify-content: flex-start;
  }

  .repo-select,
  .branch-select {
    flex: 1 1 160px;
    width: auto;
    min-width: 0;
  }

  .search-runs {
    width: 100%;
  }

  .filters {
    flex-wrap: wrap;
  }

  .filters .select {
    flex: 1 1 160px;
    width: auto;
  }

  .runs-table {
    min-width: 900px;
  }
}

.coverage-strip {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0 0 12px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
}

.coverage-strip.incomplete {
  border-color: var(--yellow-border, var(--border));
}

.coverage-head {
  gap: 8px;
}

.coverage-title {
  font-size: 12px;
  font-weight: 650;
  color: var(--dim);
}

.coverage-segments {
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  gap: 4px;
}

.coverage-seg {
  height: 10px;
  border-radius: 3px;
  background: var(--border);
}

.coverage-seg.done {
  background: var(--green);
}

.coverage-seg.failed {
  background: var(--orange);
}

.coverage-seg.empty {
  background: var(--surface);
  box-shadow: inset 0 0 0 1px var(--border);
}

.coverage-legend {
  margin: 0;
}

@media (max-width: 720px) {
  .coverage-segments {
    gap: 3px;
  }
}
</style>
