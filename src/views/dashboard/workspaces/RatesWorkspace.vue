<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { computed, ref } from 'vue'

import { getPlanModelAnalysis } from '@/api/endpoints'
import type { PeakHour, StatsPayload } from '@/api/types'
import AppDialog from '@/components/ui/AppDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { fmtCompact, fmtNum } from '@/utils/format'
import { inPeakWindow } from '@/utils/time'

import type { DashboardFilters } from '../helpers'

const props = defineProps<{
  stats?: StatsPayload
  filters: DashboardFilters
  mode: 'rates' | 'planrates'
}>()

/** 一行模型倍率（配额 + 点数两套，字段缺失时为 null → 页面显示「—」）。 */
interface RateModelRow {
  model: string
  aliases: string[]
  peak: number | null
  offPeak: number | null
  current: number | null
  custom: boolean
  pointPeak: number | null
  pointOffPeak: number | null
  pointCurrent: number | null
  pointCustom: boolean
  pointConfigured: boolean | null
  todayRequests: number | null
  todayWeighted: number | null
}

/** 一个方案（旧版按方案聚合一行，模型在单元格内逐行展开）。 */
interface RatePlanRow {
  name: string
  suffix: string
  protocol: string
  pointsEligible: boolean
  planPointsFactor: number | null
  inPeak: boolean | null
  peakHours: PeakHour[]
  peakQuotaRate: number | null
  offPeakQuotaRate: number | null
  models: RateModelRow[]
  todayRequests: number | null
}

const isPointMode = computed(() => props.mode === 'planrates')
interface ExpandedBoardRow {
  model: string
  profiles?: string[]
  profile?: string
  suffix?: string
  protocol?: string
  peak?: number
  offPeak?: number
  rate?: number
  custom?: boolean
  aliases?: string[]
  pointPeak?: number
  pointOffPeak?: number
  pointCustom?: boolean
  pointConfigured?: boolean
  todayRequests?: number
  todayWeighted?: number
  planPointsFactor?: number
  inPeak?: boolean
  profileRows?: ExpandedBoardRow[]
}

const boardRows = computed<ExpandedBoardRow[]>(() => {
  const raw = (props.stats?.modelRateBoard ?? []) as unknown as ExpandedBoardRow[]
  const out: ExpandedBoardRow[] = []
  for (const row of raw) {
    const profileRows = Array.isArray(row.profileRows) ? row.profileRows : []
    if (profileRows.length === 0) {
      out.push(row)
      continue
    }
    for (const pr of profileRows) out.push({ ...row, ...pr, model: row.model })
  }
  return out
})
const profileList = computed(() => props.stats?.profiles ?? [])
const profileRates = computed(() => props.stats?.profileRates ?? [])

function numOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value)
  }
  return null
}

function rateClass(value: number | null): string {
  if (value == null) return ''
  return value > 1 ? 'rate-hot' : value < 1 ? 'rate-cool' : ''
}

function fmtRate(value: number | null): string {
  return value == null ? '—' : `×${value.toFixed(2)}`
}

function fmtRequests(value: number | null): string {
  return value == null ? '—' : fmtNum(value)
}

function planFactorText(plan: RatePlanRow): string {
  return plan.planPointsFactor == null ? '—' : `×${plan.planPointsFactor.toFixed(2)}`
}

function protocolLabel(protocol: string): string {
  if (protocol === 'anthropic') return 'Anthropic（Claude Code）'
  if (protocol === 'responses') return 'OpenAI（Responses）'
  return protocol || '未标注协议'
}

function sortModels(models: RateModelRow[]): RateModelRow[] {
  return [...models].sort((a, b) => {
    const rateDelta = (b.current ?? -1) - (a.current ?? -1)
    return rateDelta || a.model.localeCompare(b.model)
  })
}

function makeModelRow(
  model: string,
  peak: number | null,
  offPeak: number | null,
  inPeak: boolean | null,
  extras: Partial<RateModelRow> = {},
): RateModelRow {
  const current =
    extras.current ?? (inPeak === false ? offPeak : inPeak === true ? peak : (peak ?? offPeak))
  const pointPeak = extras.pointPeak ?? null
  const pointOffPeak = extras.pointOffPeak ?? null
  const pointCurrent =
    extras.pointCurrent ??
    (inPeak === false ? pointOffPeak : inPeak === true ? pointPeak : (pointPeak ?? pointOffPeak))
  return {
    model,
    aliases: extras.aliases ?? [],
    peak,
    offPeak,
    current,
    custom: extras.custom ?? false,
    pointPeak,
    pointOffPeak,
    pointCurrent,
    pointCustom: extras.pointCustom ?? false,
    pointConfigured: extras.pointConfigured ?? null,
    todayRequests: extras.todayRequests ?? null,
    todayWeighted: extras.todayWeighted ?? null,
  }
}

/**
 * 旧版 Node 形状：modelRateBoard 按（方案 × 模型）展开，行内直接带 profile/suffix/rate/point*。
 * Go 当前不下发这些字段；保留该分支以便后端改为展开行时无需再改视图。
 */
function plansFromExpandedRows(): RatePlanRow[] {
  const map = new Map<string, RatePlanRow>()
  for (const row of boardRows.value) {
    if (!row.profile) continue
    let plan = map.get(row.profile)
    if (!plan) {
      plan = {
        name: row.profile,
        suffix: row.suffix ?? '',
        protocol: row.protocol ?? '',
        pointsEligible: false,
        planPointsFactor: numOrNull(row.planPointsFactor),
        inPeak: typeof row.inPeak === 'boolean' ? row.inPeak : null,
        peakHours: [],
        peakQuotaRate: null,
        offPeakQuotaRate: null,
        models: [],
        todayRequests: null,
      }
      map.set(row.profile, plan)
    }
    const model = makeModelRow(
      row.model,
      numOrNull(row.peak),
      numOrNull(row.offPeak),
      plan.inPeak,
      {
        current: numOrNull(row.rate),
        custom: Boolean(row.custom),
        aliases: row.aliases ?? [],
        pointPeak: numOrNull(row.pointPeak),
        pointOffPeak: numOrNull(row.pointOffPeak),
        pointCustom: Boolean(row.pointCustom),
        pointConfigured: typeof row.pointConfigured === 'boolean' ? row.pointConfigured : undefined,
        todayRequests: numOrNull(row.todayRequests),
        todayWeighted: numOrNull(row.todayWeighted),
      },
    )
    plan.models.push(model)
    if (model.todayRequests != null)
      plan.todayRequests = (plan.todayRequests ?? 0) + model.todayRequests
  }
  for (const plan of map.values()) plan.models = sortModels(plan.models)
  return [...map.values()]
}

/**
 * Go 当前形状：`stats.profiles` 提供方案级峰谷倍率 + 模型级覆盖 + 峰时段，
 * `stats.modelRateBoard` 只提供「模型 → 涉及方案」，用两者重建逐方案 × 逐模型行。
 */
function plansFromProfiles(): RatePlanRow[] {
  const plans: RatePlanRow[] = []
  for (const profile of profileList.value) {
    const peakHours = Array.isArray(profile.peakHours) ? profile.peakHours : []
    const inPeak = Array.isArray(profile.peakHours)
      ? peakHours.some((slot) => inPeakWindow(slot))
      : null
    const models = new Map<string, RateModelRow>()

    const upsert = (model: string): RateModelRow =>
      models.get(model) ??
      makeModelRow(
        model,
        numOrNull(profile.peakQuotaRate),
        numOrNull(profile.offPeakQuotaRate),
        inPeak,
      )

    for (const model of profile.allowedModels ?? []) {
      if (!models.has(model)) models.set(model, upsert(model))
    }
    for (const [model, override] of Object.entries(profile.modelQuotaRates ?? {})) {
      models.set(
        model,
        makeModelRow(
          model,
          numOrNull(override?.peak ?? profile.peakQuotaRate),
          numOrNull(override?.offPeak ?? profile.offPeakQuotaRate),
          inPeak,
          {
            custom: true,
          },
        ),
      )
    }
    for (const [model, override] of Object.entries(profile.pointModelRates ?? {})) {
      const row = upsert(model)
      row.pointPeak = numOrNull(override?.peak ?? profile.pointPeakRate)
      row.pointOffPeak = numOrNull(override?.offPeak ?? profile.pointOffPeakRate)
      row.pointCurrent = inPeak === false ? row.pointOffPeak : (row.pointPeak ?? row.pointOffPeak)
      row.pointCustom = true
      row.pointConfigured = true
      models.set(model, row)
    }
    // modelRateBoard 里点名到该方案、但 allowedModels 没列出的模型也要展示。
    for (const board of boardRows.value) {
      if (!board.profiles?.includes(profile.name) || models.has(board.model)) continue
      models.set(board.model, upsert(board.model))
    }
    for (const row of models.values()) {
      if (row.pointPeak == null) row.pointPeak = numOrNull(profile.pointPeakRate)
      if (row.pointOffPeak == null) row.pointOffPeak = numOrNull(profile.pointOffPeakRate)
      row.pointCurrent =
        inPeak === false
          ? row.pointOffPeak
          : inPeak === true
            ? row.pointPeak
            : (row.pointPeak ?? row.pointOffPeak)
      if (row.pointConfigured == null) {
        row.pointConfigured =
          row.pointPeak != null ||
          row.pointOffPeak != null ||
          row.model in (profile.pointModelRates ?? {})
      }
    }

    plans.push({
      name: profile.name,
      suffix: profile.suffix ?? '',
      protocol: String(profile.protocol ?? ''),
      pointsEligible: Boolean(profile.pointsEligible),
      planPointsFactor: numOrNull(profile.pointsBillingFactor),
      inPeak,
      peakHours,
      peakQuotaRate: numOrNull(profile.peakQuotaRate),
      offPeakQuotaRate: numOrNull(profile.offPeakQuotaRate),
      models: sortModels([...models.values()]),
      todayRequests: null,
    })
  }
  return plans
}

/** 兼容 `stats.profileRates` 老形状（方案卡片 + models[]）；Go 当前不返回。 */
function plansFromProfileRates(): RatePlanRow[] {
  return profileRates.value.map((profile) => {
    const models = (profile.models ?? []).map((model) =>
      makeModelRow(
        model.model,
        numOrNull(model.peak),
        numOrNull(model.offPeak),
        profile.inPeak ?? null,
        { custom: Boolean(model.custom) },
      ),
    )
    return {
      name: profile.name,
      suffix: profile.suffix ?? '',
      protocol: '',
      pointsEligible: false,
      planPointsFactor: null,
      inPeak: profile.inPeak ?? null,
      peakHours: [],
      peakQuotaRate: numOrNull(profile.peakQuotaRate),
      offPeakQuotaRate: numOrNull(profile.offPeakQuotaRate),
      models: sortModels(models),
      todayRequests: null,
    }
  })
}

const plans = computed<RatePlanRow[]>(() => {
  if (boardRows.value.some((row) => Boolean(row.profile))) return plansFromExpandedRows()
  if (profileRates.value.length > 0) return plansFromProfileRates()
  if (profileList.value.length > 0) return plansFromProfiles()
  return []
})

const groups = computed(() => {
  const map = new Map<string, RatePlanRow[]>()
  for (const plan of plans.value) {
    const key = plan.protocol
    const bucket = map.get(key)
    if (bucket) bucket.push(plan)
    else map.set(key, [plan])
  }
  const order = ['anthropic', 'responses']
  const keys = [...map.keys()].sort((a, b) => {
    const ia = order.indexOf(a)
    const ib = order.indexOf(b)
    if (ia === -1 && ib === -1) return a.localeCompare(b)
    if (ia === -1) return 1
    if (ib === -1) return -1
    return ia - ib
  })
  return keys.map((protocol) => ({
    protocol,
    label: protocolLabel(protocol),
    plans: [...(map.get(protocol) ?? [])].sort((a, b) =>
      a.name.localeCompare(b.name, 'zh-Hans-CN'),
    ),
  }))
})

const planCount = computed(() => plans.value.length)
const modelConfigCount = computed(() =>
  plans.value.reduce((sum, plan) => sum + plan.models.length, 0),
)
const peakCount = computed(() => plans.value.filter((plan) => plan.inPeak === true).length)
const offPeakCount = computed(() => plans.value.filter((plan) => plan.inPeak === false).length)
const unknownPeakCount = computed(() => plans.value.filter((plan) => plan.inPeak == null).length)
const hasPointFields = computed(() =>
  plans.value.some((plan) => plan.models.some((model) => model.pointConfigured === true)),
)
const hasTodayRequests = computed(() => plans.value.some((plan) => plan.todayRequests != null))

// ── 方案模型分析（planrates 才有） ─────────────────────────────────────────
const analysisTarget = ref<RatePlanRow | null>(null)
const analysisWindow = ref<'7d' | '30d' | 'month'>('30d')

const analysisQuery = useQuery({
  queryKey: computed(() => [
    'plan-model-analysis',
    analysisTarget.value?.suffix ?? '',
    analysisWindow.value,
  ]),
  queryFn: () => getPlanModelAnalysis(analysisTarget.value?.suffix ?? '', analysisWindow.value),
  enabled: computed(() => props.mode === 'planrates' && Boolean(analysisTarget.value?.suffix)),
})

const analysisRows = computed(() => analysisQuery.data.value?.rows ?? [])
const analysisSummary = computed(() => analysisQuery.data.value?.summary ?? {})
const analysisTopModel = computed(
  () => analysisQuery.data.value?.modelAnalysis?.topModel ?? analysisRows.value[0] ?? null,
)
const analysisTop2Share = computed(() => analysisQuery.data.value?.modelAnalysis?.top2Share ?? null)
const analysisAttribution = computed(
  () => analysisQuery.data.value?.modelAnalysis?.attribution ?? null,
)

const analysisTotals = computed(() => {
  const rows = analysisRows.value
  return {
    weighted: rows.reduce((sum, row) => sum + (row.weighted ?? 0), 0),
    tokens: rows.reduce((sum, row) => sum + (row.inputTokens ?? 0) + (row.outputTokens ?? 0), 0),
    requests: rows.reduce((sum, row) => sum + (row.requests ?? 0), 0),
  }
})

const analysisConclusion = computed(() => {
  const top = analysisTopModel.value
  if (!top) return '所选窗口内没有可归因的模型用量。'
  const share = top.share ?? top.billShare ?? 0
  const top2 = analysisTop2Share.value
  const tail = top2 == null ? '' : `，前两名合计 ${(top2 * 100).toFixed(1)}%`
  return `计费占比最高的是 ${top.model}（${(share * 100).toFixed(1)}%${tail}）。`
})

const analysisTableRows = computed(() => {
  let cumulative = 0
  return analysisRows.value.map((row) => {
    const share = row.share ?? row.billShare ?? 0
    cumulative += share
    return {
      ...row,
      share,
      cum: row.cumShare ?? cumulative,
      tokens: (row.inputTokens ?? 0) + (row.outputTokens ?? 0),
    }
  })
})

function openAnalysis(plan: RatePlanRow): void {
  if (!plan.suffix) return
  analysisTarget.value = plan
}

const analysisOpen = computed(() => analysisTarget.value !== null)
</script>

<template>
  <div class="stack ws">
    <section v-if="planCount === 0" class="card">
      <EmptyState
        text="暂无方案或模型配置"
        hint="先在「设置 → 方案」配置方案与模型别名；数据来源为 GET /api/stats 的 profiles / modelRateBoard。"
      />
    </section>

    <template v-else>
      <section class="metrics">
        <MetricCard label="方案数" :value="fmtNum(planCount)" sub="按协议分组展示" />
        <MetricCard label="模型配置" :value="fmtNum(modelConfigCount)" sub="方案 × 模型配置总数" />
        <MetricCard
          label="高峰方案"
          :value="fmtNum(peakCount)"
          :tone="peakCount ? 'warn' : 'default'"
          sub="按北京时间峰时段判定"
        />
        <MetricCard label="低谷方案" :value="fmtNum(offPeakCount)" sub="当前处于低谷时段" />
        <MetricCard
          label="峰谷未知"
          :value="fmtNum(unknownPeakCount)"
          sub="后端未下发 peakHours 或当前无时段"
        />
        <MetricCard
          label="点数计费方案"
          :value="fmtNum(plans.filter((plan) => plan.pointsEligible).length)"
          sub="pointsEligible 为 true"
        />
      </section>

      <section class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">{{ isPointMode ? '方案模型倍率' : '配额模型倍率' }}</h2>
            <p class="card-hint">
              {{
                isPointMode
                  ? '逐方案、逐模型的点数计费倍率；账单 = 计费 Token ÷ 10000 × 点数倍率 × 用户系数 × 方案系数'
                  : '逐方案、逐模型的配额倍率；weighted_tokens = (输入 + 输出) × 倍率，峰谷按北京时间判定'
              }}
            </p>
          </div>
          <div class="card-tools">
            <span class="badge badge-plain">{{ planCount }} 个方案</span>
            <span class="badge badge-plain">{{ modelConfigCount }} 个模型配置</span>
            <span v-if="peakCount > 0" class="badge badge-warn">高峰 {{ peakCount }}</span>
            <span v-if="offPeakCount > 0" class="badge badge-plain">低谷 {{ offPeakCount }}</span>
            <span v-if="unknownPeakCount > 0" class="badge badge-plain"
              >峰谷未知 {{ unknownPeakCount }}</span
            >
          </div>
        </header>

        <div class="rate-source">
          <p v-if="isPointMode">
            点数倍率来源：<code
              >stats.profiles.pointPeakRate / pointOffPeakRate / pointModelRates</code
            >
            与 <code>pointsBillingFactor</code>；Go 当前
            <code>/api/stats</code> 未下发这些字段时显示「—」。点数倍率与配额倍率相互独立。
          </p>
          <p v-else>
            配额倍率来源：<code
              >stats.profiles.peakQuotaRate / offPeakQuotaRate / modelQuotaRates</code
            >
            （峰时段按 <code>peakHours</code>）；<code>modelRateBoard</code>
            仅提供模型与方案的归属关系。
          </p>
          <p v-if="isPointMode && !hasPointFields" class="rate-source-warn">
            后端缺口：<code>/api/stats</code> 的 rates 段尚未下发
            <code>pointPeakRate / pointOffPeakRate / pointModelRates / pointsBillingFactor</code>，
            因此点数倍率与方案系数均为「—」。需后端在 <code>stats.profiles</code> 或
            <code>modelRateBoard</code> 补齐这些字段（成员面
            <code>/api/my-usage</code> 已有同类数据）。
          </p>
          <p v-if="!hasTodayRequests">
            今日请求来源：旧版 Node 由 <code>modelRateBoard[].todayRequests</code> 下发；Go
            当前未提供， 显示「—」。需后端在 rates 段补每方案今日请求数。
          </p>
        </div>
      </section>

      <section v-for="group in groups" :key="group.protocol" class="card rate-card">
        <header class="card-head">
          <div>
            <h2 class="card-title">{{ group.label }}</h2>
            <p class="card-hint">
              {{ group.plans.length }} 个方案 · 模型倍率按「高峰 / 低谷 / 当前」展示
            </p>
          </div>
          <span class="badge badge-plain">{{ group.plans.length }} 个方案</span>
        </header>
        <div v-if="group.plans.length === 0" class="empty">该协议暂无方案</div>
        <div v-else class="table-wrap">
          <table class="table rate-table">
            <thead>
              <tr>
                <th>方案</th>
                <th>
                  {{
                    isPointMode
                      ? '点数倍率（高峰 / 低谷 / 当前）'
                      : '模型倍率（高峰 / 低谷 / 当前）'
                  }}
                </th>
                <th class="num">今日请求</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="plan in group.plans" :key="`${group.protocol}-${plan.name}`">
                <td class="plan-cell">
                  <strong>{{ plan.name }}</strong>
                  <div class="mono-xs muted">/{{ plan.suffix || '—' }}</div>
                  <div v-if="isPointMode" class="mono-xs muted">
                    方案系数 {{ planFactorText(plan) }}
                  </div>
                  <div class="plan-badges">
                    <span v-if="plan.inPeak === true" class="badge badge-warn">高峰期</span>
                    <span v-else-if="plan.inPeak === false" class="badge badge-plain">低谷期</span>
                    <span v-else class="badge badge-plain">峰谷未知</span>
                    <span v-if="plan.pointsEligible" class="badge badge-info">点数计费</span>
                  </div>
                  <button
                    v-if="isPointMode && plan.suffix"
                    class="btn btn-xs plan-action"
                    type="button"
                    @click="openAnalysis(plan)"
                  >
                    模型分析
                  </button>
                </td>
                <td>
                  <div v-if="plan.models.length === 0" class="muted small">未配置模型</div>
                  <div v-for="model in plan.models" :key="model.model" class="rate-model-line">
                    <span class="rate-model-name">{{ model.model }}</span>
                    <span
                      v-for="alias in model.aliases.slice(0, 3)"
                      :key="alias"
                      class="badge badge-plain mono-xs"
                    >
                      {{ alias }}
                    </span>
                    <span
                      v-if="model.aliases.length > 3"
                      class="badge badge-plain mono-xs"
                      :title="model.aliases.slice(3).join(' / ')"
                    >
                      +{{ model.aliases.length - 3 }}
                    </span>
                    <span v-if="model.custom" class="badge badge-info">单独定价</span>
                    <span v-if="isPointMode && model.pointCustom" class="badge badge-info">
                      单独点数价
                    </span>
                    <span
                      v-if="isPointMode && hasPointFields && model.pointConfigured === false"
                      class="badge badge-plain"
                    >
                      未配置点数倍率
                    </span>
                    <span class="rate-values">
                      <span>
                        峰
                        <b :class="rateClass(isPointMode ? model.pointPeak : model.peak)">
                          {{ fmtRate(isPointMode ? model.pointPeak : model.peak) }}
                        </b>
                      </span>
                      <span>
                        谷
                        <b :class="rateClass(isPointMode ? model.pointOffPeak : model.offPeak)">
                          {{ fmtRate(isPointMode ? model.pointOffPeak : model.offPeak) }}
                        </b>
                      </span>
                      <span>
                        当前
                        <b :class="rateClass(isPointMode ? model.pointCurrent : model.current)">
                          {{ fmtRate(isPointMode ? model.pointCurrent : model.current) }}
                        </b>
                      </span>
                      <span v-if="isPointMode" class="muted">
                        配额 {{ fmtRate(model.peak) }} / {{ fmtRate(model.offPeak) }}
                      </span>
                    </span>
                  </div>
                </td>
                <td class="num mono-sm">{{ fmtRequests(plan.todayRequests) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <AppDialog
      :open="analysisOpen"
      :title="`方案模型分析 · ${analysisTarget?.name ?? ''}`"
      width="1040px"
      @close="analysisTarget = null"
    >
      <div class="stack">
        <div class="row-between">
          <p class="small muted">
            <span class="mono-sm">{{ analysisTarget?.suffix }}</span>
            · 窗口
            <select v-model="analysisWindow" class="select window-select">
              <option value="7d">近 7 天</option>
              <option value="30d">近 30 天</option>
              <option value="month">本月</option>
            </select>
          </p>
          <span class="small muted">按计权消耗排序</span>
        </div>

        <div v-if="analysisQuery.isPending.value" class="skeleton" style="height: 140px" />
        <div v-else-if="analysisQuery.isError.value" class="notice notice-bad">
          方案模型分析加载失败
        </div>
        <template v-else>
          <section class="metrics">
            <MetricCard
              label="计权用量"
              :value="fmtCompact(analysisTotals.weighted)"
              sub="按倍率折算"
            />
            <MetricCard
              label="实际 Token"
              :value="fmtCompact(analysisTotals.tokens)"
              sub="输入 + 输出"
            />
            <MetricCard label="请求次数" :value="fmtNum(analysisTotals.requests)" sub="窗口累计" />
            <MetricCard
              label="活跃用户"
              :value="fmtNum(analysisSummary.activeUsers ?? 0)"
              sub="有模型用量的成员"
            />
          </section>

          <p class="small">{{ analysisConclusion }}</p>
          <p
            v-if="
              analysisTableRows.length > 0 &&
              analysisAttribution != null &&
              analysisAttribution < 0.999
            "
            class="notice notice-warn"
          >
            模型明细仅覆盖 {{ (analysisAttribution * 100).toFixed(2) }}% 的计权消耗，
            其余超出数据保留期，无法归因到具体模型。
          </p>

          <div v-if="analysisTableRows.length" class="table-wrap table-scroll analysis-table">
            <table class="table">
              <thead>
                <tr>
                  <th>模型</th>
                  <th class="num">计权 Token</th>
                  <th class="num">计费占比</th>
                  <th>占比</th>
                  <th class="num">累计占比</th>
                  <th class="num">实际倍率</th>
                  <th class="num">请求</th>
                  <th class="num">实际 Token</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in analysisTableRows" :key="row.model">
                  <td class="mono-sm">{{ row.model }}</td>
                  <td class="num mono-sm">{{ fmtCompact(row.weighted ?? 0) }}</td>
                  <td class="num mono-sm">{{ (row.share * 100).toFixed(1) }}%</td>
                  <td class="share-cell">
                    <span class="share-bar">
                      <span :style="{ width: `${Math.min(100, row.share * 100)}%` }" />
                    </span>
                  </td>
                  <td class="num mono-sm">{{ (row.cum * 100).toFixed(1) }}%</td>
                  <td class="num mono-sm">{{ fmtRate(row.effRate ?? null) }}</td>
                  <td class="num mono-sm">{{ fmtNum(row.requests ?? 0) }}</td>
                  <td class="num mono-sm">{{ fmtCompact(row.tokens) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <EmptyState
            v-else
            text="该方案在所选窗口内暂无模型用量"
            hint="切换到更长窗口，或确认该方案在窗口内有请求记录。"
          />
        </template>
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

.rate-card {
  padding-bottom: 8px;
}

.rate-source {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: var(--dim);
  font-size: 11.5px;
  line-height: 1.6;
}

.rate-source p {
  margin: 0;
}

.rate-source code {
  padding: 0 3px;
  border-radius: 3px;
  background: var(--surface-subtle);
  font-size: 11px;
}

.rate-source-warn {
  color: var(--amber);
}

.rate-table {
  min-width: 760px;
}

.rate-table td {
  vertical-align: top;
}

.plan-cell {
  min-width: 170px;
}

.plan-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.plan-action {
  margin-top: 6px;
}

.rate-model-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  padding: 3px 0;
}

.rate-model-line + .rate-model-line {
  border-top: 1px dashed var(--border);
}

.rate-model-name {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 600;
}

.rate-values {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  color: var(--dim);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.rate-values b {
  font-weight: 600;
}

.rate-hot {
  color: var(--amber);
}

.rate-cool {
  color: var(--accent);
}

.mono-xs {
  font-family: var(--font-mono);
  font-size: 11px;
}

.window-select {
  width: 110px;
}

.analysis-table {
  max-height: 420px;
}

.share-cell {
  min-width: 110px;
}

.share-bar {
  display: block;
  width: 100%;
  height: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--surface-subtle);
}

.share-bar > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--accent);
}

@media (max-width: 1024px) {
  .rate-table {
    min-width: 700px;
  }
}
</style>
