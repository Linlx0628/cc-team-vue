<template>
  <section class="card">
    <header class="card-head">
      <div>
        <p class="eyebrow">Code Review</p>
        <h2>代码评审</h2>
        <p class="muted">评审仓库的合并提交，产出评论并推送到通知渠道。</p>
      </div>
      <div class="toolbar">
        <button class="btn ghost sm" @click="reload">刷新</button>
        <button class="btn accent sm" @click="saveSettings">保存设置</button>
      </div>
    </header>

    <div class="bullet">
      <h3>基础设置</h3>
      <div class="form-grid">
        <label class="check-line">
          <input v-model="form.enabled" type="checkbox" />
          启用代码评审
        </label>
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
            :placeholder="form.hasWebhookSecret ? '已配置（留空不修改）' : ''"
          />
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
      </div>
    </div>

    <div class="bullet">
      <h3>评审仓库</h3>
      <table class="table">
        <thead>
          <tr>
            <th>名称</th>
            <th>仓库地址</th>
            <th>分支</th>
            <th>推送触发</th>
            <th>启用</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="repo in repos" :key="repo.id">
            <td><input v-model="repo.name" class="input sm" /></td>
            <td>
              <input
                v-model="repo.url"
                class="input sm"
                placeholder="https://github.com/org/repo"
              />
            </td>
            <td><input v-model="repo.branch" class="input sm" placeholder="main" /></td>
            <td><input v-model="repo.pushTrigger" type="checkbox" /></td>
            <td><input v-model="repo.enabled" type="checkbox" /></td>
            <td>
              <div class="toolbar">
                <button class="btn ghost xs" @click="testRepo(repo)">测试</button>
                <button class="btn accent xs" @click="saveRepo(repo)">保存</button>
                <button class="btn ghost xs" @click="start(repo)">触发评审</button>
                <button class="btn danger xs" @click="removeRepo(repo)">删除</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <button class="btn ghost sm" @click="addRepo">＋ 添加仓库</button>
    </div>

    <div class="bullet">
      <h3>运行记录</h3>
      <table class="table">
        <thead>
          <tr>
            <th>#</th>
            <th>仓库</th>
            <th>状态</th>
            <th>触发</th>
            <th>开始</th>
            <th>耗时</th>
            <th>评论</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="run in runs" :key="run.id">
            <td>{{ run.id }}</td>
            <td>{{ run.repo ?? run.repoId ?? '—' }}</td>
            <td>
              <span class="badge" :class="runTone(run.status)">{{
                run.statusLabel ?? run.status
              }}</span>
            </td>
            <td>{{ run.trigger ?? '—' }}</td>
            <td>{{ run.createdAt ? bjClock(run.createdAt) : '—' }}</td>
            <td>{{ run.durationMs ? fmtDuration(run.durationMs) : '—' }}</td>
            <td>{{ run.comments ?? run.pendingComments ?? 0 }}</td>
            <td>
              <div class="toolbar">
                <button v-if="isResolvable(run)" class="btn ghost xs" @click="resolve(run)">
                  标记已解决
                </button>
                <button v-if="isCancellable(run)" class="btn ghost xs" @click="cancel(run)">
                  取消
                </button>
                <button class="btn ghost xs" @click="notify(run)">通知</button>
                <button class="btn danger xs" @click="removeRun(run)">删除</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="runs.length === 0" class="muted">暂无评审运行。</p>
    </div>

    <p v-if="message" class="notice" :class="messageTone">{{ message }}</p>
  </section>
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
})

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
    await saveReviewSettings({ ...form })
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
.card-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  align-items: flex-start;
}
.card-head h2 {
  margin: 2px 0 4px;
  font-size: 22px;
}
.bullet {
  border-top: 1px solid var(--border);
  padding-top: 14px;
  margin-top: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.bullet h3 {
  margin: 0;
  font-size: 14px;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.check-line {
  display: flex;
  gap: 6px;
  align-items: center;
  font-size: 13px;
  color: var(--dim);
}
</style>
