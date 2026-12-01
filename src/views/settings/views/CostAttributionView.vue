<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>成本归因</h1>
        <p class="page-sub">
          按项目 / 仓库 / 成员聚合加权 Token 与等值成本；项目来自请求头 <code>X-CC-Project</code>，仅离线聚合。
        </p>
      </div>
      <div class="card-tools">
        <button class="btn btn-sm" type="button" :disabled="loading" @click="load">刷新</button>
        <button class="btn btn-sm" type="button" :disabled="!report" @click="exportCsv">导出 CSV</button>
      </div>
    </header>

    <section class="card">
      <header class="card-head">
        <div class="seg">
          <button
            v-for="item in dimensions"
            :key="item.key"
            type="button"
            :class="['seg-btn', dimension === item.key ? 'is-active' : '']"
            @click="changeDimension(item.key)"
          >
            {{ item.label }}
          </button>
        </div>
        <div class="range-row">
          <label>开始 <input v-model="from" type="date" class="input" @change="load" /></label>
          <label>结束 <input v-model="to" type="date" class="input" @change="load" /></label>
        </div>
      </header>
      <div class="kpi-grid quality-kpi">
        <div class="kpi"><span>等值成本</span><strong>${{ money(report?.totalCost ?? 0) }}</strong><em>{{ report?.note ? '按当前牌价折算' : '—' }}</em></div>
        <div class="kpi"><span>加权 Token</span><strong>{{ compact(report?.totalWeightedTokens ?? 0) }}</strong><em>输入+输出+cache</em></div>
        <div class="kpi"><span>条目</span><strong>{{ report?.rows.length ?? 0 }}</strong><em>{{ dimensionLabel }}维度</em></div>
        <div class="kpi"><span>未定价模型</span><strong>{{ report?.unpriced.length ?? 0 }}</strong><em :title="report?.unpriced.join('、')">{{ (report?.unpriced ?? []).slice(0, 3).join('、') || '全部已定价' }}</em></div>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">{{ dimensionLabel }}明细</div>
          <div class="card-hint">{{ report?.from }} ~ {{ report?.to }} · 成本为参考牌价折算，非实际账单</div>
        </div>
      </header>
      <div class="table-wrap">
        <table class="table cost-table">
          <colgroup>
            <col />
            <col style="width: 150px" />
            <col style="width: 96px" />
            <col style="width: 120px" />
            <col style="width: 130px" />
            <col style="width: 110px" />
            <col style="width: 110px" />
          </colgroup>
          <thead>
            <tr>
              <th>{{ dimensionLabel }}</th>
              <th>加权 Token / 占比</th>
              <th>请求{{ dimension === 'repo' ? ' / 运行' : '' }}</th>
              <th>输入 / 输出</th>
              <th>缓存写 / 读</th>
              <th>等值成本</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in report?.rows ?? []" :key="row.key">
              <td>
                <div class="row-name">{{ row.name }}</div>
                <div v-if="dimension === 'member'" class="muted mono-sm">{{ row.key }}</div>
              </td>
              <td>
                <div>{{ compact(row.weightedTokens) }}</div>
                <div class="share"><i :style="{ width: shareWidth(row.weightedTokens) }"></i></div>
              </td>
              <td>{{ row.requests }}</td>
              <td>{{ compact(row.inputTokens) }} / {{ compact(row.outputTokens) }}</td>
              <td>{{ compact(row.cacheCreation) }} / {{ compact(row.cacheRead) }}</td>
              <td>${{ money(row.cost) }}<span v-if="!row.priced" class="muted">（未定价）</span></td>
              <td>
                <span v-if="dimension === 'repo' && row.unresolved" class="badge badge-warn">{{ row.unresolved }} 未解决</span>
                <span v-else class="muted">—</span>
              </td>
            </tr>
            <tr v-if="!report?.rows.length">
              <td colspan="7" class="table-empty">
                所选周期暂无{{ dimensionLabel }}数据。项目维度需要请求方携带 <code>X-CC-Project</code> 头。
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { downloadCostAttribution, getCostAttribution, type CostAttributionReport, type CostDimension } from '@/api/endpoints'

const dimensions: { key: CostDimension; label: string }[] = [
  { key: 'project', label: '按项目' },
  { key: 'repo', label: '按仓库' },
  { key: 'member', label: '按成员' },
]
const dimension = ref<CostDimension>('project')
const report = ref<CostAttributionReport | null>(null)
const from = ref('')
const to = ref('')
const loading = ref(false)
const dimensionLabel = computed(() => dimensions.find((d) => d.key === dimension.value)?.label.replace('按', '') || '维度')

onMounted(() => {
  const now = new Date()
  const start = new Date(now.getTime() - 29 * 86400000)
  to.value = dateStr(now)
  from.value = dateStr(start)
  void load()
})

function dateStr(d: Date): string {
  const y = d.getFullYear()
  const m = `${d.getMonth() + 1}`.padStart(2, '0')
  const day = `${d.getDate()}`.padStart(2, '0')
  return `${y}-${m}-${day}`
}

async function load(): Promise<void> {
  if (!from.value || !to.value) return
  loading.value = true
  try {
    report.value = await getCostAttribution(dimension.value, from.value, to.value)
  } catch (err) {
    report.value = null
    alert((err as Error).message || '加载失败')
  } finally {
    loading.value = false
  }
}

function changeDimension(next: CostDimension): void {
  dimension.value = next
  void load()
}

async function exportCsv(): Promise<void> {
  const { blob, filename } = await downloadCostAttribution(dimension.value, from.value, to.value)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

const maxWeighted = computed(() => Math.max(1, ...(report.value?.rows ?? []).map((r) => r.weightedTokens)))

function shareWidth(value: number): string {
  return `${Math.max(2, Math.round((value / maxWeighted.value) * 100))}%`
}

function money(n: number): string {
  if (!n) return '0.00'
  if (n < 0.01) return n.toFixed(4)
  return n.toFixed(2)
}

function compact(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`
  return String(n)
}
</script>

<style scoped>
.range-row { display: flex; gap: 12px; align-items: center; }
.range-row label { display: flex; gap: 6px; align-items: center; font-size: 12px; color: var(--ink-soft); }
.range-row .input { width: 150px; }
.quality-kpi { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.kpi { display: grid; gap: 4px; }
.kpi span { color: var(--ink-soft); font-size: 12px; }
.kpi strong { font-size: 24px; }
.kpi em { color: var(--ink-soft); font-size: 12px; font-style: normal; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cost-table { table-layout: fixed; min-width: 880px; }
.row-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
.share { margin-top: 4px; height: 5px; background: var(--surface-subtle); border-radius: 3px; overflow: hidden; width: 100%; }
.share i { display: block; height: 100%; background: var(--accent); border-radius: 3px; }
.badge-warn { background: color-mix(in srgb, #a1680a 14%, transparent); color: #a1680a; }
@media (max-width: 1100px) {
  .quality-kpi { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
