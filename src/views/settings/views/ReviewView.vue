<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>代码评审</h1>
        <p class="page-sub">评审仓库的合并提交，产出评论并推送到通知渠道。</p>
      </div>
      <div class="card-tools">
        <button class="btn btn-ghost btn-sm" type="button" @click="reload">刷新</button>
      </div>
    </header>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">基础设置</div>
          <div class="card-hint">Key 留空表示保留已保存的值；只有填写新值才会覆盖。</div>
        </div>
        <div class="card-tools">
          <span class="badge" :class="form.enabled ? 'badge-ok' : 'badge-plain'">
            {{ form.enabled ? '已启用' : '已停用' }}
          </span>
        </div>
      </header>

      <div class="form-grid three">
        <label class="field">
          <span>供应商方案</span>
          <select v-model="form.providerProfile" class="select">
            <option value="">选择方案</option>
            <option v-for="profile in profiles" :key="profile.name" :value="profile.name">
              {{ profile.name }}
            </option>
          </select>
        </label>
        <label class="field">
          <span>供应商 Key</span>
          <input
            v-model="form.providerKey"
            class="input"
            :placeholder="form.hasProviderKey ? '已配置（留空不修改）' : 'sk-...'"
          />
        </label>
        <label class="field">
          <span>Webhook Secret</span>
          <input
            v-model="form.webhookSecret"
            class="input"
            :placeholder="form.hasWebhookSecret ? '已配置（留空不修改）' : '用于校验回调签名'"
          />
        </label>
        <label class="field">
          <span>通知时机</span>
          <select v-model="form.notifyOn" class="select">
            <option value="always">每次都通知</option>
            <option value="failure">仅失败时通知</option>
            <option value="never">不通知</option>
          </select>
        </label>
        <label class="field">
          <span>评审语言</span>
          <input v-model="form.language" class="input" placeholder="中文" />
        </label>
        <label class="field">
          <span>Webhook 防抖（秒）</span>
          <input
            v-model.number="form.webhookDebounceSeconds"
            type="number"
            class="input"
            min="0"
            step="10"
          />
        </label>
        <label class="field">
          <span>并行任务数</span>
          <input
            v-model.number="form.maxParallelJobs"
            type="number"
            class="input"
            min="1"
            step="1"
          />
        </label>
        <label class="field">
          <span>每日 Token 预算</span>
          <input
            v-model.number="form.dailyTokenBudget"
            type="number"
            class="input"
            min="0"
            step="100000"
          />
        </label>
        <label class="field">
          <span>冷启动提交数</span>
          <input
            v-model.number="form.coldStartCommits"
            type="number"
            class="input"
            min="0"
            step="1"
          />
        </label>
        <label class="field">
          <span>运行保留天数</span>
          <input
            v-model.number="form.runRetentionDays"
            type="number"
            class="input"
            min="1"
            step="1"
          />
        </label>
        <label class="field">
          <span>每仓库保留条数</span>
          <input
            v-model.number="form.keepRunsPerRepo"
            type="number"
            class="input"
            min="1"
            step="1"
          />
        </label>
        <label class="check rv-toggle">
          <input v-model="form.enabled" type="checkbox" />
          启用代码评审
        </label>
      </div>

      <div class="form-actions">
        <button class="btn btn-primary" type="button" @click="saveSettings">保存设置</button>
      </div>
    </section>

    <details class="card advanced">
      <summary class="card-head">
        <div>
          <div class="card-title">高级参数</div>
          <div class="card-hint">
            OCR/工作区/并发与预算等低频配置；修改后需保存。留空表示使用后端默认。
          </div>
        </div>
        <span class="muted">展开 / 收起</span>
      </summary>

      <div class="form-grid three">
        <label class="field">
          <span>OCR 可执行路径</span>
          <input v-model="form.ocrPath" class="input" placeholder="读取 PATH 中的 ocr" />
        </label>
        <label class="field">
          <span>OCR 配置模式</span>
          <input v-model="form.ocrConfigMode" class="input" placeholder="留空使用默认" />
        </label>
        <label class="field">
          <span>工作区目录</span>
          <input v-model="form.workspaceDir" class="input" placeholder="留空使用数据目录" />
        </label>
        <label class="field">
          <span>每仓库磁盘上限（MB）</span>
          <input
            v-model.number="form.perRepoDiskLimitMB"
            type="number"
            class="input"
            min="0"
            step="256"
          />
        </label>
        <label class="field">
          <span>单次评审超时（分钟）</span>
          <input
            v-model.number="form.defaultTimeoutMinutes"
            type="number"
            class="input"
            min="1"
            step="5"
          />
        </label>
        <label class="field">
          <span>默认并发数</span>
          <input
            v-model.number="form.defaultConcurrency"
            type="number"
            class="input"
            min="1"
            step="1"
          />
        </label>
        <label class="field">
          <span>评审强度</span>
          <select v-model="form.defaultEffort" class="select">
            <option value="">默认</option>
            <option value="low">low · 快</option>
            <option value="medium">medium · 均衡</option>
            <option value="high">high · 更细</option>
          </select>
        </label>
        <label class="field">
          <span>单次 Token 预算</span>
          <input
            v-model.number="form.defaultMaxTokensBudget"
            type="number"
            class="input"
            min="0"
            step="100000"
          />
        </label>
        <label class="field">
          <span>续评轮数</span>
          <input
            v-model.number="form.autoResumeRounds"
            type="number"
            class="input"
            min="0"
            step="1"
          />
        </label>
        <label class="field">
          <span>LLM 单次超时（秒）</span>
          <input
            v-model.number="form.llmRequestTimeoutSeconds"
            type="number"
            class="input"
            min="60"
            step="30"
          />
        </label>
        <label class="field">
          <span>供应商模型（可选）</span>
          <input v-model="form.providerModel" class="input" placeholder="留空跟随方案默认" />
        </label>
        <label class="field">
          <span>排除规则（每行一个 glob）</span>
          <textarea
            v-model="excludeText"
            class="input"
            rows="3"
            placeholder="dist/**&#10;node_modules/**"
          ></textarea>
        </label>
        <label class="field field-wide">
          <span>评审背景说明（可选）</span>
          <textarea
            v-model="form.background"
            class="input"
            rows="2"
            placeholder="补充给评审模型的业务背景，例如团队规范、架构约束"
          ></textarea>
        </label>
      </div>

      <div class="check-row">
        <label class="check-line">
          <input v-model="form.storeComments" type="checkbox" />
          保存每条意见到数据库（关闭后只保留运行记录）
        </label>
        <label class="check-line">
          <input v-model="form.notifyCommitAuthor" type="checkbox" />
          通知提交人
        </label>
        <label class="check-line">
          <input v-model="form.notifyMembers" type="checkbox" />
          通知仓库成员
        </label>
      </div>
    </details>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">评审仓库</div>
          <div class="card-hint">推送触发需先在仓库侧配置 Webhook；修改后点行内「保存」生效。</div>
        </div>
        <div class="card-tools">
          <span class="badge badge-plain">{{ repos.length }} 个仓库</span>
          <button class="btn btn-sm" type="button" @click="addRepo">添加仓库</button>
        </div>
      </header>

      <div class="table-wrap">
        <table class="table repo-table">
          <thead>
            <tr>
              <th class="rp-name">名称</th>
              <th>仓库地址</th>
              <th class="rp-branch">分支</th>
              <th class="rp-flag">推送触发</th>
              <th class="rp-flag">启用</th>
              <th class="rp-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="repo in repos" :key="repo.id">
              <td class="rp-name">
                <input v-model="repo.name" class="input input-sm rp-cell" aria-label="仓库名称" />
              </td>
              <td>
                <input
                  v-model="repo.url"
                  class="input input-sm rp-cell"
                  placeholder="https://github.com/org/repo"
                  aria-label="仓库地址"
                />
              </td>
              <td class="rp-branch">
                <input
                  v-model="repo.branch"
                  class="input input-sm rp-cell"
                  placeholder="main"
                  aria-label="分支"
                />
              </td>
              <td class="rp-flag">
                <input v-model="repo.pushTrigger" type="checkbox" aria-label="推送触发" />
              </td>
              <td class="rp-flag">
                <input v-model="repo.enabled" type="checkbox" aria-label="启用仓库" />
              </td>
              <td class="rp-actions">
                <div class="row-actions">
                  <button class="btn btn-ghost btn-sm" type="button" @click="testRepo(repo)">
                    测试
                  </button>
                  <button class="btn btn-ghost btn-sm" type="button" @click="start(repo)">
                    触发
                  </button>
                  <button class="btn btn-sm" type="button" @click="saveRepo(repo)">保存</button>
                  <button class="btn btn-danger btn-sm" type="button" @click="removeRepo(repo)">
                    删除
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="settingsQuery.isPending.value">
              <td colspan="6" class="table-empty">正在加载评审配置…</td>
            </tr>
            <tr v-else-if="settingsQuery.isError.value">
              <td colspan="6" class="table-empty">评审配置加载失败，请点击右上角「刷新」重试。</td>
            </tr>
            <tr v-else-if="repos.length === 0">
              <td colspan="6" class="table-empty">
                还没有评审仓库。点击右上角「添加仓库」填写地址与分支后保存。
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">运行记录</div>
          <div class="card-hint">最近 50 次评审；运行中的任务可取消，已完成的评论可标记解决。</div>
        </div>
        <div class="card-tools">
          <span class="badge badge-plain">{{ runs.length }} 条</span>
        </div>
      </header>

      <div class="table-wrap">
        <table class="table runs-table">
          <thead>
            <tr>
              <th class="run-id">#</th>
              <th>仓库</th>
              <th class="run-status">状态</th>
              <th class="run-trigger">触发</th>
              <th class="run-time">开始</th>
              <th class="run-duration">耗时</th>
              <th class="run-comments">评论</th>
              <th class="run-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="run in runs" :key="run.id">
              <td class="run-id mono-sm">{{ run.id }}</td>
              <td class="run-repo" :title="run.repo ?? run.repoId">
                {{ run.repo ?? run.repoId ?? '—' }}
              </td>
              <td class="run-status">
                <span class="badge" :class="`badge-${runTone(run.status)}`">
                  {{ run.statusLabel ?? run.status }}
                </span>
              </td>
              <td class="run-trigger">{{ run.trigger ?? '—' }}</td>
              <td class="run-time nowrap">{{ run.createdAt ? bjClock(run.createdAt) : '—' }}</td>
              <td class="run-duration num">
                {{ run.durationMs ? fmtDuration(run.durationMs) : '—' }}
              </td>
              <td class="run-comments num">{{ run.comments ?? run.pendingComments ?? 0 }}</td>
              <td class="run-actions">
                <div class="row-actions">
                  <button
                    v-if="isResolvable(run)"
                    class="btn btn-ghost btn-sm"
                    type="button"
                    @click="resolve(run)"
                  >
                    标记已解决
                  </button>
                  <button
                    v-if="isCancellable(run)"
                    class="btn btn-ghost btn-sm"
                    type="button"
                    @click="cancel(run)"
                  >
                    取消
                  </button>
                  <button class="btn btn-ghost btn-sm" type="button" @click="notify(run)">
                    通知
                  </button>
                  <button class="btn btn-danger btn-sm" type="button" @click="removeRun(run)">
                    删除
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="runsQuery.isPending.value">
              <td colspan="8" class="table-empty">正在加载运行记录…</td>
            </tr>
            <tr v-else-if="runsQuery.isError.value">
              <td colspan="8" class="table-empty">运行记录加载失败，请点击右上角「刷新」重试。</td>
            </tr>
            <tr v-else-if="runs.length === 0">
              <td colspan="8" class="table-empty">
                暂无评审运行。可在上方仓库行点击「触发」发起一次评审。
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <p v-if="message" class="notice" :class="noticeClass">{{ message }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watchEffect } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'

import {
  cancelReview,
  deleteReview,
  deleteReviewRepo,
  getReviewRuns,
  getReviewSettings,
  notifyReview,
  resolveReviewRun,
  saveReviewRepo,
  saveReviewSettings,
  startReview,
  testReviewRepo,
} from '@/api/endpoints'
import { getSettings } from '@/api/endpoints'
import type { CodeReviewRepo, CodeReviewRun } from '@/api/types'
import { fmtDuration } from '@/utils/format'
import { bjClock } from '@/utils/time'

const queryClient = useQueryClient()
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')
const noticeClass = computed(() =>
  messageTone.value === 'bad'
    ? 'notice-bad'
    : messageTone.value === 'warn'
      ? 'notice-warn'
      : 'notice-accent',
)

const settingsQuery = useQuery({ queryKey: ['review-settings'], queryFn: getReviewSettings })
const runsQuery = useQuery({ queryKey: ['review-runs'], queryFn: () => getReviewRuns(50) })
const profilesQuery = useQuery({ queryKey: ['settings'], queryFn: getSettings })

/** Go applyCodeReview 的白名单：always | failure | never。 */
type ReviewNotifyOn = 'always' | 'failure' | 'never'
function normalizeNotifyOn(value: unknown): ReviewNotifyOn {
  if (value === 'failure' || value === 'never') return value
  // 旧版页面曾写入 issues（后端会整单 400），按语义归一到 failure。
  if (value === 'issues') return 'failure'
  return 'always'
}

const form = reactive({
  enabled: false,
  providerProfile: '',
  providerKey: '',
  webhookSecret: '',
  webhookDebounceSeconds: 300,
  maxParallelJobs: 2,
  dailyTokenBudget: 50000000,
  runRetentionDays: 90,
  keepRunsPerRepo: 50,
  coldStartCommits: 10,
  notifyOn: 'always' as ReviewNotifyOn,
  language: '中文',
  hasProviderKey: false,
  hasWebhookSecret: false,
  ocrPath: '',
  ocrConfigMode: '',
  workspaceDir: '',
  perRepoDiskLimitMB: 2048,
  defaultTimeoutMinutes: 30,
  defaultConcurrency: 4,
  defaultEffort: '',
  defaultMaxTokensBudget: 0,
  autoResumeRounds: 2,
  llmRequestTimeoutSeconds: 600,
  providerModel: '',
  storeComments: true,
  notifyCommitAuthor: true,
  notifyMembers: true,
  background: '',
})

const excludeText = ref('')

const repos = ref<CodeReviewRepo[]>([])
const profiles = computed(() => profilesQuery.data.value?.profiles ?? [])
const runs = ref<CodeReviewRun[]>([])

watchEffect(() => {
  const data = settingsQuery.data.value
  if (!data) return
  form.enabled = Boolean(data.enabled)
  form.providerProfile = data.providerProfile ?? ''
  form.providerKey = ''
  form.webhookSecret = ''
  form.webhookDebounceSeconds = Number(data.webhookDebounceSeconds ?? 300)
  form.maxParallelJobs = Number(data.maxParallelJobs ?? 2)
  form.dailyTokenBudget = Number(data.dailyTokenBudget ?? 50000000)
  form.runRetentionDays = Number(data.runRetentionDays ?? 90)
  form.keepRunsPerRepo = Number(data.keepRunsPerRepo ?? 50)
  form.coldStartCommits = Number(data.coldStartCommits ?? 10)
  form.notifyOn = normalizeNotifyOn(data.notifyOn)
  form.language = data.language ?? '中文'
  form.hasProviderKey = Boolean(data.hasProviderKey)
  form.hasWebhookSecret = Boolean(data.hasWebhookSecret)
  form.ocrPath = String(data.ocrPath ?? '')
  form.ocrConfigMode = String(data.ocrConfigMode ?? '')
  form.workspaceDir = String(data.workspaceDir ?? '')
  form.perRepoDiskLimitMB = Number(data.perRepoDiskLimitMB ?? 2048)
  form.defaultTimeoutMinutes = Number(data.defaultTimeoutMinutes ?? 30)
  form.defaultConcurrency = Number(data.defaultConcurrency ?? 4)
  form.defaultEffort = String(data.defaultEffort ?? '')
  form.defaultMaxTokensBudget = Number(data.defaultMaxTokensBudget ?? 0)
  form.autoResumeRounds = Number(data.autoResumeRounds ?? 2)
  form.llmRequestTimeoutSeconds = Number(data.llmRequestTimeoutSeconds ?? 600)
  form.providerModel = String(data.providerModel ?? '')
  form.storeComments = data.storeComments !== false
  form.notifyCommitAuthor = data.notifyCommitAuthor !== false
  form.notifyMembers = data.notifyMembers !== false
  form.background = String(data.background ?? '')
  excludeText.value = Array.isArray(data.exclude) ? data.exclude.join('\n') : ''
  repos.value = (data.repos ?? []).map((repo) => ({ ...repo }))
})

watchEffect(() => {
  runs.value = runsQuery.data.value?.rows ?? []
})

function runTone(status: string): string {
  if (status === 'success' || status === 'completed_with_warnings') return 'ok'
  if (status === 'failed' || status === 'timeout' || status === 'completed_with_errors')
    return 'bad'
  if (status === 'running' || status === 'queued' || status === 'syncing' || status === 'parsing')
    return 'warn'
  return 'plain'
}

function isResolvable(run: CodeReviewRun): boolean {
  return ['success', 'completed_with_warnings', 'completed_with_errors', 'partial'].includes(
    run.status,
  )
}

function isCancellable(run: CodeReviewRun): boolean {
  return ['queued', 'syncing', 'running', 'parsing'].includes(run.status)
}

async function reload(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: ['review-runs'] })
  await queryClient.invalidateQueries({ queryKey: ['review-settings'] })
}

async function saveSettings(): Promise<void> {
  try {
    const exclude = excludeText.value
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean)
    await saveReviewSettings({ ...form, exclude })
    message.value = '评审设置已保存'
    messageTone.value = 'ok'
    await reload()
  } catch (err) {
    message.value = (err as Error).message || '保存失败'
    messageTone.value = 'bad'
  }
}

function addRepo(): void {
  repos.value.push({
    id: `repo-${Date.now()}`,
    name: '新仓库',
    source: 'remote',
    url: '',
    branch: 'main',
    enabled: true,
    pushTrigger: false,
    apiTrigger: true,
    members: [],
  })
}

async function saveRepo(repo: CodeReviewRepo): Promise<void> {
  try {
    await saveReviewRepo({ ...repo })
    message.value = '仓库已保存'
    messageTone.value = 'ok'
    await reload()
  } catch (err) {
    message.value = (err as Error).message || '保存失败'
    messageTone.value = 'bad'
  }
}

async function removeRepo(repo: CodeReviewRepo): Promise<void> {
  if (!window.confirm(`确认删除仓库「${repo.name ?? repo.id}」？`)) return
  try {
    await deleteReviewRepo(repo.id)
    message.value = '仓库已删除'
    messageTone.value = 'ok'
    await reload()
  } catch (err) {
    message.value = (err as Error).message || '删除失败'
    messageTone.value = 'bad'
  }
}

async function testRepo(repo: CodeReviewRepo): Promise<void> {
  try {
    const result = await testReviewRepo({ id: repo.id, url: repo.url, branch: repo.branch })
    message.value = result.ok
      ? `连接正常：${result.message ?? ''}`
      : `连接失败：${result.message ?? ''}`
    messageTone.value = result.ok ? 'ok' : 'bad'
  } catch (err) {
    message.value = (err as Error).message || '测试失败'
    messageTone.value = 'bad'
  }
}

async function start(repo: CodeReviewRepo): Promise<void> {
  try {
    await startReview({ repo: repo.id, branch: repo.branch })
    message.value = '已触发评审'
    messageTone.value = 'ok'
    await reload()
  } catch (err) {
    message.value = (err as Error).message || '触发失败'
    messageTone.value = 'bad'
  }
}

async function resolve(run: CodeReviewRun): Promise<void> {
  await resolveReviewRun(run.id, true)
  await reload()
}

async function cancel(run: CodeReviewRun): Promise<void> {
  await cancelReview(run.id)
  await reload()
}

async function notify(run: CodeReviewRun): Promise<void> {
  await notifyReview(run.id)
  message.value = '通知已发送'
  messageTone.value = 'ok'
}

async function removeRun(run: CodeReviewRun): Promise<void> {
  if (!window.confirm(`确认删除运行记录 #${run.id}？`)) return
  await deleteReview(run.id)
  await reload()
}
</script>

<style scoped>
.rv-toggle {
  align-self: end;
  padding-bottom: 8px;
}

.repo-table {
  min-width: 880px;
  table-layout: fixed;
}

.repo-table th:nth-child(2) {
  width: 240px;
}

.rp-name {
  width: 160px;
}

.rp-branch {
  width: 110px;
}

.rp-flag {
  width: 76px;
  text-align: center;
}

.rp-flag input {
  accent-color: var(--accent);
}

.rp-actions {
  width: 214px;
  text-align: right;
}

.rp-cell {
  width: 100%;
  min-width: 0;
}

.runs-table {
  min-width: 940px;
  table-layout: fixed;
}

.runs-table th:nth-child(2) {
  width: 170px;
}

.run-id {
  width: 56px;
}

.run-status {
  width: 132px;
}

.run-trigger {
  width: 84px;
}

.run-time {
  width: 152px;
}

.run-duration {
  width: 80px;
}

.run-comments {
  width: 64px;
}

.run-actions {
  width: 216px;
  text-align: right;
}

.run-repo {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  justify-content: flex-end;
}

.form-grid.three {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

@media (width < 1280px) {
  .form-grid.three {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (width < 1024px) {
  .form-grid.three {
    grid-template-columns: 1fr;
  }
}
.advanced > summary {
  cursor: pointer;
  list-style: none;
}
.advanced > summary::-webkit-details-marker {
  display: none;
}
.advanced[open] > summary {
  margin-bottom: 12px;
}
.check-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  margin-top: 12px;
}
.field-wide {
  grid-column: 1 / -1;
}
</style>
