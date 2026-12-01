<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>评审质量</h1>
        <p class="page-sub">
          评审运行的趋势、意见分布与未解决积压；仓库门禁供 CI 在合并前查询。
        </p>
      </div>
      <div class="card-tools">
        <div class="seg seg-inline">
          <button
            v-for="d in periods"
            :key="d"
            type="button"
            :class="['seg-btn', days === d ? 'is-active' : '']"
            @click="setDays(d)"
          >
            近 {{ d }} 天
          </button>
        </div>
        <button class="btn btn-sm" type="button" :disabled="loading" @click="load">刷新</button>
      </div>
    </header>

    <p v-if="error" class="notice notice-bad">{{ error }}</p>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">总览</div>
          <div class="card-hint">{{ data?.from }} ~ {{ data?.to }} · 北京时间</div>
        </div>
        <select v-model="repo" class="select compact-select" @change="onRepoChange">
          <option value="">全部仓库</option>
          <option v-for="repoItem in data?.repos ?? []" :key="repoItem.repoId" :value="repoItem.repoId">
            {{ repoItem.repoName }}
          </option>
        </select>
      </header>
      <div class="kpi-grid quality-kpi">
        <div class="kpi"><span>评审运行</span><strong>{{ tot.runs }}</strong><em>完成 {{ tot.completed }}</em></div>
        <div class="kpi"><span>意见总数</span><strong>{{ tot.comments }}</strong><em>均 {{ fmt(tot.avgCommentsPerRun) }} 条/次</em></div>
        <div class="kpi"><span>未解决运行</span><strong class="warn">{{ tot.unresolvedRuns }}</strong><em>{{ tot.unresolvedComments }} 条意见</em></div>
        <div class="kpi"><span>平均解决时长</span><strong>{{ fmtHours(tot.avgResolveHours) }}</strong><em>已解决 {{ tot.resolvedRuns }} 次</em></div>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">每日趋势</div>
          <div class="card-hint">绿柱=运行次数，灰点=意见数（悬停看数值）</div>
        </div>
      </header>
      <div v-if="data?.points?.length" class="trend">
        <div v-for="point in data.points" :key="point.date" class="trend-col" :title="`${point.date}：${point.runs} 次运行 / ${point.comments} 条意见`">
          <div class="trend-bars">
            <i class="bar-runs" :style="{ height: barHeight(point.runs, peakRuns) }"></i>
            <i class="bar-comments" :style="{ height: barHeight(point.comments, peakComments) }"></i>
          </div>
          <span>{{ point.date.slice(5) }}</span>
        </div>
      </div>
      <p v-else class="muted table-empty">所选周期暂无评审数据。</p>
    </section>

    <div class="quality-cols">
      <section class="card">
        <header class="card-head"><div class="card-title">意见类型 Top</div></header>
        <div v-if="data?.topTypes?.length" class="type-list">
          <div v-for="item in data.topTypes" :key="item.type" class="type-row">
            <span>{{ item.type }}</span>
            <div class="type-bar"><i :style="{ width: typeWidth(item.count) }"></i></div>
            <b>{{ item.count }}</b>
          </div>
        </div>
        <p v-else class="muted table-empty">暂无评论可分类。</p>
      </section>

      <section class="card">
        <header class="card-head">
          <div>
            <div class="card-title">未解决运行</div>
            <div class="card-hint">最近 20 条，建议逐条处理或标记已解决</div>
          </div>
        </header>
        <div class="table-wrap">
          <table class="table quality-runs">
            <thead>
              <tr><th style="width: 74px">运行</th><th>仓库 / 分支</th><th style="width: 76px">意见</th><th style="width: 120px">时间</th></tr>
            </thead>
            <tbody>
              <tr v-for="run in data?.topUnresolved ?? []" :key="run.id">
                <td>#{{ run.id }}</td>
                <td>
                  <div>{{ run.repoName }}</div>
                  <div class="muted mono-sm">{{ run.branch || '—' }}</div>
                </td>
                <td>{{ run.comments }}</td>
                <td class="nowrap">{{ bjClock(run.createdAt) }}</td>
              </tr>
              <tr v-if="!data?.topUnresolved?.length">
                <td colspan="4" class="table-empty">没有未解决的评审运行。</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">门禁设置与状态</div>
          <div class="card-hint">
            CI 调 <code>GET /api/review/gate?repo=&lt;repoId&gt;</code>，用 <code>Authorization: Bearer &lt;gateToken&gt;</code>；超过阈值返回 pass=false。
          </div>
        </div>
        <button class="btn btn-primary btn-sm" type="button" :disabled="saving" @click="saveGate">
          {{ saving ? '保存中…' : '保存门禁' }}
        </button>
      </header>
      <div class="form-grid gate-grid">
        <label class="field checkbox-field">
          <input v-model="gateEnabled" type="checkbox" />
          <span>启用质量门禁（仅状态展示，CI 仍可自行决定是否阻断）</span>
        </label>
        <label class="field">
          <span>允许未解决运行数</span>
          <input v-model.number="maxRuns" class="input" type="number" min="0" />
        </label>
        <label class="field">
          <span>允许未解决意见数</span>
          <input v-model.number="maxComments" class="input" type="number" min="0" />
        </label>
        <label class="field">
          <span>CI Token（留空不修改）</span>
          <input v-model="gateToken" class="input" type="password" placeholder="用于 CI 免会话查询" />
        </label>
      </div>
      <div v-if="gate" :class="['gate-state', !gate.gateEnabled ? 'is-off' : gate.pass ? 'is-pass' : 'is-block']">
        <b>{{ !gate.gateEnabled ? '门禁未启用' : gate.pass ? '门禁通过' : '门禁未通过' }}</b>
        <span>{{ gate.repoName || gate.repo }} · 未解决 {{ gate.unresolvedRuns }} 次运行 / {{ gate.unresolvedComments }} 条意见</span>
        <span class="muted">阈值 {{ gate.thresholds.maxUnresolvedRuns }} / {{ gate.thresholds.maxUnresolvedComments }}</span>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { getReviewGate, getReviewQuality, getReviewSettings, saveReviewSettings, type ReviewGateResult, type ReviewQuality } from '@/api/endpoints'
import { bjClock } from '@/utils/time'

const periods = [7, 30, 90]
const days = ref(30)
const repo = ref('')
const data = ref<ReviewQuality | null>(null)
const gate = ref<ReviewGateResult | null>(null)
const error = ref('')
const loading = ref(false)
const saving = ref(false)
const gateEnabled = ref(false)
const maxRuns = ref(0)
const maxComments = ref(5)
const gateToken = ref('')

const tot = computed(() => data.value?.totals ?? {
  runs: 0, completed: 0, comments: 0, resolvedRuns: 0, unresolvedRuns: 0,
  unresolvedComments: 0, avgCommentsPerRun: 0, avgResolveHours: 0,
})
const peakRuns = computed(() => Math.max(1, ...(data.value?.points ?? []).map((p) => p.runs)))
const peakComments = computed(() => Math.max(1, ...(data.value?.points ?? []).map((p) => p.comments)))

onMounted(load)

function setDays(value: number): void {
  days.value = value
  void load()
}

async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    data.value = await getReviewQuality(days.value, repo.value)
    if (!repo.value && (data.value.repos ?? []).length > 0) {
      repo.value = data.value.repos[0].repoId
      data.value = await getReviewQuality(days.value, repo.value)
    }
    await loadGate()
    await loadGateSettings()
  } catch (err) {
    error.value = (err as Error).message || '加载失败'
  } finally {
    loading.value = false
  }
}

function onRepoChange(): void {
  void load()
}

async function loadGate(): Promise<void> {
  if (!repo.value) {
    gate.value = null
    return
  }
  try {
    gate.value = await getReviewGate(repo.value)
  } catch (err) {
    gate.value = null
    error.value = (err as Error).message || '门禁状态加载失败'
  }
}

async function loadGateSettings(): Promise<void> {
  try {
    const raw = (await getReviewSettings()) as unknown as Record<string, unknown>
    gateEnabled.value = Boolean(raw.gateEnabled)
    maxRuns.value = Number(raw.gateMaxUnresolvedRuns ?? 0)
    maxComments.value = Number(raw.gateMaxUnresolvedComments ?? 5)
    gateToken.value = ''
  } catch {
    /* 设置读取失败不阻塞趋势 */
  }
}

async function saveGate(): Promise<void> {
  saving.value = true
  error.value = ''
  try {
    const payload: Record<string, unknown> = {
      gateEnabled: gateEnabled.value,
      gateMaxUnresolvedRuns: maxRuns.value,
      gateMaxUnresolvedComments: maxComments.value,
    }
    if (gateToken.value.trim()) payload.gateToken = gateToken.value.trim()
    await saveReviewSettings(payload)
    gateToken.value = ''
    await loadGate()
  } catch (err) {
    error.value = (err as Error).message || '保存失败'
  } finally {
    saving.value = false
  }
}

function barHeight(value: number, max: number): string {
  if (!value) return '2px'
  return `${Math.max(6, Math.round((value / max) * 100))}%`
}

function typeWidth(count: number): string {
  const max = Math.max(1, ...(data.value?.topTypes ?? []).map((t) => t.count))
  return `${Math.max(6, Math.round((count / max) * 100))}%`
}

function fmt(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1)
}

function fmtHours(h: number): string {
  if (!h) return '—'
  if (h >= 24) return `${(h / 24).toFixed(1)} 天`
  return `${h.toFixed(1)} 小时`
}
</script>

<style scoped>
.seg-inline { display: inline-flex; }
.quality-kpi { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.kpi { display: grid; gap: 4px; }
.kpi span { color: var(--ink-soft); font-size: 12px; }
.kpi strong { font-size: 24px; }
.kpi em { color: var(--ink-soft); font-size: 12px; font-style: normal; }
.kpi strong.warn { color: var(--warning, #a1680a); }
.trend { display: flex; align-items: flex-end; gap: 6px; height: 150px; padding-top: 8px; overflow-x: auto; }
.trend-col { flex: 1 0 18px; display: flex; flex-direction: column; align-items: center; gap: 4px; height: 100%; justify-content: flex-end; }
.trend-bars { display: flex; align-items: flex-end; gap: 2px; height: 120px; width: 100%; justify-content: center; }
.trend-bars i { width: 5px; border-radius: 2px 2px 0 0; display: block; }
.bar-runs { background: var(--accent); }
.bar-comments { background: var(--border-strong); }
.trend-col span { font-size: 10px; color: var(--ink-soft); white-space: nowrap; }
.quality-cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 16px; }
.type-list { display: grid; gap: 10px; }
.type-row { display: grid; grid-template-columns: 100px minmax(0, 1fr) 36px; align-items: center; gap: 8px; font-size: 13px; }
.type-bar { height: 8px; background: var(--surface-subtle); border-radius: 4px; overflow: hidden; }
.type-bar i { display: block; height: 100%; background: var(--blue, #4a6fa5); border-radius: 4px; }
.gate-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.gate-state { margin-top: 14px; display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: baseline; padding: 10px 12px; border-radius: var(--radius-sm); font-size: 13px; }
.gate-state.is-pass { background: color-mix(in srgb, var(--accent) 10%, transparent); color: var(--accent); }
.gate-state.is-block { background: color-mix(in srgb, #b42318 10%, transparent); color: #b42318; }
.gate-state.is-off { background: var(--surface-subtle); color: var(--ink-soft); }
.compact-select { width: 200px; }
@media (max-width: 1100px) {
  .quality-kpi { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .quality-cols { grid-template-columns: 1fr; }
  .gate-grid { grid-template-columns: 1fr; }
}
</style>
