<template>
  <section class="section">
    <div v-if="!usage && loading" class="card skeleton-card">
      <span class="skeleton" style="height: 14px; width: 40%" />
      <span class="skeleton" style="height: 48px" />
      <span class="skeleton" style="height: 120px" />
    </div>

    <template v-else-if="usage">
      <div class="metrics">
        <MetricCard label="今日用量" :value="fmtCompact(usage.today.total)" sub="输入 + 输出" />
        <MetricCard label="今日请求" :value="fmtNum(usage.today.requests)" />
        <MetricCard label="本期计权用量" :value="fmtCompact(usage.quota.used)" />
        <MetricCard
          label="剩余额度"
          :value="fmtCompact(usage.quota.remaining)"
          :tone="usage.quota.remaining <= 0 ? 'bad' : 'ok'"
        />
        <MetricCard label="每日限额" :value="fmtCompact(usage.quota.limit)" :sub="usage.profile" />
        <MetricCard label="今日输入" :value="fmtCompact(usage.today.input)" />
        <MetricCard label="今日输出" :value="fmtCompact(usage.today.output)" />
        <MetricCard
          label="今日缓存写入 / 命中"
          :value="`${fmtCompact(usage.today.cacheWrite)} / ${fmtCompact(usage.today.cacheRead)}`"
        />
      </div>

      <div class="grid-2">
        <article class="card">
          <header class="card-head">
            <div>
              <h2>额度状态</h2>
              <p class="muted">{{ usage.usageRange?.label || '近 30 天' }} · {{ usage.profile }}</p>
            </div>
            <span class="badge" :class="quota.badgeTone">{{ quota.rateLabel }}</span>
          </header>
          <div class="quota-line">
            <QuotaBar :pct="quota.pct" :width="260" />
            <span class="muted"
              >{{ fmtCompact(usage.quota.used) }} / {{ fmtCompact(usage.quota.limit) }}</span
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
              <span>签到 / 调整加成</span><strong>+{{ fmtCompact(usage.quota.bonus ?? 0) }}</strong>
            </li>
            <li>
              <span>缓存读计入倍率</span
              ><strong>{{ fmtRatio(usage.quota.cacheReadQuotaRate ?? 0) }}</strong>
            </li>
            <li v-if="usage.quota.nextRateChange">
              <span>下次切换</span>
              <strong
                >{{ usage.quota.nextRateChange.at }} →
                {{ usage.quota.nextRateChange.toPeak ? '高峰' : '低谷' }}
                {{ fmtRatio(usage.quota.nextRateChange.rate) }}</strong
              >
            </li>
          </ul>
          <p class="muted">
            计权用量 = (输入 + 输出 + 缓存读×计入比) ×
            倍率；缓存命中通常只计入少量额度，实际口径以价目表为准。
            <template v-if="usage.quota.resetApplied">本周期已应用额度重置。</template>
            <template v-if="usage.quota.autoAdjusted">额度已按自动调整规则上调。</template>
          </p>
        </article>

        <article class="card">
          <header class="card-head">
            <div>
              <h2>{{ usage.points?.enabled ? '点数预算' : '签到与加量' }}</h2>
              <p class="muted">
                {{
                  usage.points?.enabled
                    ? `1 点 = ${fmtNum(usage.points.unitTokens)} token`
                    : '额度用尽时可通过签到或向管理员申请加量'
                }}
              </p>
            </div>
            <span
              v-if="usage.points?.enabled"
              class="badge"
              :class="usage.points.exhausted ? 'bad' : 'ok'"
            >
              {{ usage.points.exhausted ? '点数耗尽' : '点数模式' }}
            </span>
          </header>
          <div v-if="usage.points?.enabled" class="point-summary">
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
          </div>
          <div v-else class="stack-sm">
            <div v-if="usage.checkin?.enabled" class="checkin-line">
              <span
                >签到：连续 {{ usage.checkin.streak }} 天 · 累计
                {{ usage.checkin.totalCheckIns }} 次</span
              >
              <button
                class="btn accent sm"
                :disabled="!usage.checkin.available || usage.checkin.checkedInToday || checkBusy"
                @click="doCheckin"
              >
                {{ usage.checkin.checkedInToday ? '今日已签到' : '签到领取额度' }}
              </button>
            </div>
            <p class="muted">
              签到随机获得 {{ fmtCompact(usage.checkin?.minTokens ?? 0) }} ~
              {{ fmtCompact(usage.checkin?.maxTokens ?? 0) }} token； 加量申请每周最多
              {{ usage.quotaRequest?.weeklyLimit ?? 3 }} 次。
            </p>
            <RouterLink class="btn ghost sm" to="/my-usage/points">去签到 / 申请加量 →</RouterLink>
          </div>
          <p v-if="message" class="notice" :class="messageTone">{{ message }}</p>
        </article>
      </div>

      <article v-if="production" class="card">
        <header class="card-head">
          <div>
            <h2>产出画像</h2>
            <p class="muted">近 7 天代码产出、语言与工具使用画像</p>
          </div>
          <span class="badge ok">已启用</span>
        </header>
        <div v-if="production.totals" class="metrics">
          <MetricCard
            label="净增行数"
            :value="fmtNum(production.totals.net_lines ?? production.totals.netLines ?? 0)"
          />
          <MetricCard label="涉及文件" :value="fmtNum(production.totals.files ?? 0)" />
          <MetricCard
            label="失败率"
            :value="fmtPercent(production.totals.fail_rate ?? production.totals.failRate ?? 0, 1)"
          />
          <MetricCard
            label="重写率"
            :value="
              fmtPercent(production.totals.rewrite_rate ?? production.totals.rewriteRate ?? 0, 1)
            "
          />
        </div>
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
        <article class="card">
          <header class="card-head">
            <div>
              <h2>用量趋势</h2>
              <p class="muted">最近 30 天，单位 token</p>
            </div>
          </header>
          <ChartCanvas
            type="bar"
            :data="trendData"
            :options="trendOptions"
            height="240px"
            aria-label="近 30 天用量趋势"
          />
        </article>
        <article class="card">
          <header class="card-head">
            <div>
              <h2>活跃热力图</h2>
              <p class="muted">近 371 天，颜色越深当日 token 越多</p>
            </div>
          </header>
          <Heatmap v-if="usage.heatmap" :heatmap="usage.heatmap" />
          <EmptyState v-else title="暂无热力图数据" hint="等待数据累积后再来看看" />
        </article>
      </div>

      <div v-if="usage.profileQuotas?.length" class="card">
        <header class="card-head">
          <div>
            <h2>方案 / 额度池配额</h2>
            <p class="muted">同一成员可能同时受方案直连配额与额度池配额约束</p>
          </div>
        </header>
        <div class="grid-3">
          <article
            v-for="quotaRow in usage.profileQuotas"
            :key="quotaRow.suffix ?? quotaRow.name"
            class="profile-quota"
          >
            <div class="row-between">
              <strong>{{ quotaRow.name ?? quotaRow.suffix }}</strong>
              <span class="badge" :class="quotaRow.isPool ? 'info' : 'plain'">{{
                quotaRow.isPool ? '额度池' : (quotaRow.type ?? '方案')
              }}</span>
            </div>
            <QuotaBar :pct="quotaRow.pct" :width="180" />
            <p class="muted">
              {{ fmtCompact(quotaRow.used) }} / {{ fmtCompact(quotaRow.limit) }} · 倍率
              {{ fmtRatio(quotaRow.rate) }}
              <template v-if="quotaRow.inPeak">（高峰）</template>
            </p>
          </article>
        </div>
      </div>

      <div class="grid-2">
        <article class="card">
          <header class="card-head"><h2>今日模型</h2></header>
          <table class="table">
            <thead>
              <tr>
                <th>模型</th>
                <th>请求</th>
                <th>Token</th>
                <th>计权</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="[model, row] in modelRows" :key="model">
                <td class="mono">{{ model }}</td>
                <td>{{ fmtNum(row.requests) }}</td>
                <td>{{ fmtCompact(row.total) }}</td>
                <td>{{ fmtCompact(row.weighted ?? 0) }}</td>
              </tr>
              <tr v-if="modelRows.length === 0">
                <td colspan="4" class="muted">今日暂无请求</td>
              </tr>
            </tbody>
          </table>
        </article>
        <article class="card">
          <header class="card-head"><h2>今日客户端</h2></header>
          <table class="table">
            <thead>
              <tr>
                <th>客户端</th>
                <th>请求</th>
                <th>Token</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="[client, row] in clientRows" :key="client">
                <td>{{ clientLabel(client) }}</td>
                <td>{{ fmtNum(row.requests) }}</td>
                <td>{{ fmtCompact(row.total) }}</td>
              </tr>
              <tr v-if="clientRows.length === 0">
                <td colspan="3" class="muted">今日暂无请求</td>
              </tr>
            </tbody>
          </table>
        </article>
      </div>
    </template>

    <EmptyState v-else title="暂无用量数据" hint="输入有效 Key 或等待首次请求后再查看" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'

import type { MyUsageResponse } from '@/api/types'
import { checkIn, getMyProduction } from '@/api/endpoints'
import { clientLabel, fmtCompact, fmtNum, fmtPercent, fmtPoints, fmtRatio } from '@/utils/format'
import MetricCard from '@/components/ui/MetricCard.vue'
import QuotaBar from '@/components/ui/QuotaBar.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import Heatmap from '../Heatmap.vue'
import { quotaPct } from '../helpers'

const props = defineProps<{ usage?: MyUsageResponse; loading?: boolean }>()
const emit = defineEmits<{ refresh: [] }>()
const queryClient = useQueryClient()

const checkBusy = ref(false)
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')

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

interface CountItem {
  label: string
  value: number
}

const production = computed(() => {
  const raw = (productionQuery.data.value ?? {}) as Record<string, unknown>
  if (raw.available !== true) return null
  const toItems = (value: unknown): CountItem[] => {
    if (Array.isArray(value)) {
      return (value as Record<string, unknown>[]).map((item) => ({
        label: String(item.language ?? item.ext ?? item.tool ?? item.name ?? item.label ?? '—'),
        value: Number(item.lines ?? item.count ?? item.calls ?? item.value ?? 0),
      }))
    }
    if (value && typeof value === 'object') {
      return Object.entries(value as Record<string, unknown>).map(([label, count]) => ({
        label,
        value: Number(count) || 0,
      }))
    }
    return []
  }
  return {
    totals: (raw.totals as Record<string, number>) ?? null,
    languages: toItems(raw.languages),
    tools: toItems(raw.tools ?? raw.fileTools),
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
  scales: { x: { grid: { display: false } }, y: { beginAtZero: true } },
}

async function doCheckin(): Promise<void> {
  checkBusy.value = true
  try {
    const result = await checkIn()
    message.value = `签到成功：+${fmtNum(result.amount)} token${result.pools?.length ? `（${result.pools.join('、')}）` : ''}`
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
.quota-line {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 12px 0 16px;
}
.profile-quota {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface-subtle);
  padding: 12px;
}
.row-between {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}
.checkin-line {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--border);
}
.point-summary {
  margin-bottom: 12px;
}
</style>
