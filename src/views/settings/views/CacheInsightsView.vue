<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>缓存洞察</h1>
        <p class="page-sub">按方案 / 模型 / 成员 / 会话看 Prompt 缓存命中率、写入成本与回本情况，定位“前缀不稳定”的请求。</p>
      </div>
      <div class="card-tools">
        <div class="seg seg-inline">
          <button v-for="d in periods" :key="d" type="button" :class="['seg-btn', days === d ? 'is-active' : '']" @click="setDays(d)">
            近 {{ d }} 天
          </button>
        </div>
        <button class="btn btn-sm" type="button" :disabled="loading" @click="load">刷新</button>
      </div>
    </header>
    <p v-if="error" class="notice notice-bad">{{ error }}</p>

    <section class="card">
      <header class="card-head">
        <div class="card-title">总览</div>
        <div class="card-hint">{{ report?.from }} ~ {{ report?.to }} · 北京时间</div>
      </header>
      <div class="kpi-grid quality-kpi">
        <div class="kpi"><span>缓存命中率</span><strong :class="hitClass(rate)">{{ rate.toFixed(1) }}%</strong><em>缓存读 / (输入 + 缓存读)</em></div>
        <div class="kpi"><span>缓存读</span><strong>{{ compact(totals.cacheRead) }}</strong><em>命中节省输入</em></div>
        <div class="kpi"><span>缓存写入</span><strong>{{ compact(totals.cacheCreation) }}</strong><em>创建成本来源</em></div>
        <div class="kpi"><span>请求</span><strong>{{ compact(totals.requests) }}</strong><em>所选周期</em></div>
      </div>
    </section>

    <section v-if="report?.suggestions.length" class="card">
      <header class="card-head"><div class="card-title">诊断建议</div></header>
      <ul class="advice-list">
        <li v-for="(item, idx) in report.suggestions" :key="idx">{{ item }}</li>
      </ul>
      <p v-if="report?.unpriced.length" class="muted small">
        未定价模型：{{ report.unpriced.join('、') }}（ROI 显示为 —，牌价可在「产出质量 → 产出设置」配置）
      </p>
    </section>

    <section class="card">
      <header class="card-head"><div class="card-title">按模型</div></header>
      <div class="table-wrap">
        <table class="table cache-table">
          <colgroup>
            <col /><col style="width: 110px" /><col style="width: 84px" /><col style="width: 130px" />
            <col style="width: 130px" /><col style="width: 80px" />
          </colgroup>
          <thead>
            <tr><th>方案 / 模型</th><th>请求</th><th>命中率</th><th>输入 / 缓存读</th><th>写入 / 读成本</th><th>ROI</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in report?.models ?? []" :key="`${row.profile}/${row.model}`">
              <td><div class="row-name">{{ row.model }}</div><div class="muted">{{ row.profile }}</div></td>
              <td>{{ compact(row.requests) }}</td>
              <td><span :class="['rate', hitClass(row.hitRate)]">{{ row.hitRate.toFixed(1) }}%</span></td>
              <td>{{ compact(row.inputTokens) }} / {{ compact(row.cacheRead) }}</td>
              <td>${{ money(row.cacheWriteCost) }} / ${{ money(row.cacheSavedCost) }}</td>
              <td><span v-if="row.priced && row.cacheROI > 0" :class="row.cacheROI >= 1 ? 'good' : 'warn'">{{ row.cacheROI.toFixed(2) }}</span><span v-else class="muted">—</span></td>
            </tr>
            <tr v-if="!report?.models.length"><td colspan="6" class="table-empty">所选周期暂无请求数据。</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <div class="two-cols">
      <section class="card">
        <header class="card-head"><div class="card-title">成员命中率</div></header>
        <div class="table-wrap">
          <table class="table mini-table">
            <thead><tr><th>成员</th><th style="width: 84px">命中率</th><th style="width: 110px">输入 / 读</th></tr></thead>
            <tbody>
              <tr v-for="member in report?.members ?? []" :key="member.userKey">
                <td><div class="row-name">{{ member.name }}</div><div class="muted mono-sm">{{ member.userKey.slice(0, 12) }}…</div></td>
                <td><span :class="['rate', hitClass(member.hitRate)]">{{ member.hitRate.toFixed(1) }}%</span></td>
                <td>{{ compact(member.inputTokens) }} / {{ compact(member.cacheRead) }}</td>
              </tr>
              <tr v-if="!report?.members.length"><td colspan="3" class="table-empty">暂无成员数据。</td></tr>
            </tbody>
          </table>
        </div>
      </section>
      <section class="card">
        <header class="card-head">
          <div>
            <div class="card-title">缓存低效会话</div>
            <div class="card-hint">有缓存写入但几乎无缓存读，前缀可能每次变化</div>
          </div>
        </header>
        <div class="table-wrap">
          <table class="table mini-table">
            <thead><tr><th>会话</th><th style="width: 110px">写入 / 读</th><th style="width: 76px">命中率</th></tr></thead>
            <tbody>
              <tr v-for="session in report?.sessions ?? []" :key="`${session.userKey}/${session.session}`">
                <td><div class="row-name mono-sm">{{ session.session }}</div><div class="muted">{{ session.name }} · {{ session.profile }}</div></td>
                <td>{{ compact(session.cacheCreation) }} / {{ compact(session.cacheRead) }}</td>
                <td><span class="rate bad">{{ session.hitRate.toFixed(1) }}%</span></td>
              </tr>
              <tr v-if="!report?.sessions.length"><td colspan="3" class="table-empty">暂无缓存低效会话。</td></tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { getCacheInsights, type CacheInsightsReport } from '@/api/endpoints'

const periods = [7, 30, 90]
const days = ref(30)
const report = ref<CacheInsightsReport | null>(null)
const loading = ref(false)
const error = ref('')

const totals = computed(() => report.value?.totals ?? { requests: 0, inputTokens: 0, outputTokens: 0, cacheCreation: 0, cacheRead: 0, hitRate: 0 })
const rate = computed(() => totals.value.hitRate ?? 0)

onMounted(load)

function setDays(value: number): void {
  days.value = value
  void load()
}

async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    report.value = await getCacheInsights(days.value)
  } catch (err) {
    error.value = (err as Error).message || '加载失败'
  } finally {
    loading.value = false
  }
}

function hitClass(value: number): string {
  if (value >= 70) return 'good'
  if (value >= 40) return 'warn'
  return 'bad'
}

function compact(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`
  return String(n ?? 0)
}

function money(n: number): string {
  if (!n) return '0.00'
  if (n < 0.01) return n.toFixed(4)
  return n.toFixed(2)
}
</script>

<style scoped>
.seg-inline { display: inline-flex; }
.quality-kpi { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.kpi { display: grid; gap: 4px; }
.kpi span { color: var(--ink-soft); font-size: 12px; }
.kpi strong { font-size: 24px; }
.kpi em { color: var(--ink-soft); font-size: 12px; font-style: normal; }
.rate { font-weight: 600; }
.good { color: var(--accent); }
.warn { color: #a1680a; }
.bad { color: #b42318; }
.advice-list { margin: 0; padding-left: 20px; display: grid; gap: 8px; font-size: 13px; }
.two-cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; }
.cache-table { table-layout: fixed; }
.mini-table { table-layout: fixed; }
.row-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
.mono-sm { font-family: var(--mono, monospace); font-size: 11px; }
.muted { color: var(--ink-soft); }
.small { font-size: 12px; }
@media (max-width: 1100px) {
  .quality-kpi { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .two-cols { grid-template-columns: 1fr; }
}
</style>
