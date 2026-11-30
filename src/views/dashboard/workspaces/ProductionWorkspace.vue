<script setup lang="ts">
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import type { ChartData } from 'chart.js'
import { computed, ref, watch } from 'vue'

import {
  getProductionAlerts,
  getProductionProjects,
  getProductionSettings,
  getProductionSummary,
  getProductionUser,
  markProductionAlertsSeen,
  productionReportUrl,
  pruneProduction,
  saveProductionSettings,
} from '@/api/endpoints'
import type { ProductionUserDetail } from '@/api/types'
import { usePageVisible } from '@/app/usePageVisible'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { useUiStore } from '@/stores/ui'
import { fmtNum, fmtPercent, fmtPoints, fmtRatio, percentOf } from '@/utils/format'
import { bjClock } from '@/utils/time'

defineProps<{ refreshTick: number }>()

const ui = useUiStore()
const client = useQueryClient()
const { pageVisible } = usePageVisible()

type RangeKey = 'today' | '7d' | '30d'
const range = ref<RangeKey>('7d')
const RANGE_LABELS: Record<RangeKey, string> = {
  today: '今天',
  '7d': '近 7 天',
  '30d': '近 30 天',
}
const RANGE_KEYS: RangeKey[] = ['today', '7d', '30d']

const summaryQuery = useQuery({
  queryKey: computed(() => ['production-summary', range.value]),
  queryFn: () => getProductionSummary(range.value),
  refetchInterval: computed(() => (pageVisible.value ? 30_000 : false)),
})

// 项目/告警都按 range 请求（Go production_routes.go 三个路由都支持 ?range=）。
const projectsQuery = useQuery({
  queryKey: computed(() => ['production-projects', range.value]),
  queryFn: () => getProductionProjects(range.value),
  refetchInterval: computed(() => (pageVisible.value ? 60_000 : false)),
})

const alertsQuery = useQuery({
  queryKey: computed(() => ['production-alerts', range.value]),
  queryFn: () => getProductionAlerts(range.value),
  refetchInterval: computed(() => (pageVisible.value ? 30_000 : false)),
})

const summary = computed(() => summaryQuery.data.value)
const rows = computed(() => summary.value?.rows ?? [])
const alerts = computed(() => alertsQuery.data.value?.rows ?? [])
const projects = computed(() => projectsQuery.data.value?.rows ?? [])
const unseenCount = computed(() => alerts.value.filter((alert) => !alert.seen).length)
const totalLines = computed(() => rows.value.reduce((sum, row) => sum + (row.net_lines ?? 0), 0))
const totalFiles = computed(() => rows.value.reduce((sum, row) => sum + (row.files ?? 0), 0))
const totalToolCalls = computed(() =>
  rows.value.reduce((sum, row) => sum + (row.tool_calls ?? 0), 0),
)
const projectTotalNet = computed(() =>
  projects.value.reduce((sum, project) => sum + Math.max(0, project.net_lines ?? 0), 0),
)

/** 失败率 ≥30% 橙、<10% 绿；重写率 ≥80% 橙、<30% 绿；验证密度 0 橙、0.1–0.8 绿。 */
function rateTone(kind: 'fail' | 'rewrite' | 'verify', value: number): string {
  if (kind === 'fail') return value >= 0.3 ? 'warn' : value < 0.1 ? 'ok' : ''
  if (kind === 'rewrite') return value >= 0.8 ? 'warn' : value < 0.3 ? 'ok' : ''
  return value === 0 ? 'warn' : value >= 0.1 && value <= 0.8 ? 'ok' : ''
}

function rateClass(kind: 'fail' | 'rewrite' | 'verify', value: number): string {
  const tone = rateTone(kind, value)
  return tone ? `rate-${tone}` : ''
}

// ── 单用户产出下钻 ─────────────────────────────────────────────
const drillKey = ref('')
const drillOpen = ref(false)
const drillQuery = useQuery({
  queryKey: computed(() => ['production-user', drillKey.value, range.value]),
  queryFn: () => getProductionUser(drillKey.value, range.value),
  enabled: computed(() => drillOpen.value && Boolean(drillKey.value)),
})

const drill = computed<ProductionUserDetail | null>(
  () => (drillQuery.data.value ?? null) as unknown as ProductionUserDetail | null,
)
const drillDays = computed(() => (drill.value?.days ?? []).slice(-30))
const drillChart = computed<ChartData<'line'>>(() => ({
  labels: drillDays.value.map((day) => day.date.slice(5)),
  datasets: [
    {
      label: '净产出行数',
      data: drillDays.value.map((day) => (day.la ?? 0) - (day.ld ?? 0)),
      borderColor: '#2f6e50',
      backgroundColor: 'rgba(47, 110, 80, 0.16)',
      fill: true,
      tension: 0.25,
      pointRadius: 2,
    },
  ],
}))

const drillTotals = computed(() => {
  const totals = drill.value?.totals
  if (totals) {
    return {
      toolCalls: totals.tool_calls ?? 0,
      edits: totals.edit_count ?? 0,
      add: totals.lines_add ?? 0,
      del: totals.lines_del ?? 0,
      net: totals.net_lines ?? (totals.lines_add ?? 0) - (totals.lines_del ?? 0),
      files: totals.files ?? drill.value?.files.length ?? 0,
    }
  }
  const days = drill.value?.days ?? []
  const add = days.reduce((sum, day) => sum + (day.la ?? 0), 0)
  const del = days.reduce((sum, day) => sum + (day.ld ?? 0), 0)
  return {
    toolCalls: (drill.value?.tools ?? []).reduce((sum, tool) => sum + (tool.calls ?? 0), 0),
    edits: (drill.value?.tools ?? []).reduce((sum, tool) => sum + (tool.file_edits ?? 0), 0),
    add,
    del,
    net: add - del,
    files: drill.value?.files.length ?? 0,
  }
})

const drillZeroOutput = computed(
  () => drillTotals.value.toolCalls > 0 && drillTotals.value.edits === 0,
)

function filePathOf(file: ProductionUserDetail['files'][number]): string {
  return file.path || file.file_path || ''
}

function fileAddOf(file: ProductionUserDetail['files'][number]): number {
  return file.lines_add ?? file.la ?? 0
}

function shortPath(path: string): string {
  const parts = path.split('/').filter(Boolean)
  return parts.length <= 2 ? path : `…/${parts.slice(-2).join('/')}`
}

function openDrill(key: string, event: Event): void {
  event.preventDefault()
  drillKey.value = key
  drillOpen.value = true
}

function reportHref(): string {
  return productionReportUrl(range.value)
}

// ── 产出设置 ───────────────────────────────────────────────────
const settingsOpen = ref(false)
const settingsBusy = ref(false)
const pruneDays = ref(90)
const settingsForm = ref({ enabled: false, storeFilePaths: false, fileTools: '', costRates: '{}' })

const settingsQuery = useQuery({
  queryKey: ['production-settings'],
  queryFn: getProductionSettings,
  enabled: computed(() => settingsOpen.value),
})

watch(settingsQuery.data, (value) => {
  if (!value) return
  const tracking = (value.productionTracking ?? {}) as Record<string, unknown>
  settingsForm.value = {
    enabled: Boolean(tracking.enabled),
    storeFilePaths: Boolean(tracking.storeFilePaths),
    fileTools: Array.isArray(tracking.fileTools) ? tracking.fileTools.join(', ') : '',
    costRates: JSON.stringify(value.costRates ?? {}, null, 2),
  }
})

async function saveSettings(): Promise<void> {
  settingsBusy.value = true
  try {
    let costRates: unknown = {}
    try {
      costRates = JSON.parse(settingsForm.value.costRates || '{}')
    } catch {
      ui.toast('成本牌价 JSON 格式不正确', 'error')
      return
    }
    await saveProductionSettings({
      productionTracking: {
        enabled: settingsForm.value.enabled,
        storeFilePaths: settingsForm.value.storeFilePaths,
        fileTools: settingsForm.value.fileTools
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      },
      costRates,
    })
    ui.toast('产出设置已保存')
    settingsOpen.value = false
    await client.invalidateQueries({ queryKey: ['production-summary'] })
    await client.invalidateQueries({ queryKey: ['production-costs'] })
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '保存失败', 'error')
  } finally {
    settingsBusy.value = false
  }
}

async function prune(): Promise<void> {
  if (!window.confirm(`确认清理 ${pruneDays.value} 天前的产出事件？`)) return
  try {
    await pruneProduction(pruneDays.value)
    ui.toast('产出事件已清理')
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '清理失败', 'error')
  }
}

// ── 告警已读：单条精确标记；id=0 一次请求标记全部 ──────────────────
const markingId = ref<number | string | null>(null)

async function markSeen(id: number | string): Promise<void> {
  const target = typeof id === 'string' ? Number(id) : id
  if (!Number.isFinite(target)) {
    ui.toast('告警 ID 不合法，无法标记', 'error')
    return
  }
  markingId.value = id
  try {
    await markProductionAlertsSeen(target)
    await client.invalidateQueries({ queryKey: ['production-alerts'] })
    await client.invalidateQueries({ queryKey: ['production-summary'] })
    ui.toast(id === 0 ? '全部告警已标记为已读' : '告警已标记为已读')
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '操作失败', 'error')
  } finally {
    markingId.value = null
  }
}
</script>

<template>
  <div class="stack ws">
    <section class="metrics">
      <MetricCard label="净产出" :value="fmtNum(totalLines)" :sub="`${RANGE_LABELS[range]} · 行`" />
      <MetricCard label="改动文件" :value="fmtNum(totalFiles)" sub="去重文件数" />
      <MetricCard
        label="人均净产出"
        :value="rows.length ? fmtNum(Math.round(totalLines / rows.length)) : '—'"
        sub="净产出行数 ÷ 活跃成员"
      />
      <MetricCard
        label="工具调用"
        :value="fmtNum(totalToolCalls)"
        :sub="`${rows.length} 人有工具活动`"
      />
      <MetricCard
        label="未读告警"
        :value="fmtNum(unseenCount)"
        :tone="unseenCount > 0 ? 'warn' : 'default'"
        sub="产出质量告警"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">产出质量</h2>
          <p class="card-hint">
            净产出 {{ fmtNum(totalLines) }} 行 · {{ rows.length }} 人有工具活动 ·
            {{ RANGE_LABELS[range] }}
          </p>
        </div>
        <div class="card-tools">
          <div class="seg">
            <button
              v-for="key in RANGE_KEYS"
              :key="key"
              type="button"
              :class="{ on: range === key }"
              @click="range = key"
            >
              {{ RANGE_LABELS[key] }}
            </button>
          </div>
          <a class="btn btn-sm" :href="reportHref()" target="_blank" rel="noreferrer"
            >下载 HTML 报告</a
          >
          <button class="btn btn-sm" type="button" @click="settingsOpen = true">产出设置</button>
          <button class="btn btn-sm" type="button" @click="summaryQuery.refetch()">刷新</button>
        </div>
      </header>

      <div v-if="summaryQuery.isPending.value" class="skeleton" style="height: 140px" />
      <div v-else-if="summaryQuery.isError.value" class="notice notice-bad">
        产出质量数据加载失败
      </div>
      <EmptyState
        v-else-if="rows.length === 0"
        text="所选周期暂无产出数据"
        hint="开启「设置 → 产出与成本 → 产出追踪」后才有数据。"
      />
      <template v-else>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>用户</th>
                <th class="num">净产出</th>
                <th class="num">文件</th>
                <th class="num" title="失败率：编辑失败占比">失败率</th>
                <th class="num" title="重写率：删除行 / 新增行">重写率</th>
                <th class="num" title="验证密度：每次编辑的验证命令数">验证密度</th>
                <th class="num" title="每行产出的输出 Token（仅对比用）">Token / 行</th>
                <th class="num">告警</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rows" :key="row.user_key">
                <td>
                  <a class="link" href="#" @click="openDrill(row.user_key, $event)">
                    <strong>{{ row.user_name }}</strong>
                  </a>
                </td>
                <td class="num mono-sm">{{ fmtNum(row.net_lines ?? 0) }}</td>
                <td class="num mono-sm">{{ fmtNum(row.files ?? 0) }}</td>
                <td
                  class="num mono-sm"
                  :class="rateClass('fail', row.fail_rate ?? 0)"
                  :title="`${fmtNum(row.edit_count ?? 0)} 次编辑 / ${fmtNum(row.errs ?? 0)} 次失败`"
                >
                  {{ fmtPercent((row.fail_rate ?? 0) * 100) }}
                </td>
                <td class="num mono-sm" :class="rateClass('rewrite', row.rewrite_rate ?? 0)">
                  {{ fmtPercent((row.rewrite_rate ?? 0) * 100) }}
                </td>
                <td class="num mono-sm" :class="rateClass('verify', row.verify_density ?? 0)">
                  {{ fmtRatio(row.verify_density ?? 0) }}
                </td>
                <td class="num mono-sm">{{ fmtPoints(row.token_per_line ?? 0) }}</td>
                <td class="num">
                  <span v-if="summary?.alertCounts?.[row.user_key]" class="badge badge-warn">
                    {{ summary.alertCounts[row.user_key] }}
                  </span>
                  <span v-else class="muted small">—</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="small muted table-note">
          失败率：编辑失败占比 · 重写率：删除行 / 新增行 · 验证密度：每次编辑的验证命令数 ·
          Token/行：每行产出的输出 Token（仅对比用）
        </p>
        <div v-if="summary?.zeroOutput?.length" class="zero-chips">
          <span class="small muted">零产出：</span>
          <span
            v-for="item in summary.zeroOutput"
            :key="item.user_key"
            class="badge badge-plain"
            title="周期内有工具调用但没有文件编辑"
          >
            {{ item.user_name }}
          </span>
        </div>
      </template>
    </section>

    <div class="grid-2">
      <section class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">项目产出</h2>
            <p class="card-hint">按项目聚合的文件与行数变化 · {{ RANGE_LABELS[range] }}</p>
          </div>
        </header>
        <div v-if="projectsQuery.isPending.value" class="skeleton" style="height: 120px" />
        <EmptyState
          v-else-if="projects.length === 0"
          text="所选周期暂无项目数据"
          hint="开启产出追踪且请求携带项目/工作目录信息后，这里才会出现项目聚合。"
        />
        <div v-else class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>项目</th>
                <th class="num">成员</th>
                <th class="num">文件</th>
                <th class="num">净产出</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="project in projects" :key="project.project">
                <td class="mono-sm" :title="project.project">{{ project.project }}</td>
                <td class="num mono-sm">{{ fmtNum(project.users ?? 0) }}</td>
                <td class="num mono-sm">{{ fmtNum(project.files ?? 0) }}</td>
                <td class="num mono-sm">
                  <div class="project-net">
                    <span>{{ fmtNum(project.net_lines ?? 0) }}</span>
                    <span class="bar-track">
                      <span
                        class="bar-fill"
                        :style="{
                          width: `${Math.min(100, percentOf(Math.max(0, project.net_lines ?? 0), projectTotalNet))}%`,
                        }"
                      />
                    </span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">产出告警</h2>
            <p class="card-hint">未读 {{ unseenCount }} 条 · {{ RANGE_LABELS[range] }}</p>
          </div>
          <button
            class="btn btn-xs"
            type="button"
            :disabled="unseenCount === 0 || markingId !== null"
            @click="markSeen(0)"
          >
            全部已读
          </button>
        </header>
        <div v-if="alertsQuery.isPending.value" class="skeleton" style="height: 120px" />
        <EmptyState
          v-else-if="alerts.length === 0"
          text="所选周期暂无产出告警"
          hint="失败率、重写率或验证密度越过阈值时才会生成告警；当前周期没有触发。"
        />
        <div v-else class="table-wrap table-scroll alert-table">
          <table class="table">
            <thead>
              <tr>
                <th>时间</th>
                <th>成员</th>
                <th>类型</th>
                <th>说明</th>
                <th class="num">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="alert in alerts" :key="alert.id" :class="{ 'alert-seen': alert.seen }">
                <td class="mono-sm">{{ bjClock(alert.time) }}</td>
                <td class="small">{{ alert.user_name }}</td>
                <td>
                  <span class="badge badge-warn">{{ alert.kindLabel }}</span>
                </td>
                <td class="small" :title="alert.detailText">{{ alert.detailText }}</td>
                <td class="num">
                  <span v-if="alert.seen" class="muted small">已读</span>
                  <button
                    v-else
                    class="btn btn-xs"
                    type="button"
                    :disabled="markingId !== null"
                    @click="markSeen(alert.id)"
                  >
                    已读
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <AppDialog :open="drillOpen" title="成员产出明细" width="820px" @close="drillOpen = false">
      <div v-if="drillQuery.isPending.value" class="skeleton" style="height: 120px" />
      <div v-else-if="drillQuery.isError.value" class="notice notice-bad">成员产出明细加载失败</div>
      <div v-else-if="drill" class="stack">
        <p class="small muted">
          {{ drill.user_name || drillKey }} · {{ RANGE_LABELS[range] }} · 工具调用
          {{ fmtNum(drillTotals.toolCalls) }} 次 · 编辑 {{ fmtNum(drillTotals.edits) }} 次 · 净产出
          {{ fmtNum(drillTotals.net) }} 行 / {{ fmtNum(drillTotals.files) }} 个文件
        </p>

        <div v-if="drillZeroOutput" class="notice notice-bad small">
          有 {{ fmtNum(drillTotals.toolCalls) }} 次工具调用但无文件编辑 ——
          该成员本期可能是排障、查询或 只读辅助，净产出为零并不代表没有参与。
        </div>

        <ChartCanvas
          v-if="drillDays.length"
          type="line"
          :data="drillChart"
          height="240px"
          aria-label="日净产出趋势"
        />

        <div class="grid-2">
          <div>
            <h3 class="small">语言分布</h3>
            <table class="table">
              <thead>
                <tr>
                  <th>语言</th>
                  <th class="num">行数</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in drill.languages" :key="item.ext">
                  <td class="mono-sm">{{ item.ext }}</td>
                  <td class="num mono-sm">{{ fmtNum(item.lines_add ?? 0) }}</td>
                </tr>
                <tr v-if="drill.languages.length === 0">
                  <td colspan="2" class="muted small">暂无数据</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div>
            <h3 class="small">工具调用</h3>
            <div class="chip-row">
              <span
                v-for="item in drill.tools"
                :key="item.tool"
                class="badge badge-plain"
                :class="{ 'chip-muted': (item.file_edits ?? 0) === 0 }"
                :title="`${fmtNum(item.calls ?? 0)} 次调用 · ${fmtNum(item.file_edits ?? 0)} 次编辑`"
              >
                {{ item.tool }} {{ fmtNum(item.calls ?? 0) }}
                <template v-if="(item.file_edits ?? 0) > 0"
                  >· {{ fmtNum(item.file_edits ?? 0) }} 编辑</template
                >
              </span>
              <span v-if="drill.tools.length === 0" class="muted small">暂无数据</span>
            </div>
          </div>
        </div>

        <div>
          <h3 class="small">文件 Top（按新增行）</h3>
          <div class="table-wrap table-scroll file-table">
            <table class="table">
              <thead>
                <tr>
                  <th>文件</th>
                  <th class="num">编辑</th>
                  <th class="num">新增行</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in drill.files.slice(0, 20)" :key="filePathOf(item)">
                  <td class="mono-sm" :title="filePathOf(item)">
                    {{ shortPath(filePathOf(item)) }}
                  </td>
                  <td class="num mono-sm">{{ fmtNum(item.edits ?? 0) }}</td>
                  <td class="num mono-sm add-lines">+{{ fmtNum(fileAddOf(item)) }}</td>
                </tr>
                <tr v-if="drill.files.length === 0">
                  <td colspan="3" class="muted small">暂无文件数据</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <template #footer>
        <button type="button" class="btn" @click="drillOpen = false">关闭</button>
      </template>
    </AppDialog>

    <AppDialog
      :open="settingsOpen"
      title="产出质量设置"
      width="640px"
      @close="settingsOpen = false"
    >
      <div class="stack">
        <p class="small muted">配置产出事件采集与成本牌价；保存后立即生效。</p>
        <label class="check-line">
          <input v-model="settingsForm.enabled" type="checkbox" />
          启用产出追踪
        </label>
        <label class="check-line">
          <input v-model="settingsForm.storeFilePaths" type="checkbox" />
          记录文件路径（关闭则只存文件数）
        </label>
        <label class="field">
          <span>文件工具（逗号分隔）</span>
          <input
            v-model="settingsForm.fileTools"
            class="input"
            placeholder="Edit, Write, MultiEdit"
          />
        </label>
        <label class="field">
          <span>成本牌价 costRates（JSON，USD / 1M tokens）</span>
          <textarea v-model="settingsForm.costRates" class="textarea mono-sm" rows="8" />
        </label>
        <div class="dialog-actions">
          <button class="btn btn-sm btn-accent" :disabled="settingsBusy" @click="saveSettings">
            {{ settingsBusy ? '保存中…' : '保存设置' }}
          </button>
          <button class="btn btn-sm btn-ghost" @click="settingsOpen = false">取消</button>
        </div>
        <div class="divider" />
        <div class="prune-row">
          <span class="small muted">清理历史事件</span>
          <input v-model.number="pruneDays" type="number" min="1" class="input prune-input" />
          <button class="btn btn-sm btn-danger" @click="prune">清理</button>
        </div>
      </div>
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

.card-tools .seg button {
  white-space: nowrap;
}

.rate-warn {
  color: var(--amber);
}

.rate-ok {
  color: var(--accent);
}

.table-note {
  margin: 8px 0 0;
}

.dialog-actions,
.prune-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.prune-input {
  width: 100px;
}

.add-lines {
  color: var(--accent);
}

.file-table {
  max-height: 220px;
}

.alert-table {
  max-height: 360px;
}

.zero-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin-top: 8px;
}

.project-net {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
}

.bar-track {
  display: block;
  width: 100%;
  height: 5px;
  border-radius: 3px;
  background: var(--border, rgba(127, 127, 127, 0.18));
  overflow: hidden;
}

.bar-fill {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: var(--accent, #2f6e50);
}

.alert-seen td {
  opacity: 0.55;
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip-muted {
  opacity: 0.55;
}

.mono-sm {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
}
</style>
