<template>
  <section class="section">
    <div v-if="!usage" class="card"><span class="skeleton skeleton-block" /></div>
    <template v-else>
      <div class="metrics metrics-five">
        <MetricCard
          label="本期点数"
          :value="fmtPoints(points?.usedPoints ?? 0)"
          :sub="`预算 ${fmtPoints(points?.budgetPoints ?? 0)} 点`"
          :tone="points?.exhausted ? 'bad' : 'ok'"
        />
        <MetricCard
          label="本期计权"
          :value="fmtTokens(points?.usedWeightedTokens ?? 0)"
          sub="计入配额后的 Token"
        />
        <MetricCard
          label="请求"
          :value="fmtNum(stats?.requests ?? 0)"
          :sub="`近 ${stats?.days ?? 30} 天`"
        />
        <MetricCard
          label="剩余点数"
          :value="fmtPoints(remainingPoints)"
          :sub="
            points?.exhausted ? '本期已耗尽' : `1 点 = ${fmtNum(points?.unitTokens ?? 10000)} Token`
          "
          :tone="points?.exhausted ? 'bad' : 'ok'"
        />
        <MetricCard
          label="预计耗尽"
          :value="points?.projectedExhaustDate ? points.projectedExhaustDate.slice(5) : '—'"
          :sub="
            points?.avgDailyPoints
              ? `日均 ${fmtPoints(points.avgDailyPoints)} 点`
              : '用量不足，暂无法预估'
          "
        />
      </div>

      <div v-if="points?.enabled" class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">点数周期</h2>
            <p class="card-hint">
              {{ points.periodStart }} ~ {{ points.periodEnd }} · 缓存读系数
              {{ points.cacheReadFactor }} / 写系数 {{ points.cacheWriteFactor }}
            </p>
          </div>
          <span class="badge" :class="points.exhausted ? 'badge-bad' : 'badge-ok'">{{
            points.exhausted ? '已耗尽' : '可用'
          }}</span>
        </header>
        <QuotaBar :pct="pointsPct" :width="320" />
        <p class="card-hint">
          点数 = round((新鲜输入 + 缓存读×{{ points.cacheReadFactor }} + 缓存写×{{
            points.cacheWriteFactor
          }}
          + 输出) ÷ {{ fmtNum(points.unitTokens) }} × 倍率)。
          <template v-if="(points.overPoints ?? 0) > 0"
            >超出预算 {{ fmtPoints(points.overPoints ?? 0) }} 点。</template
          >
        </p>
      </div>

      <div class="grid-2">
        <article class="card chart-card">
          <header class="card-head">
            <div>
              <h2 class="card-title">每日点数消耗</h2>
              <p class="card-hint">
                最近 {{ stats?.days ?? 30 }} 天 · 合计 {{ fmtPoints(stats?.totalPoints ?? 0) }} 点
              </p>
            </div>
            <span class="badge badge-plain">日均 {{ fmtPoints(stats?.avgDailyPoints ?? 0) }}</span>
          </header>
          <ChartCanvas
            v-if="dailyData"
            type="bar"
            :data="dailyData"
            :options="chartOptions"
            height="240px"
            aria-label="每日点数消耗"
          />
          <EmptyState v-else text="暂无点数消耗" hint="统计窗口内还没有产生点数的请求" />
          <div class="chart-legend">
            <span><i class="legend-dot legend-points" />点数</span>
            <span v-if="stats?.peakDay"
              >单日最高 {{ fmtPoints(stats.peakDay.points) }} 点（{{
                stats.peakDay.date.slice(5)
              }}）</span
            >
            <span v-else>活跃 {{ stats?.activeDays ?? 0 }} 天</span>
          </div>
        </article>
        <article class="card">
          <header class="card-head">
            <div>
              <h2 class="card-title">点数 Top 榜</h2>
              <p class="card-hint">按点数排序，最多各 8 项</p>
            </div>
          </header>
          <div class="table-block">
            <h3 class="small">方案</h3>
            <div class="table-wrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>方案</th>
                    <th class="num">请求</th>
                    <th class="num">点数</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in topProfiles" :key="row.key">
                    <td>{{ row.name }}</td>
                    <td class="num">{{ fmtNum(row.requests) }}</td>
                    <td class="num">{{ fmtPoints(row.points) }}</td>
                  </tr>
                  <tr v-if="topProfiles.length === 0">
                    <td colspan="3" class="table-empty">暂无记录</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div class="table-block">
            <h3 class="small">模型</h3>
            <div class="table-wrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>模型</th>
                    <th class="num">请求</th>
                    <th class="num">点数</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in topModels" :key="row.key">
                    <td class="mono">{{ row.name }}</td>
                    <td class="num">{{ fmtNum(row.requests) }}</td>
                    <td class="num">{{ fmtPoints(row.points) }}</td>
                  </tr>
                  <tr v-if="topModels.length === 0">
                    <td colspan="3" class="table-empty">暂无记录</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </article>
      </div>

      <div class="grid-2">
        <article class="card">
          <header class="card-head">
            <div>
              <h2 class="card-title">{{ checkinPointsMode ? '点数签到' : '额度签到' }}</h2>
              <p class="card-hint">
                {{
                  checkinPointsMode ? '签到获得的点数计入本期预算' : '签到获得的额度计入当日额度'
                }}
              </p>
            </div>
            <span v-if="checkin?.checkedInToday" class="badge badge-ok">今日已签到</span>
          </header>
          <template v-if="checkin">
            <div class="checkin-stats">
              <div>
                <span>连续签到</span><strong>{{ checkin.streak }} 天</strong>
              </div>
              <div>
                <span>累计签到</span><strong>{{ checkin.totalCheckIns }} 次</strong>
              </div>
              <div>
                <span>累计获得</span>
                <strong>{{
                  checkinPointsMode
                    ? `${fmtPoints(checkin.totalPoints ?? 0)} 点`
                    : `${fmtTokens(checkin.totalTokens)} Token`
                }}</strong>
              </div>
            </div>
            <p class="card-hint">
              <template v-if="checkinPointsMode">
                每次随机 {{ fmtPoints(checkin.minPoints ?? 0) }} ~
                {{ fmtPoints(checkin.maxPoints ?? 0) }} 点，1 点 =
                {{ fmtNum(points?.unitTokens ?? 10000) }} Token。
              </template>
              <template v-else>
                每次随机 {{ fmtTokens(checkin.minTokens) }} ~
                {{ fmtTokens(checkin.maxTokens) }} Token，直接计入当日额度。
              </template>
            </p>
            <button
              class="btn btn-primary"
              :disabled="!checkin.available || checkin.checkedInToday || busy"
              @click="doCheckin"
            >
              {{ checkin.checkedInToday ? '今日已签到' : '立即签到' }}
            </button>
          </template>
          <EmptyState v-else text="暂未开启签到" hint="签到功能未开启或当前 Key 暂无可签到方案" />
        </article>

        <article class="card">
          <header class="card-head">
            <div>
              <h2 class="card-title">申请加量</h2>
              <p class="card-hint">管理员审批后生效</p>
            </div>
            <span class="badge badge-plain"
              >今日已提交 {{ quotaRequest?.todaySubmitted ? '1' : '0' }} / 每天 1 次</span
            >
          </header>
          <template v-if="quotaRequest">
            <label class="field">
              <span>额度池</span>
              <select v-model="requestForm.pool" class="select">
                <option value="">请选择额度池</option>
                <option v-for="pool in quotaRequest.pools" :key="pool.name" :value="pool.name">
                  {{ pool.label }}{{ pool.limited ? '（有日限额）' : '' }}
                </option>
              </select>
            </label>
            <label class="field">
              <span>申请理由（≤200 字）</span>
              <textarea
                v-model.trim="requestForm.reason"
                class="textarea"
                rows="3"
                maxlength="200"
              />
            </label>
            <button
              class="btn btn-primary"
              :disabled="busy || quotaRequest.todaySubmitted"
              @click="submitRequest"
            >
              提交申请
            </button>
            <p v-if="quotaRequest.myRecent?.length" class="card-hint">
              最近申请：
              <span v-for="(item, index) in quotaRequest.myRecent.slice(0, 3)" :key="index">
                {{ statusText(item.status) }}（{{ fmtStamp(item.createdAt) }}）{{
                  index < 2 ? ' · ' : ''
                }}
              </span>
            </p>
          </template>
          <EmptyState v-else text="无需申请额度" hint="当前为点数模式，点数不足时请联系管理员" />
        </article>
      </div>

      <p v-if="message" class="notice" :class="messageTone === 'ok' ? '' : `notice-${messageTone}`">
        {{ message }}
      </p>

      <article v-if="preferred?.selfSelect" class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">偏好方案</h2>
            <p class="card-hint">请求未指定 suffix 时优先使用偏好方案</p>
          </div>
        </header>
        <div class="grid-2">
          <label v-for="protocol in protocols" :key="protocol" class="field">
            <span>{{
              protocol === 'anthropic' ? 'Anthropic（Claude Code）' : 'OpenAI（Codex）'
            }}</span>
            <div class="pref-row">
              <select v-model="preferredForm[protocol]" class="select">
                <option value="">自动（按方案组调度）</option>
                <option
                  v-for="plan in preferred?.plans?.[protocol] ?? []"
                  :key="plan.suffix"
                  :value="plan.suffix"
                >
                  {{ plan.name }}（{{ plan.suffix }}）{{ plan.inPeak ? ' · 高峰' : '' }}
                </option>
              </select>
              <button class="btn btn-sm" :disabled="busy" @click.prevent="savePreferred(protocol)">
                保存
              </button>
            </div>
            <p v-if="planMeta(protocol)" class="card-hint pref-meta">{{ planMeta(protocol) }}</p>
            <p v-if="selectedPlan(protocol)?.directUrl" class="card-hint pref-meta mono">
              直连 {{ selectedPlan(protocol)?.directUrl }}
            </p>
          </label>
        </div>
      </article>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'

import type { MyPointStatEntry, MyPreferredPlan, MyUsageResponse } from '@/api/types'
import { checkIn, setMyPreferredProfile, submitQuotaRequest } from '@/api/endpoints'
import { fmtNum, fmtPoints } from '@/utils/format'
import MetricCard from '@/components/ui/MetricCard.vue'
import QuotaBar from '@/components/ui/QuotaBar.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import { fmtStamp, fmtTokens, quotaPct } from '../helpers'

const props = defineProps<{ usage?: MyUsageResponse }>()
const emit = defineEmits<{ refresh: [] }>()
const queryClient = useQueryClient()

const points = computed(() => props.usage?.points)
const stats = computed(() => props.usage?.pointStats)
const remainingPoints = computed(() =>
  Math.max(0, (points.value?.budgetPoints ?? 0) - (points.value?.usedPoints ?? 0)),
)
const pointsPct = computed(() =>
  points.value ? quotaPct(points.value.usedPoints, points.value.budgetPoints) : 0,
)
const checkin = computed(() => props.usage?.checkin)
/** 点数模式下签到发点数，额度模式下签到发额度。 */
const checkinPointsMode = computed(
  () =>
    checkin.value?.mode === 'points' ||
    Boolean(points.value?.enabled) ||
    checkin.value?.minPoints !== undefined,
)
const quotaRequest = computed(() => props.usage?.quotaRequest)
const preferred = computed(() => props.usage?.preferredProfiles)
const protocols = ['anthropic', 'responses'] as const

interface PointRankRow {
  key: string
  name: string
  requests: number
  points: number
}

/** topProfiles / topModels 优先用后端排序结果，缺失时退回 byProfile / byModel。 */
function rankRows(
  top: MyPointStatEntry[] | undefined,
  map: Record<string, MyPointStatEntry> | undefined,
  label: (entry: MyPointStatEntry, key: string) => string,
): PointRankRow[] {
  const source = top && top.length > 0 ? top : Object.values(map ?? {})
  return source
    .map((entry, index) => ({
      key: `${entry.profile ?? entry.model ?? index}-${index}`,
      name: label(entry, `${index}`),
      requests: entry.requests,
      points: entry.points,
    }))
    .sort((a, b) => b.points - a.points)
    .slice(0, 8)
}

const topProfiles = computed(() =>
  rankRows(stats.value?.topProfiles, stats.value?.byProfile, (entry, key) =>
    String(entry.name ?? entry.profile ?? key),
  ),
)
const topModels = computed(() =>
  rankRows(stats.value?.topModels, stats.value?.byModel, (entry, key) => {
    if (entry.model) return entry.protocol ? `${entry.model} · ${entry.protocol}` : entry.model
    return String(entry.name ?? key)
  }),
)

const dailyData = computed(() => {
  const daily = stats.value?.daily ?? []
  if (daily.length === 0) return null
  return {
    labels: daily.map((day) => day.date.slice(5)),
    datasets: [
      {
        label: '点数',
        data: daily.map((day) => day.points),
        backgroundColor: '#4a6fa5',
        borderRadius: 3,
        maxBarThickness: 10,
      },
    ],
  }
})

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: {
    x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } },
    y: {
      beginAtZero: true,
      ticks: { callback: (value: string | number) => fmtPoints(Number(value)) },
    },
  },
}

const requestForm = reactive({ pool: '', reason: '' })
const preferredForm = reactive<Record<'anthropic' | 'responses', string>>({
  anthropic: props.usage?.preferredProfiles?.anthropic?.suffix ?? '',
  responses: props.usage?.preferredProfiles?.responses?.suffix ?? '',
})

// 数据可能在首屏之后才到（preferred 单独请求），到货后回填下拉框。
watch(
  () => [
    props.usage?.preferredProfiles?.anthropic?.suffix ?? '',
    props.usage?.preferredProfiles?.responses?.suffix ?? '',
  ],
  ([anthropic, responses]) => {
    if (anthropic && !preferredForm.anthropic) preferredForm.anthropic = anthropic
    if (responses && !preferredForm.responses) preferredForm.responses = responses
  },
  { immediate: true },
)

function selectedPlan(protocol: 'anthropic' | 'responses'): MyPreferredPlan | undefined {
  const suffix = preferredForm[protocol]
  if (!suffix) return undefined
  return (preferred?.value?.plans?.[protocol] ?? []).find((plan) => plan.suffix === suffix)
}

/** 方案明细：协议 + 倍率 + 额度上限 + 池名，供下拉框下方说明。 */
function planMeta(protocol: 'anthropic' | 'responses'): string {
  const plan = selectedPlan(protocol)
  if (!plan) return ''
  const parts = [protocol === 'anthropic' ? 'Anthropic' : 'OpenAI']
  const peak = plan.peak ?? 1
  const offPeak = plan.offPeak ?? 1
  parts.push(peak === offPeak ? `倍率 ×${peak}` : `高峰 ×${peak} / 低谷 ×${offPeak}`)
  if (plan.limit) parts.push(`额度池上限 ${fmtTokens(plan.limit)}`)
  else if (plan.userLimit) parts.push(`个人上限 ${fmtTokens(plan.userLimit)}`)
  if (plan.quotaPoolLabel) parts.push(plan.quotaPoolLabel)
  return parts.join(' · ')
}
const busy = ref(false)
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')

function statusText(status: string): string {
  if (status === 'pending') return '待处理'
  if (status === 'handled') return '已通过'
  if (status === 'rejected') return '已驳回'
  return status
}

async function refresh(): Promise<void> {
  emit('refresh')
  await queryClient.invalidateQueries({ queryKey: ['my-usage'] })
}

async function doCheckin(): Promise<void> {
  busy.value = true
  try {
    const result = await checkIn()
    if (result.mode === 'points' || checkinPointsMode.value) {
      message.value = `签到成功，获得 ${fmtPoints(result.amount)} 点，已计入本期预算。`
    } else {
      message.value = `签到成功，获得 ${fmtTokens(result.amount)} Token，已计入当日额度。`
    }
    messageTone.value = 'ok'
    await refresh()
  } catch (err) {
    message.value = (err as Error).message
    messageTone.value = 'bad'
  } finally {
    busy.value = false
  }
}

async function submitRequest(): Promise<void> {
  if (!requestForm.pool) {
    message.value = '请选择额度池'
    messageTone.value = 'bad'
    return
  }
  if (!requestForm.reason) {
    message.value = '请填写申请理由'
    messageTone.value = 'bad'
    return
  }
  busy.value = true
  try {
    await submitQuotaRequest(requestForm.reason, requestForm.pool)
    message.value = '加量申请已提交，等待管理员审批'
    messageTone.value = 'ok'
    requestForm.reason = ''
    await refresh()
  } catch (err) {
    message.value = (err as Error).message
    messageTone.value = 'bad'
  } finally {
    busy.value = false
  }
}

async function savePreferred(protocol: 'anthropic' | 'responses'): Promise<void> {
  busy.value = true
  try {
    await setMyPreferredProfile(protocol, preferredForm[protocol])
    message.value = '偏好方案已更新'
    messageTone.value = 'ok'
    await refresh()
  } catch (err) {
    message.value = (err as Error).message
    messageTone.value = 'bad'
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.card :deep(.quota) {
  max-width: 100%;
  min-width: 0;
}
.card :deep(.quota-track) {
  max-width: calc(100% - 46px);
}
.chart-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.chart-card .chart-box {
  flex: 1;
}
.chart-legend {
  display: flex;
  gap: 14px;
  padding-top: 10px;
  color: var(--dim);
  font-size: 11.5px;
}
.chart-legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.legend-dot {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  background: #4a6fa5;
}
.metrics-five {
  grid-template-columns: repeat(5, minmax(0, 1fr));
}
.pref-meta {
  margin-top: 4px;
}
.table-block + .table-block {
  margin-top: 14px;
}
.table-block .small {
  margin-bottom: 6px;
}
.checkin-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin: 10px 0 12px;
}
.checkin-stats > div {
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
}
.checkin-stats span {
  display: block;
  color: var(--dim);
  font-size: 11.5px;
}
.checkin-stats strong {
  display: block;
  margin-top: 3px;
  font-size: 16px;
  font-weight: 650;
}
.pref-row {
  display: flex;
  gap: 8px;
  align-items: center;
}
.pref-row .select {
  flex: 1;
  min-width: 0;
}
.skeleton-block {
  display: block;
  height: 120px;
}
@media (max-width: 1180px) {
  .metrics-five {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 760px) {
  .metrics-five {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .checkin-stats {
    grid-template-columns: minmax(0, 1fr);
  }
  .pref-row {
    flex-wrap: wrap;
  }
  .pref-row .select {
    flex: 1 1 100%;
  }
}
</style>
