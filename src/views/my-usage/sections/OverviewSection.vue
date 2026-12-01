<template>
  <section class="section overview-section">
    <div v-if="!usage && loading" class="card skeleton-card" aria-busy="true">
      <span class="skeleton skeleton-title" />
      <span class="skeleton skeleton-value" />
      <span class="skeleton skeleton-block" />
    </div>

    <template v-else-if="usage">
      <div class="overview-top">
      <!-- 1. 签到行动卡：进入页面第一块，两种计费模式都展示 -->
      <section
        class="card checkin-hero"
        :class="pointsMode ? 'checkin-hero--points' : 'checkin-hero--quota'"
        aria-label="每日签到"
      >
        <div class="hero-copy">
          <span class="hero-kicker">
            {{ pointsMode ? '点数模式 · 每日签到' : '额度池模式 · 每日签到' }}
          </span>
          <h2 class="hero-title">{{ heroTitle }}</h2>
          <p class="hero-sub">{{ heroSub }}</p>
          <div class="hero-actions">
            <button
              class="btn btn-primary hero-btn"
              type="button"
              :disabled="!canCheckIn || checkBusy"
              @click="doCheckin"
            >
              {{
                checkBusy
                  ? '签到中…'
                  : checkin?.checkedInToday
                    ? '今日已签到'
                    : pointsMode
                      ? '签到领点数'
                      : '签到领额度'
              }}
            </button>
            <span class="hero-state" :class="checkin?.checkedInToday ? 'is-done' : ''">
              {{ heroState }}
            </span>
          </div>
          <p v-if="message" class="hero-message" :class="messageTone === 'ok' ? 'is-ok' : 'is-bad'">
            {{ message }}
          </p>
        </div>
        <div class="hero-stats">
          <div class="hero-stat">
            <span>连续签到</span>
            <strong>{{ checkin?.streak ?? 0 }} 天</strong>
          </div>
          <div class="hero-stat">
            <span>今日已领</span>
            <strong>{{ todayGainLabel }}</strong>
          </div>
          <div class="hero-stat">
            <span>累计签到</span>
            <strong>{{ checkin?.totalCheckIns ?? 0 }} 次</strong>
          </div>
        </div>
      </section>

      <!-- 2. 账户状态卡：只展示当前模式的一本账 -->
      <article
        class="card account-card"
        :class="pointsMode ? 'account-card--points' : 'account-card--quota'"
      >
        <header class="card-head">
          <div>
            <h2 class="card-title">{{ pointsMode ? '点数账户' : '额度账户' }}</h2>
            <p class="card-hint">
              {{
                pointsMode
                  ? '点数模式：本周期按点数扣费，扫描下方进度可查看预算消耗'
                  : '额度池模式：按加权 Token 计入额度池，不消耗点数'
              }}
            </p>
          </div>
          <span class="badge" :class="pointsMode ? 'badge-info' : 'badge-ok'">
            {{ pointsMode ? '点数计费' : '额度池计费' }}
          </span>
        </header>

        <div v-if="pointsMode" class="account-body">
          <div class="account-main">
            <div class="account-number">
              {{ fmtPoints(pointsRemaining) }}<span class="account-unit">点</span>
            </div>
            <p class="account-sub">
              剩余点数 · 本期已用
              <strong>{{ fmtPoints(usage.points?.usedPoints ?? 0) }}</strong> / 预算
              <strong>{{ fmtPoints(usage.points?.budgetPoints ?? 0) }}</strong> 点
            </p>
            <QuotaBar :pct="pointsPct" :width="340" />
            <ul class="account-meta">
              <li>
                <span>本期周期</span>
                <strong>{{ usage.points?.periodStart }} ~ {{ usage.points?.periodEnd }}</strong>
              </li>
              <li>
                <span>点数折算</span>
                <strong>1 点 = {{ fmtNum(usage.points?.unitTokens ?? 10000) }} Token</strong>
              </li>
            </ul>
          </div>
          <div class="account-side">
            <RouterLink class="btn btn-ghost btn-sm" to="/my-usage/points">
              查看点数明细 →
            </RouterLink>
            <p v-if="usage.points?.exhausted" class="notice notice-bad">
              本期点数已耗尽，新请求可能被拒绝，可在「点数」页查看周期与历史。
            </p>
          </div>
        </div>

        <div v-else class="account-body">
          <div class="account-main">
            <div class="account-number">
              {{ quotaUnlimited ? '不限量' : fmtTokens(usage.quota.remaining) }}
            </div>
            <p class="account-sub">
              剩余额度 · 今日已用
              <strong>{{ fmtTokens(usage.today.total) }} Token</strong>
              <template v-if="!quotaUnlimited">
                · 本期已用 <strong>{{ fmtTokens(usage.quota.used) }}</strong> / 上限
                <strong>{{ fmtTokens(usage.quota.limit) }}</strong>
              </template>
            </p>
            <QuotaBar v-if="!quotaUnlimited" :pct="quota.pct" :width="340" />
            <ul class="account-meta">
              <li>
                <span>当前方案</span>
                <strong>{{ usage.profile }}</strong>
              </li>
              <li>
                <span>当前倍率</span>
                <strong
                  >{{ fmtRatio(usage.quota.rate) }}（{{
                    usage.quota.inPeak ? '高峰' : '低谷'
                  }}）</strong
                >
              </li>
              <li>
                <span>缓存读计入倍率</span>
                <strong>{{ fmtRatio(usage.quota.cacheReadQuotaRate ?? 0) }}</strong>
              </li>
            </ul>
          </div>
          <div class="account-side">
            <button
              v-if="quotaRequest?.enabled"
              class="btn btn-ghost btn-sm"
              type="button"
              :disabled="!quotaRequest?.available"
              :title="
                quotaRequest?.available
                  ? `本周已处理 ${quotaRequest.handledThisWeek}/${quotaRequest.weeklyLimit} 次`
                  : '当前暂不可申请加量'
              "
              @click="emit('requestQuota')"
            >
              申请加量
              <span v-if="quotaRequest?.available" class="badge badge-info">可申请</span>
            </button>
            <RouterLink class="btn btn-ghost btn-sm" to="/my-usage/rates">
              查看配额价目 →
            </RouterLink>
          </div>
          <div v-if="usage.profileQuotas?.length" class="pool-strip">
            <span class="pool-strip-label">额度池</span>
            <span
              v-for="pool in usage.profileQuotas"
              :key="pool.suffix ?? pool.name"
              class="pool-chip"
            >
              <span class="pool-chip-name">{{ pool.name ?? pool.suffix }}</span>
              <span class="pool-chip-value">
                {{
                  pool.limit > 0
                    ? `${fmtTokens(pool.remaining)} / ${fmtTokens(pool.limit)}`
                    : '不限量'
                }}
              </span>
            </span>
          </div>
        </div>
        <div v-if="usage.quotaNotice?.length" class="notice-stack notice-stack--inline">
          <p
            v-for="notice in usage.quotaNotice"
            :key="notice.kind"
            class="notice"
            :class="noticeClass(notice.tone)"
          >
            <strong>{{ notice.title }}</strong> · {{ notice.text }}
          </p>
        </div>
      </article>
      </div>

      <!-- 3. 点数模式：KPI 之后展示请求方案（决策点在数据之后） -->

      <!-- 4. KPI 行：按计费模式只出现本模式的指标 -->
      <div class="metrics metrics-four">
        <MetricCard
          v-for="kpi in kpis"
          :key="kpi.label"
          :label="kpi.label"
          :value="kpi.value"
          :sub="kpi.sub"
          :tone="kpi.tone"
        />
      </div>

      <slot name="preferred" />

      <!-- 5. 图表区：趋势 + 热力图等高并排 -->
      <div class="overview-charts">
        <article class="card chart-card">
          <header class="card-head">
            <div>
              <h2 class="card-title">用量趋势</h2>
              <p class="card-hint">最近 30 天每日总 Token（含缓存）</p>
            </div>
            <span class="badge badge-plain">30 天</span>
          </header>
          <div class="chart-body">
            <ChartCanvas
              v-if="hasTrendData"
              type="bar"
              :data="trendData"
              :options="trendOptions"
              height="tall"
              aria-label="近 30 天用量趋势"
            />
            <EmptyState v-else text="近 30 天暂无用量" hint="发生请求后这里会显示每日趋势" />
          </div>
        </article>
        <article class="card chart-card">
          <header class="card-head">
            <div>
              <h2 class="card-title">活跃热力图</h2>
              <p class="card-hint">近 371 天，颜色越深当日 Token 越多</p>
            </div>
          </header>
          <div class="heatmap-frame">
            <Heatmap v-if="usage.heatmap" :heatmap="usage.heatmap" />
            <EmptyState v-else text="暂无热力图数据" hint="等待数据累积后再来看看" />
          </div>
        </article>
      </div>

      <!-- 6. 次级明细 -->
      <div class="grid-2">
        <article class="card">
          <header class="card-head"><h2 class="card-title">今日模型</h2></header>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>模型</th>
                  <th class="num">请求</th>
                  <th class="num">Token</th>
                  <th class="num">计权</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="[model, row] in modelRows" :key="model">
                  <td class="mono">{{ model }}</td>
                  <td class="num">{{ fmtNum(row.requests) }}</td>
                  <td class="num">{{ fmtTokens(row.total) }}</td>
                  <td class="num">{{ fmtTokens(row.weighted ?? 0) }}</td>
                </tr>
                <tr v-if="modelRows.length === 0">
                  <td colspan="4" class="table-empty">今日暂无请求</td>
                </tr>
              </tbody>
            </table>
          </div>
        </article>
        <article class="card">
          <header class="card-head"><h2 class="card-title">今日客户端</h2></header>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>客户端</th>
                  <th class="num">请求</th>
                  <th class="num">Token</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="[client, row] in clientRows" :key="client">
                  <td>{{ clientLabel(client) }}</td>
                  <td class="num">{{ fmtNum(row.requests) }}</td>
                  <td class="num">{{ fmtTokens(row.total) }}</td>
                </tr>
                <tr v-if="clientRows.length === 0">
                  <td colspan="3" class="table-empty">今日暂无请求</td>
                </tr>
              </tbody>
            </table>
          </div>
        </article>
      </div>

      <!-- 7. 产出画像：优先级最后，可折叠 -->
      <details v-if="production" class="card production-fold">
        <summary class="production-summary">
          <div>
            <h2 class="card-title">产出画像</h2>
            <p class="card-hint">近 7 天代码产出、缓存健康度与工具使用画像</p>
          </div>
          <span class="badge" :class="production.cacheTone">
            缓存命中 {{ production.cacheLabel }}
          </span>
        </summary>
        <div class="production-body">
          <div class="mini-stats">
            <div>
              <span>净产出（行）</span>
              <strong>{{ fmtNum(production.netLines) }}</strong>
            </div>
            <div>
              <span>涉及文件</span>
              <strong>{{ production.filesLabel }}</strong>
            </div>
            <div>
              <span>失败率</span>
              <strong>{{
                production.failRate === null ? '—' : fmtPercent(production.failRate, 1)
              }}</strong>
            </div>
            <div>
              <span>重写率</span>
              <strong>{{
                production.rewriteRate === null ? '—' : fmtPercent(production.rewriteRate, 1)
              }}</strong>
            </div>
            <div>
              <span>缓存命中率</span>
              <strong>{{ production.cacheLabel }}</strong>
            </div>
          </div>
          <p v-if="production.idle" class="notice notice-warn">{{ production.idle.message }}</p>
          <div v-if="production.languages.length || production.tools.length" class="grid-2">
            <div v-if="production.languages.length">
              <h3 class="small">语言分布</h3>
              <ul class="kv">
                <li v-for="item in production.languages" :key="item.label">
                  <span class="mono">{{ item.label }}</span>
                  <strong>{{ fmtNum(item.value) }}</strong>
                </li>
              </ul>
            </div>
            <div v-if="production.tools.length">
              <h3 class="small">工具使用</h3>
              <ul class="kv">
                <li v-for="item in production.tools" :key="item.label">
                  <span class="mono">{{ item.label }}</span>
                  <strong>{{ fmtNum(item.value) }}</strong>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </details>
    </template>

    <EmptyState v-else text="暂无用量数据" hint="输入有效 Key 或等待首次请求后再查看" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'

import type { MyUsageResponse } from '@/api/types'
import { checkIn, getMyProduction } from '@/api/endpoints'
import { clientLabel, fmtNum, fmtPercent, fmtPoints, fmtRatio } from '@/utils/format'
import MetricCard from '@/components/ui/MetricCard.vue'
import QuotaBar from '@/components/ui/QuotaBar.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import Heatmap from '../Heatmap.vue'
import { fmtTokens, quotaPct } from '../helpers'

const props = defineProps<{ usage?: MyUsageResponse; loading?: boolean }>()
const emit = defineEmits<{ refresh: []; requestQuota: [] }>()
const queryClient = useQueryClient()

const checkBusy = ref(false)
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')

function noticeClass(tone: 'plain' | 'accent' | 'warn' | 'bad' | undefined): string {
  if (tone === 'accent') return 'notice-accent'
  if (tone === 'warn') return 'notice-warn'
  if (tone === 'bad') return 'notice-bad'
  return ''
}

const pointsMode = computed(() => Boolean(props.usage?.points?.enabled))
const checkin = computed(() => props.usage?.checkin)
const pointsRemaining = computed(() => {
  const points = props.usage?.points
  if (!points) return 0
  const remaining = (points.budgetPoints ?? 0) - (points.usedPoints ?? 0)
  return points.exhausted ? 0 : Math.max(0, remaining)
})
const pointsPct = computed(() =>
  props.usage?.points
    ? quotaPct(props.usage.points.usedPoints, props.usage.points.budgetPoints)
    : 0,
)
const quotaUnlimited = computed(
  () => Boolean(props.usage?.quota?.unlimited) || (props.usage?.quota?.limit ?? 0) <= 0,
)

const quota = computed(() => {
  const info = props.usage?.quota
  const pct = info ? quotaPct(info.used, info.limit) : 0
  const rateLabel = info?.inPeak ? '高峰倍率' : '低谷倍率'
  const badgeTone = pct >= 90 ? 'bad' : pct >= 70 ? 'warn' : 'ok'
  return { pct, rateLabel, badgeTone }
})
const quotaRequest = computed(() => props.usage?.quotaRequest)

const canCheckIn = computed(() =>
  Boolean(checkin.value?.available && checkin.value?.enabled && !checkin.value.checkedInToday),
)

function fmtCheckinAmount(amount: number | undefined, mode?: string): string {
  const value = amount ?? 0
  if ((mode ?? (pointsMode.value ? 'points' : 'quota')) === 'points') {
    return `${fmtPoints(value)} 点`
  }
  return `${fmtTokens(value)} Token`
}

const todayGainLabel = computed(() => {
  const info = checkin.value
  if (!info) return '—'
  if (!info.checkedInToday) return '—'
  return info.mode === 'points'
    ? fmtCheckinAmount(info.todayPoints, 'points')
    : fmtCheckinAmount(info.todayAmount, 'quota')
})

const heroTitle = computed(() => {
  const info = checkin.value
  if (!info?.enabled) return '签到暂未开放'
  if (info.checkedInToday) return pointsMode.value ? '今日点数已领取' : '今日额度已领取'
  return pointsMode.value ? '签到领点数' : '签到领额度'
})

const heroSub = computed(() => {
  const info = checkin.value
  if (!info?.enabled) {
    return '当前账户未开启签到。用量与账户状态仍可在下方查看，功能开放后会在这里出现。'
  }
  if (info.checkedInToday) {
    return `今天已领取 ${todayGainLabel.value}，已计入当前周期。明天再来可继续累积连续签到。`
  }
  const range =
    info.mode === 'points'
      ? `${fmtPoints(info.minPoints ?? 0)}–${fmtPoints(info.maxPoints ?? 0)} 点`
      : `${fmtTokens(info.minTokens ?? 0)}–${fmtTokens(info.maxTokens ?? 0)} Token`
  return info.mode === 'points'
    ? `每天可领 ${range}，签到后直接计入本期点数预算；连续签到还有额外累积。`
    : `每天可领 ${range}，签到后计入当日额度池；连续签到还有额外累积。`
})

const heroState = computed(() => {
  const info = checkin.value
  if (!info?.enabled) return '暂不可用'
  if (info.checkedInToday) return '今日已领取'
  return canCheckIn.value ? '可领取' : '稍后再试'
})

interface KpiItem {
  label: string
  value: string
  sub: string
  tone?: 'ok' | 'warn' | 'bad'
}

const kpis = computed<KpiItem[]>(() => {
  const usage = props.usage
  if (!usage) return []
  const today = usage.today
  const hitBase = today.input + today.cacheRead
  const hitRate = hitBase > 0 ? (today.cacheRead / hitBase) * 100 : null
  if (pointsMode.value) {
    return [
      {
        label: '今日用量',
        value: `${fmtTokens(today.total)} Token`,
        sub: `输入 ${fmtTokens(today.input)} · 输出 ${fmtTokens(today.output)}`,
        tone: undefined,
      },
      {
        label: '今日点数消耗',
        value: `${fmtPoints(usage.pointStats?.todayPoints ?? 0)} 点`,
        sub: `近 30 天共 ${fmtNum(usage.pointStats?.requests ?? 0)} 次请求`,
        tone: undefined,
      },
      {
        label: '今日请求',
        value: fmtNum(today.requests),
        sub: `缓存读 ${fmtTokens(today.cacheRead)}`,
        tone: undefined,
      },
      {
        label: '缓存命中率',
        value: hitRate === null ? '—' : fmtPercent(hitRate, 1),
        sub: `缓存写入 ${fmtTokens(today.cacheWrite)}`,
        tone: undefined,
      },
    ]
  }
  return [
    {
      label: '今日用量',
      value: `${fmtTokens(today.total)} Token`,
      sub: `输入 ${fmtTokens(today.input)} · 输出 ${fmtTokens(today.output)}`,
      tone: undefined,
    },
    {
      label: '今日请求',
      value: fmtNum(today.requests),
      sub: `缓存读 ${fmtTokens(today.cacheRead)}`,
      tone: undefined,
    },
    {
      label: '剩余额度',
      value: quotaUnlimited.value ? '不限量' : fmtTokens(usage.quota.remaining),
      sub: quotaUnlimited.value ? '当前额度池不限量' : `本期上限 ${fmtTokens(usage.quota.limit)}`,
      tone: !quotaUnlimited.value && usage.quota.remaining <= 0 ? 'bad' : undefined,
    },
    {
      label: '今日缓存读',
      value: fmtTokens(today.cacheRead),
      sub: `缓存写入 ${fmtTokens(today.cacheWrite)}`,
      tone: undefined,
    },
  ]
})

/** 产出画像：后端 available=false（事件表未迁移）时静默隐藏。 */
const productionQuery = useQuery({
  queryKey: ['my-production'],
  queryFn: () => getMyProduction('7d'),
  retry: false,
  staleTime: 5 * 60_000,
})

const production = computed(() => {
  const data = productionQuery.data.value
  if (!data?.available || !data.totals) return null
  const totals = data.totals
  const ratio = data.health?.ratio
  const cacheTone =
    ratio === undefined
      ? 'badge-plain'
      : ratio >= 0.9
        ? 'badge-ok'
        : ratio >= 0.8
          ? 'badge-warn'
          : 'badge-bad'
  return {
    netLines: totals.net_lines,
    filesLabel: data.filesTruncated ? `${totals.files}+` : fmtNum(totals.files),
    failRate: totals.fail_rate,
    rewriteRate: totals.rewrite_rate,
    cacheLabel: ratio === undefined ? '—' : fmtPercent(ratio * 100, 1),
    cacheTone,
    idle: data.idle?.active ? data.idle : null,
    languages: (data.languages ?? []).slice(0, 6).map((item) => ({
      label: (item.ext || '其他').toUpperCase(),
      value: item.lines_add,
    })),
    tools: (data.tools ?? []).slice(0, 6).map((item) => ({
      label: item.tool || '其他',
      value: item.calls,
    })),
  }
})

const modelRows = computed(() => Object.entries(props.usage?.models ?? {}).slice(0, 8))
const clientRows = computed(() => Object.entries(props.usage?.clients ?? {}).slice(0, 8))

const trendData = computed(() => {
  const trend = props.usage?.trend ?? {}
  const keys = Object.keys(trend).sort()
  return {
    labels: keys.map((key) => key.slice(5)),
    datasets: [
      {
        type: 'bar' as const,
        label: 'Token',
        data: keys.map((key) => trend[key]?.total ?? 0),
        backgroundColor: '#2f6e50',
        borderRadius: 3,
        maxBarThickness: 18,
      },
    ],
  }
})
const hasTrendData = computed(() => {
  const trend = props.usage?.trend ?? {}
  return Object.values(trend).some((row) => (row?.total ?? 0) > 0)
})

const trendOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: {
    x: { grid: { display: false } },
    y: {
      beginAtZero: true,
      ticks: { callback: (value: string | number) => fmtTokens(Number(value)) },
    },
  },
}

async function doCheckin(): Promise<void> {
  if (!canCheckIn.value || checkBusy.value) return
  checkBusy.value = true
  try {
    const result = await checkIn()
    const gain =
      result.mode === 'points'
        ? `${fmtPoints(result.amount)} 点`
        : `${fmtTokens(result.amount)} Token`
    message.value = `签到成功！获得 ${gain}${
      result.pools?.length ? `（${result.pools.join('、')}）` : ''
    }，已计入当前周期。`
    messageTone.value = 'ok'
    emit('refresh')
    await queryClient.invalidateQueries({ queryKey: ['my-usage'] })
    await queryClient.invalidateQueries({ queryKey: ['my-usage-points-extra'] })
  } catch (err) {
    message.value = (err as Error).message || '签到失败，请稍后再试'
    messageTone.value = 'bad'
  } finally {
    checkBusy.value = false
  }
}
</script>

<style scoped>
.overview-section {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.overview-top {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  gap: 20px;
  align-items: stretch;
}
.overview-top .checkin-hero {
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  gap: 20px;
}
.overview-top .hero-stats {
  align-self: stretch;
  padding: 12px 0 0;
  border-left: 0;
  border-top: 1px solid color-mix(in srgb, var(--area) 22%, transparent);
}
.overview-top .hero-stat {
  flex: 1;
  min-width: 0;
  padding: 0 8px;
}
.overview-top .notice-stack--inline {
  margin-top: 14px;
}
@media (max-width: 1100px) {
  .overview-top {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* ── 签到行动卡 ─────────────────────────────────────────── */
.checkin-hero {
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  gap: 24px;
  padding: 22px 24px;
  border-left: 3px solid var(--area, var(--accent));
  background: var(--area-soft, var(--accent-soft));
}
.checkin-hero--points {
  --area: var(--accent);
  --area-soft: var(--accent-soft);
  --area-ink: var(--accent-ink, var(--accent));
}
.checkin-hero--quota {
  --area: var(--accent);
  --area-soft: var(--accent-soft);
  --area-ink: var(--accent-ink);
}
.hero-copy {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.hero-kicker {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--area-ink);
}
.hero-title {
  margin: 0;
  font-size: 21px;
  letter-spacing: -0.01em;
}
.hero-sub {
  margin: 0;
  color: var(--dim);
  font-size: 12.5px;
  line-height: 1.65;
  max-width: 640px;
}
.hero-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 6px;
}
.hero-btn {
  min-width: 132px;
}
.hero-state {
  font-size: 12px;
  color: var(--dim);
}
.hero-state.is-done {
  color: var(--success);
  font-weight: 600;
}
.hero-message {
  margin: 4px 0 0;
  font-size: 12.5px;
}
.hero-message.is-ok {
  color: var(--success);
}
.hero-message.is-bad {
  color: var(--danger);
}
.hero-stats {
  display: flex;
  flex: none;
  align-items: stretch;
  gap: 0;
  align-self: center;
  border-left: 1px solid color-mix(in srgb, var(--area) 22%, transparent);
  padding-left: 24px;
}
.hero-stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 96px;
  padding: 4px 18px;
}
.hero-stat span {
  color: var(--dim);
  font-size: 11.5px;
}
.hero-stat strong {
  font-size: 18px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

/* ── 账户状态卡 ─────────────────────────────────────────── */
.account-body {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 16px 32px;
  margin-top: 6px;
}
.account-main {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  flex: 1 1 420px;
}
.account-number {
  font-size: 30px;
  font-weight: 660;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}
.account-unit {
  margin-left: 4px;
  font-size: 14px;
  color: var(--dim);
  font-weight: 500;
}
.account-sub {
  margin: 0;
  color: var(--dim);
  font-size: 12.5px;
}
.account-sub strong {
  color: var(--text);
  font-weight: 600;
}
.account-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 24px;
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
  color: var(--dim);
  font-size: 12px;
}
.account-meta li {
  display: flex;
  gap: 8px;
}
.account-meta strong {
  color: var(--text);
  font-weight: 600;
}
.account-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
  flex: none;
}
.account-side .notice {
  max-width: 320px;
  margin: 0;
}
.pool-strip {
  display: flex;
  flex: 1 1 100%;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 14px;
  border-top: 1px dashed var(--border);
}
.pool-strip-label {
  color: var(--dim);
  font-size: 12px;
  margin-right: 2px;
}
.pool-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface);
  font-size: 12px;
}
.pool-chip-name {
  font-weight: 600;
}
.pool-chip-value {
  color: var(--dim);
  font-variant-numeric: tabular-nums;
}

/* ── 图表区 ────────────────────────────────────────────── */
.overview-charts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
  align-items: start;
}
.chart-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.chart-body {
  display: flex;
  flex: none;
  flex-direction: column;
  justify-content: center;
  height: 300px;
}
.heatmap-frame {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  min-height: 0;
}
.metrics-four {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

/* ── 产出画像折叠 ─────────────────────────────────────── */
.production-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  cursor: pointer;
  list-style: none;
}
.production-summary::-webkit-details-marker {
  display: none;
}
.production-summary::after {
  content: '展开';
  color: var(--dim);
  font-size: 12px;
}
.production-fold[open] .production-summary::after {
  content: '收起';
}
.production-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-top: 16px;
}
.mini-stats {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}
.mini-stats > div {
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
}
.mini-stats span {
  display: block;
  color: var(--dim);
  font-size: 11.5px;
}
.mini-stats strong {
  display: block;
  margin-top: 3px;
  font-size: 18px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

/* ── notice / skeleton ────────────────────────────────── */
.notice-stack {
  display: grid;
  gap: 8px;
}
.notice-stack .notice {
  margin: 0;
}
.skeleton-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.skeleton-title {
  height: 14px;
  width: 36%;
}
.skeleton-value {
  height: 44px;
}
.skeleton-block {
  height: 120px;
}

@media (max-width: 1180px) {
  .metrics-four {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .mini-stats {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 1100px) {
  .overview-charts {
    grid-template-columns: minmax(0, 1fr);
  }
  .chart-card :deep(.chart-box.tall) {
    height: 240px;
  }
  .chart-body,
  .heatmap-frame {
    min-height: 0;
  }
}
@media (max-width: 760px) {
  .checkin-hero {
    flex-direction: column;
    padding: 18px;
  }
  .hero-stats {
    align-self: stretch;
    padding: 12px 0 0;
    border-left: 0;
    border-top: 1px solid color-mix(in srgb, var(--area) 22%, transparent);
  }
  .hero-stat {
    flex: 1;
    min-width: 0;
    padding: 0 8px;
  }
  .account-side {
    align-items: flex-start;
  }
  .metrics-four {
    grid-template-columns: minmax(0, 1fr);
  }
  .mini-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
