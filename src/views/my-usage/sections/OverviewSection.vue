<template>
  <section class="section">
    <div v-if="!usage && loading" class="card skeleton-card" aria-busy="true">
      <span class="skeleton skeleton-title" />
      <span class="skeleton skeleton-value" />
      <span class="skeleton skeleton-block" />
    </div>

    <template v-else-if="usage">
      <div v-if="usage.quotaNotice?.length" class="notice-stack">
        <p
          v-for="notice in usage.quotaNotice"
          :key="notice.kind"
          class="notice"
          :class="noticeClass(notice.tone)"
        >
          <strong>{{ notice.title }}</strong> · {{ notice.text }}
        </p>
      </div>

      <div class="metrics metrics-five">
        <MetricCard
          label="今日用量"
          :value="fmtTokens(usage.today.total)"
          :sub="`输入 ${fmtTokens(usage.today.input)} · 输出 ${fmtTokens(usage.today.output)}`"
        />
        <MetricCard
          label="今日请求"
          :value="fmtNum(usage.today.requests)"
          :sub="`缓存读 ${fmtTokens(usage.today.cacheRead)}`"
        />
        <MetricCard
          label="剩余额度"
          :value="usage.quota.unlimited ? '不限' : fmtTokens(usage.quota.remaining)"
          :sub="`本期已用 ${fmtTokens(usage.quota.used)}`"
          :tone="!usage.quota.unlimited && usage.quota.remaining <= 0 ? 'bad' : 'ok'"
        />
        <MetricCard
          label="点数预算"
          :value="usage.points?.enabled ? `${fmtPoints(usage.points.budgetPoints)} 点` : '未启用'"
          :sub="
            usage.points?.enabled
              ? `已用 ${fmtPoints(usage.points.usedPoints)} 点`
              : '当前按额度池计费'
          "
        />
        <MetricCard
          label="缓存读取"
          :value="fmtTokens(usage.today.cacheRead)"
          :sub="`写入 ${fmtTokens(usage.today.cacheWrite)}`"
        />
      </div>

      <div class="grid-2">
        <article class="card">
          <header class="card-head">
            <div>
              <h2 class="card-title">额度状态</h2>
              <p class="card-hint">
                {{ usage.usageRange?.label || '近 30 天' }} · {{ usage.profile }}
              </p>
            </div>
            <span class="badge" :class="`badge-${quota.badgeTone}`">{{ quota.rateLabel }}</span>
          </header>
          <div class="quota-line">
            <QuotaBar :pct="quota.pct" :width="260" />
            <span class="muted"
              >{{ fmtTokens(usage.quota.used) }} / {{ fmtTokens(usage.quota.limit) }}</span
            >
          </div>
          <ul class="kv">
            <li>
              <span>当前倍率</span><strong>{{ fmtRatio(usage.quota.rate) }}</strong>
            </li>
            <li>
              <span>模式</span><strong>{{ usage.quota.inPeak ? '高峰时段' : '低谷时段' }}</strong>
            </li>
            <li>
              <span>签到 / 调整加成</span><strong>+{{ fmtTokens(usage.quota.bonus ?? 0) }}</strong>
            </li>
            <li>
              <span>缓存读计入倍率</span
              ><strong>{{ fmtRatio(usage.quota.cacheReadQuotaRate ?? 0) }}</strong>
            </li>
            <li v-if="usage.quota.nextRateChange">
              <span>下次切换</span>
              <strong
                >{{ fmtStamp(usage.quota.nextRateChange.at) }} →
                {{ usage.quota.nextRateChange.toPeak ? '高峰' : '低谷' }}
                {{ fmtRatio(usage.quota.nextRateChange.rate) }}</strong
              >
            </li>
          </ul>
          <p class="card-hint">
            计权用量 = (输入 + 输出 + 缓存读×计入比) ×
            倍率；缓存命中通常只计入少量额度，实际口径以价目表为准。
            <template v-if="usage.quota.resetApplied">本周期已应用额度重置。</template>
            <template v-if="usage.quota.autoAdjusted">额度已按自动调整规则上调。</template>
          </p>
        </article>

        <article class="card">
          <header class="card-head">
            <div>
              <h2 class="card-title">{{ usage.points?.enabled ? '点数账户' : '签到与加量' }}</h2>
              <p class="card-hint">
                {{
                  usage.points?.enabled
                    ? `1 点 = ${fmtNum(usage.points.unitTokens)} Token`
                    : '额度用尽时可通过签到或向管理员申请加量'
                }}
              </p>
            </div>
            <span
              v-if="usage.points?.enabled"
              class="badge"
              :class="usage.points.exhausted ? 'badge-bad' : 'badge-ok'"
            >
              {{ usage.points.exhausted ? '点数耗尽' : '点数模式' }}
            </span>
          </header>
          <div v-if="usage.points?.enabled" class="stack-sm">
            <div class="quota-line">
              <QuotaBar :pct="pointsPct" :width="260" />
              <span class="muted"
                >{{ fmtPoints(usage.points.usedPoints) }} /
                {{ fmtPoints(usage.points.budgetPoints) }} 点</span
              >
            </div>
            <ul class="kv">
              <li>
                <span>剩余点数</span
                ><strong>{{
                  fmtPoints(Math.max(0, usage.points.budgetPoints - usage.points.usedPoints))
                }}</strong>
              </li>
              <li>
                <span>周期</span
                ><strong>{{ usage.points.periodStart }} ~ {{ usage.points.periodEnd }}</strong>
              </li>
              <li>
                <span>缓存读写系数</span
                ><strong
                  >{{ usage.points.cacheReadFactor }} / {{ usage.points.cacheWriteFactor }}</strong
                >
              </li>
            </ul>
            <RouterLink class="link" to="/my-usage/points">查看点数明细 →</RouterLink>
          </div>
          <div v-else class="stack-sm">
            <div v-if="usage.checkin?.enabled" class="checkin-line">
              <span class="small"
                >签到：连续 {{ usage.checkin.streak }} 天 · 累计
                {{ usage.checkin.totalCheckIns }} 次</span
              >
              <button
                class="btn btn-sm"
                :disabled="!usage.checkin.available || usage.checkin.checkedInToday || checkBusy"
                @click="doCheckin"
              >
                {{ usage.checkin.checkedInToday ? '今日已签到' : '签到领取额度' }}
              </button>
            </div>
            <p class="card-hint">
              签到随机获得 {{ fmtTokens(usage.checkin?.minTokens ?? 0) }} ~
              {{ fmtTokens(usage.checkin?.maxTokens ?? 0) }} Token；加量申请每周最多
              {{ usage.quotaRequest?.weeklyLimit ?? 3 }} 次。
            </p>
            <div class="toolbar">
              <RouterLink class="btn btn-sm" to="/my-usage/points">去签到</RouterLink>
              <RouterLink class="btn btn-ghost btn-sm" to="/my-usage/points">申请加量</RouterLink>
            </div>
          </div>
          <p
            v-if="message"
            class="notice"
            :class="messageTone === 'ok' ? '' : `notice-${messageTone}`"
          >
            {{ message }}
          </p>
        </article>
      </div>

      <slot name="preferred" />

      <article v-if="production" class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">产出画像</h2>
            <p class="card-hint">近 7 天代码产出、缓存健康度与工具使用画像</p>
          </div>
          <span class="badge" :class="production.cacheTone"
            >缓存命中 {{ production.cacheLabel }}</span
          >
        </header>
        <div class="mini-stats mini-stats-five">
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
      </article>

      <div class="grid-2">
        <article class="card chart-card">
          <header class="card-head">
            <div>
              <h2 class="card-title">用量趋势</h2>
              <p class="card-hint">最近 30 天，单位 Token</p>
            </div>
            <span class="badge badge-plain">30 天</span>
          </header>
          <ChartCanvas
            type="bar"
            :data="trendData"
            :options="trendOptions"
            height="240px"
            aria-label="近 30 天用量趋势"
          />
          <div class="chart-legend">
            <span><i class="legend-dot" />Token</span>
          </div>
        </article>
        <article class="card chart-card">
          <header class="card-head">
            <div>
              <h2 class="card-title">活跃热力图</h2>
              <p class="card-hint">近 371 天，颜色越深当日 Token 越多</p>
            </div>
          </header>
          <Heatmap v-if="usage.heatmap" :heatmap="usage.heatmap" />
          <EmptyState v-else text="暂无热力图数据" hint="等待数据累积后再来看看" />
        </article>
      </div>

      <article v-if="usage.profileQuotas?.length" class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">方案 / 额度池配额</h2>
            <p class="card-hint">同一成员可能同时受方案直连配额与额度池配额约束</p>
          </div>
        </header>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>方案池</th>
                <th>类型</th>
                <th class="num">已用</th>
                <th class="num">上限</th>
                <th>占用</th>
                <th class="num">倍率</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="quotaRow in usage.profileQuotas" :key="quotaRow.suffix ?? quotaRow.name">
                <td>
                  <strong>{{ quotaRow.name ?? quotaRow.suffix }}</strong>
                </td>
                <td>
                  <span class="badge" :class="quotaRow.isPool ? 'badge-info' : 'badge-plain'">{{
                    quotaRow.isPool ? '额度池' : (quotaRow.type ?? '方案')
                  }}</span>
                </td>
                <td class="num">{{ fmtTokens(quotaRow.used) }}</td>
                <td class="num">{{ fmtTokens(quotaRow.limit) }}</td>
                <td class="quota-cell">
                  <QuotaBar :pct="quotaRow.pct" :width="120" />
                </td>
                <td class="num">
                  {{ fmtRatio(quotaRow.rate) }}
                  <span v-if="quotaRow.inPeak" class="muted small">峰</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </article>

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
import { fmtStamp, fmtTokens, quotaPct } from '../helpers'

const props = defineProps<{ usage?: MyUsageResponse; loading?: boolean }>()
const emit = defineEmits<{ refresh: [] }>()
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

const quota = computed(() => {
  const info = props.usage?.quota
  const pct = info ? quotaPct(info.used, info.limit) : 0
  const rateLabel = info?.inPeak ? '高峰倍率' : '低谷倍率'
  const badgeTone = pct >= 90 ? 'bad' : pct >= 70 ? 'warn' : 'ok'
  return { pct, rateLabel, badgeTone }
})
const pointsPct = computed(() => {
  const points = props.usage?.points
  return points ? quotaPct(points.usedPoints, points.budgetPoints) : 0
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
  checkBusy.value = true
  try {
    const result = await checkIn()
    const gain =
      result.mode === 'points'
        ? `${fmtPoints(result.amount)} 点`
        : `${fmtTokens(result.amount)} Token`
    message.value = `签到成功：+${gain}${result.pools?.length ? `（${result.pools.join('、')}）` : ''}`
    messageTone.value = 'ok'
    emit('refresh')
    await queryClient.invalidateQueries({ queryKey: ['my-usage'] })
  } catch (err) {
    message.value = (err as Error).message || '签到失败'
    messageTone.value = 'bad'
  } finally {
    checkBusy.value = false
  }
}
</script>

<style scoped>
.metrics-five {
  grid-template-columns: repeat(5, minmax(0, 1fr));
}
.quota-line {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin: 10px 0 14px;
}
.quota-cell {
  min-width: 150px;
}
.card :deep(.quota-track) {
  max-width: 100%;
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
  align-items: center;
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
  background: #2f6e50;
}
.notice-stack {
  display: grid;
  gap: 8px;
  margin-bottom: 14px;
}
.notice-stack .notice {
  margin: 0;
}
.mini-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 14px;
}
.mini-stats-five {
  grid-template-columns: repeat(5, minmax(0, 1fr));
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
}
.checkin-line {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 8px 0 12px;
  border-bottom: 1px dashed var(--border);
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
  .metrics-five {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .mini-stats-five {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 760px) {
  .metrics-five {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .mini-stats,
  .mini-stats-five {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .checkin-line {
    align-items: flex-start;
    flex-direction: column;
  }
  .checkin-line .btn {
    width: 100%;
  }
}
@media (max-width: 360px) {
  .metrics-five {
    grid-template-columns: minmax(0, 1fr);
  }
  .mini-stats {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
