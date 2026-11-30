<script setup lang="ts">
/**
 * 上游额度工作区。
 *
 * 数据全部来自 GET /api/upstream-quota 的真实快照（Go 侧已摊平）：
 * - 站点卡（kind=site，Sub2API / NewAPI）与平台卡（21 个 catalog 平台）分区展示；
 * - 余额 / 代金券 / 配额窗口 / 套餐配额按明细分块，缺字段一律显示「—」，不伪造数值；
 * - 单卡刷新走 POST /refresh {id}，全量刷新走 POST /refresh。
 */
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, reactive, ref } from 'vue'

import { getUpstreamQuota, refreshUpstreamQuota } from '@/api/endpoints'
import type { UpstreamQuotaItem, UpstreamSite } from '@/api/types'
import { usePageVisible } from '@/app/usePageVisible'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { useUiStore } from '@/stores/ui'
import { fmtCompact, fmtNum } from '@/utils/format'
import { ago, bjClock, bjDateStr } from '@/utils/time'

defineProps<{ refreshTick: number }>()

type Led = 'ok' | 'warn' | 'bad' | 'off' | 'plain'
type Tone = 'ok' | 'warn' | 'bad'
type FoldName = 'inactive' | 'manual'

interface QuotaView {
  id: string
  label: string
  pct?: number
  pctText: string
  used?: string
  total?: string
  remaining?: string
  reset?: string
  note?: string
  tone: Tone
  hasBar: boolean
}

interface VoucherView {
  id: string
  label: string
  amount: string
  detail: string
}

interface CardView {
  key: string
  label: string
  subtitle: string
  led: Led
  badges: { text: string; cls: string }[]
  plan?: string
  balance?: { label: string; amount: string; note: string }
  vouchers: VoucherView[]
  planItems: QuotaView[]
  quotaItems: QuotaView[]
  emptyText?: string
  error?: string
  warnings: string[]
  updated?: string
  updatedAbs: string
  cached: boolean
  meta: string
  consoleUrl?: string
  docsUrl?: string
}

const CURRENCY_SIGN: Record<string, string> = {
  CNY: '¥',
  RMB: '¥',
  USD: '$',
  EUR: '€',
  JPY: '¥',
  HKD: 'HK$',
  GBP: '£',
}

const PROVIDER_LABELS: Record<string, string> = {
  sub2api: 'Sub2API',
  newapi: 'NewAPI',
  glm: 'GLM',
  minimax: 'MiniMax',
  moonshot: 'Moonshot',
  deepseek: 'DeepSeek',
  openrouter: 'OpenRouter',
  siliconflow: 'SiliconFlow',
  volcengine: '火山引擎',
  aliyun: '阿里云',
  tencent: '腾讯云',
  xiaomimimo: '小米 MiMo',
  claude: 'Claude',
  claude_sub: 'Claude 订阅',
}

const FOLD_KEY = 'uq.fold.v1'

const ui = useUiStore()
const client = useQueryClient()
const { pageVisible } = usePageVisible()

const refreshing = ref(false)
const busy = reactive<Record<string, boolean>>({})

const fold = reactive<Record<FoldName, boolean>>({ inactive: false, manual: false })
try {
  const saved = JSON.parse(window.localStorage.getItem(FOLD_KEY) ?? '{}') as Record<string, unknown>
  fold.inactive = saved.inactive === true
  fold.manual = saved.manual === true
} catch {
  /* localStorage 不可用时保持默认展开状态 */
}

const query = useQuery({
  queryKey: ['upstream-quota'],
  queryFn: () => getUpstreamQuota(),
  refetchInterval: computed(() => (pageVisible.value ? 60_000 : false)),
})

const data = computed(() => query.data.value)
const enabled = computed(() => data.value?.enabled !== false)
const updatedAt = computed(() => data.value?.generatedAt ?? data.value?.fetchedAt ?? '')
const alertPercent = computed(() => data.value?.alertPercent ?? 0)
const cacheSeconds = computed(() => data.value?.cacheSeconds ?? 0)

const cards = computed<UpstreamSite[]>(() => {
  const snapshot = data.value
  if (!snapshot) return []
  const byKey = new Map<string, UpstreamSite>()
  for (const card of [...(snapshot.sites ?? []), ...Object.values(snapshot.providers ?? {})]) {
    if (!card?.key) continue
    byKey.set(card.key, card)
  }
  return [...byKey.values()]
})

const summary = computed(() => {
  const provided = data.value?.summary
  if (provided) return provided
  // 仅在前端直接拿到未适配的旧响应时兜底；口径与 Go summarize 一致。
  let total = 0
  let configured = 0
  let ok = 0
  let failed = 0
  let alerts = 0
  let unconfigured = 0
  for (const card of cards.value) {
    total += 1
    if (card.manualOnly) continue
    if (card.configured === false) {
      unconfigured += 1
      continue
    }
    configured += 1
    if (card.status === 'ok' || (card.status === undefined && !card.error)) ok += 1
    else failed += 1
    if (card.alert) alerts += 1
  }
  return { total, configured, ok, failed, alerts, unconfigured, alertPercent: alertPercent.value }
})

function isNum(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function pctText(value: number): string {
  if (Number.isInteger(value)) return `${value}%`
  return `${value < 1 ? value.toFixed(2) : value.toFixed(1)}%`
}

function moneyText(value: number, unit?: string, currency?: string): string {
  const code = (currency || unit || '').toUpperCase()
  const sign = CURRENCY_SIGN[code] ?? ''
  const abs = Math.abs(value)
  const text =
    abs >= 1000
      ? value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : value.toFixed(2)
  return `${sign}${text}`
}

/** 金额 / Token / 百分比 / 次数 统一成带单位文本；单位未知时按金额显示。 */
function qty(value: number, unit?: string, currency?: string): string {
  const u = (unit ?? '').trim()
  if (u === '%') return pctText(value)
  if (u && CURRENCY_SIGN[u.toUpperCase()]) return moneyText(value, unit, currency)
  if (!u) return moneyText(value, unit, currency)
  if (u === 'tokens') return fmtCompact(value)
  return `${fmtCompact(value)} ${u}`
}

function qtyOrUndef(value: number | null | undefined, unit?: string, currency?: string) {
  return isNum(value) ? qty(value, unit, currency) : undefined
}

function until(iso?: string): string | undefined {
  if (!iso) return undefined
  const time = new Date(iso).getTime()
  if (!Number.isFinite(time)) return undefined
  const diff = time - Date.now()
  if (diff <= 0) return '已到期'
  const minutes = Math.round(diff / 60_000)
  if (minutes < 60) return `${Math.max(1, minutes)} 分钟后重置`
  const hours = diff / 3_600_000
  if (hours < 48) return `${Math.round(hours)} 小时后重置`
  return `${Math.round(hours / 24)} 天后重置`
}

function toneOf(pct: number | undefined): Tone {
  if (pct === undefined) return 'ok'
  // 与 Go 的 flatten 口径一致：阈值 <=0 视为默认 20%。
  const threshold = alertPercent.value > 0 ? alertPercent.value : 20
  if (pct >= threshold) return 'bad'
  if (pct >= Math.max(0, threshold - 15)) return 'warn'
  return 'ok'
}

function percentOfItem(item: UpstreamQuotaItem): number | undefined {
  if (isNum(item.percent)) return item.percent
  if (isNum(item.used) && isNum(item.total) && item.total > 0) {
    return (item.used / item.total) * 100
  }
  return undefined
}

function ledOf(site: UpstreamSite): Led {
  if (site.manualOnly) return 'plain'
  if (site.enabled === false) return 'off'
  if (site.error || site.status === 'error') return 'bad'
  if (site.alert || site.stale || site.status === 'warn') return 'warn'
  if (site.status === 'ok') return 'ok'
  return 'plain'
}

function badgesOf(site: UpstreamSite): { text: string; cls: string }[] {
  const out: { text: string; cls: string }[] = []
  if (site.manualOnly) out.push({ text: '仅控制台', cls: 'badge-plain' })
  if (site.enabled === false) out.push({ text: '已关闭', cls: 'badge-plain' })
  else if (site.configured === false) out.push({ text: '未配置', cls: 'badge-plain' })
  if (site.alert) out.push({ text: '额度告警', cls: 'badge-bad' })
  if (site.error) out.push({ text: '查询失败', cls: 'badge-bad' })
  if (site.stale) out.push({ text: '旧数据', cls: 'badge-warn' })
  if (site.experimental) out.push({ text: '实验性', cls: 'badge-info' })
  if (site.fromCache && !site.stale && !site.error) out.push({ text: '缓存', cls: 'badge-plain' })
  return out
}

function providerName(id: string): string {
  return PROVIDER_LABELS[id] ?? id
}

function quotaView(item: UpstreamQuotaItem): QuotaView {
  const pct = percentOfItem(item)
  const unit = item.unit
  return {
    id: item.id || item.label,
    label: item.label,
    pct,
    pctText: pct === undefined ? '—' : pctText(pct),
    used: qtyOrUndef(item.used, unit),
    total: qtyOrUndef(item.total, unit),
    remaining: qtyOrUndef(item.remaining, unit),
    reset: until(item.resetsAt),
    note: item.note,
    tone: toneOf(pct),
    hasBar: pct !== undefined,
  }
}

function buildCard(site: UpstreamSite): CardView {
  const items = site.items ?? []
  const balances = items.filter((item) => item.kind === 'balance' && !item.voucher)
  const vouchers = items.filter((item) => item.voucher)
  const quotas = items.filter((item) => !item.voucher && item.kind !== 'balance')

  const primary = balances[0]
  let balance: CardView['balance']
  if (primary) {
    const value = primary.remaining ?? primary.total ?? primary.used
    if (isNum(value)) {
      const noteBits = [
        isNum(primary.total)
          ? `总额 ${qty(primary.total, primary.unit ?? site.unit, site.currency)}`
          : '',
        isNum(primary.used)
          ? `已用 ${qty(primary.used, primary.unit ?? site.unit, site.currency)}`
          : '',
      ].filter(Boolean)
      balance = {
        label: primary.label || '余额',
        amount: qty(value, primary.unit ?? site.unit, site.currency),
        note: noteBits.join(' · '),
      }
    }
  } else if (!items.length && isNum(site.remaining)) {
    // 没有明细时退回后端摊平后的主数字（不推断、不补齐缺失字段）。
    balance = {
      label: site.plan ? '套餐剩余' : '余额',
      amount: qty(site.remaining, site.unit, site.currency),
      note: isNum(site.total) ? `总额 ${qty(site.total, site.unit, site.currency)}` : '',
    }
  }

  const voucherViews: VoucherView[] = vouchers.map((item) => {
    const value = item.remaining ?? item.total ?? item.used
    const bits = [
      isNum(item.total) ? `面额 ${qty(item.total, item.unit, site.currency)}` : '',
      isNum(item.used) ? `已用 ${qty(item.used, item.unit, site.currency)}` : '',
      item.resetsAt ? `${bjDateStr(item.resetsAt)} 到期` : '',
    ].filter(Boolean)
    return {
      id: item.id || item.label,
      label: item.label || '代金券',
      amount: isNum(value) ? qty(value, item.unit, site.currency) : '—',
      detail: bits.join(' · '),
    }
  })

  const planItems = quotas.filter((item) => item.plan).map(quotaView)
  const plainQuota = quotas.filter((item) => !item.plan).map(quotaView)

  // 只有站点级数字（没有明细）时补一条进度条，避免卡片空着。
  if (!plainQuota.length && !planItems.length && !items.length) {
    const pct = isNum(site.percent)
      ? site.percent
      : isNum(site.used) && isNum(site.total) && site.total > 0
        ? (site.used / site.total) * 100
        : undefined
    if (pct !== undefined) {
      plainQuota.push({
        id: `${site.key}-quota`,
        label: site.plan || '额度占比',
        pct,
        pctText: pctText(pct),
        used: qtyOrUndef(site.used, site.unit, site.currency),
        total: qtyOrUndef(site.total, site.unit, site.currency),
        remaining: qtyOrUndef(site.remaining, site.unit, site.currency),
        reset: until(site.resetsAt),
        tone: toneOf(pct),
        hasBar: true,
      })
    }
  }

  let emptyText: string | undefined
  if (!balance && !voucherViews.length && !planItems.length && !plainQuota.length) {
    if (site.manualOnly) emptyText = '仅控制台可见，没有可查询的 API。'
    else if (site.configured === false) emptyText = '未配置凭据，前往「设置 → 上游额度」完成配置。'
    else if (site.enabled === false) emptyText = '已在设置中关闭该平台。'
    else if (site.error) emptyText = undefined
    else if (site.note) emptyText = site.note
    else emptyText = '上游没有返回可识别的额度字段。'
  }

  const metaBits = [site.source, site.credLabel, site.maskedKey].filter(Boolean)
  const updated = site.updatedAt ?? site.lastCheckedAt

  return {
    key: site.key,
    label: site.label,
    subtitle:
      site.kind === 'site'
        ? `${providerName(site.provider)} · 站点 ${site.siteKey || site.key}`
        : `${providerName(site.provider)} · ${site.key}`,
    led: ledOf(site),
    badges: badgesOf(site),
    plan: site.plan || undefined,
    balance,
    vouchers: voucherViews,
    planItems,
    quotaItems: plainQuota,
    emptyText,
    error: site.error || undefined,
    warnings: site.warnings ?? [],
    updated: updated ? ago(updated) : undefined,
    updatedAbs: updated ? bjClock(updated) : '',
    cached: Boolean(site.fromCache || site.stale),
    meta: metaBits.join(' · '),
    consoleUrl: site.consoleUrl,
    docsUrl: site.docsUrl,
  }
}

/** 有数据可展示的卡（已配置且启用；manualOnly 不算）。 */
function isActive(site: UpstreamSite): boolean {
  if (site.manualOnly) return false
  if (site.enabled === false) return false
  if (site.configured === false) return false
  if (site.configured === undefined) {
    return site.status === 'ok' || site.status === 'warn' || site.status === 'error'
  }
  return true
}

const severity: Record<Led, number> = { bad: 0, warn: 1, ok: 2, off: 3, plain: 4 }

function sortCards(list: CardView[]): CardView[] {
  return [...list].sort((a, b) => {
    const diff = severity[a.led] - severity[b.led]
    if (diff !== 0) return diff
    return a.label.localeCompare(b.label, 'zh-CN')
  })
}

const siteViews = computed(() =>
  sortCards(
    cards.value
      .filter((site) => site.kind === 'site' && isActive(site))
      .map((site) => buildCard(site)),
  ),
)
const planViews = computed(() =>
  sortCards(
    cards.value
      .filter((site) => site.kind !== 'site' && isActive(site) && site.bucket === 'plan')
      .map((site) => buildCard(site)),
  ),
)
const balanceViews = computed(() =>
  sortCards(
    cards.value
      .filter((site) => site.kind !== 'site' && isActive(site) && site.bucket !== 'plan')
      .map((site) => buildCard(site)),
  ),
)
const manualViews = computed(() =>
  sortCards(
    cards.value
      .filter((site) => site.kind !== 'site' && site.manualOnly)
      .map((site) => buildCard(site)),
  ),
)
const inactiveViews = computed(() =>
  sortCards(
    cards.value
      .filter((site) => !site.manualOnly && !isActive(site))
      .map((site) => buildCard(site)),
  ),
)

const sections = computed(() =>
  [
    {
      key: 'sites',
      title: '站点额度',
      hint: 'Sub2API / NewAPI 站点（kind=site），每个站点一张卡',
      cards: siteViews.value,
    },
    {
      key: 'plan',
      title: '套餐额度',
      hint: '订阅 / Coding Plan 的配额窗口',
      cards: planViews.value,
    },
    {
      key: 'balance',
      title: '账户余额',
      hint: '按量计费账户余额与代金券',
      cards: balanceViews.value,
    },
  ].filter((section) => section.cards.length > 0),
)

const hasAnyCard = computed(
  () => siteViews.value.length + planViews.value.length + balanceViews.value.length > 0,
)

function barWidth(pct: number | undefined): string {
  if (pct === undefined) return '0%'
  return `${Math.max(0, Math.min(100, pct))}%`
}

function toggleFold(name: FoldName): void {
  fold[name] = !fold[name]
  try {
    window.localStorage.setItem(FOLD_KEY, JSON.stringify({ ...fold }))
  } catch {
    /* 忽略写入失败 */
  }
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error ?? '未知错误')
}

async function refreshAll(): Promise<void> {
  if (refreshing.value) return
  refreshing.value = true
  try {
    await refreshUpstreamQuota()
    await client.invalidateQueries({ queryKey: ['upstream-quota'] })
    await query.refetch()
    ui.toast('已刷新上游额度')
  } catch (error) {
    ui.toast(errorText(error), 'error')
  } finally {
    refreshing.value = false
  }
}

async function refreshOne(key: string): Promise<void> {
  if (busy[key]) return
  busy[key] = true
  try {
    await refreshUpstreamQuota(key)
    await query.refetch()
    ui.toast('已刷新该卡片')
  } catch (error) {
    ui.toast(errorText(error), 'error')
  } finally {
    busy[key] = false
  }
}
</script>

<template>
  <div class="stack ws">
    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">上游额度</h2>
          <p class="card-hint">
            各上游平台与中转站的余额 / 套餐窗口巡检结果
            <template v-if="updatedAt">
              · 更新于 {{ bjClock(updatedAt) }}（{{ ago(updatedAt) }}）
            </template>
            <template v-if="alertPercent > 0"> · 告警阈值 {{ alertPercent }}%</template>
          </p>
        </div>
        <div class="card-tools">
          <router-link class="btn btn-ghost btn-sm" to="/settings/upstream">高级配置</router-link>
          <button class="btn btn-sm" type="button" :disabled="refreshing" @click="refreshAll">
            {{ refreshing ? '刷新中…' : '刷新全部' }}
          </button>
        </div>
      </header>

      <div v-if="query.isPending.value" class="metrics">
        <div v-for="index in 5" :key="index" class="skeleton" style="height: 86px" />
      </div>

      <div v-else-if="query.isError.value" class="notice notice-bad">
        上游额度加载失败：{{ errorText(query.error.value) }}
        <button class="btn btn-sm retry-btn" type="button" @click="query.refetch()">重试</button>
      </div>

      <template v-else>
        <div v-if="!enabled" class="notice notice-warn">
          上游额度巡检已在设置中关闭，下面是上次的静态目录。
          <router-link to="/settings/upstream">去开启 →</router-link>
        </div>

        <section class="metrics">
          <MetricCard
            label="已配置"
            :value="fmtNum(summary.configured)"
            :sub="`共 ${summary.total} 个平台 / 站点`"
          />
          <MetricCard label="正常" :value="fmtNum(summary.ok)" tone="ok" sub="本次查询成功" />
          <MetricCard
            label="异常"
            :value="fmtNum(summary.failed)"
            :tone="summary.failed > 0 ? 'bad' : 'default'"
            sub="查询失败或未响应"
          />
          <MetricCard
            label="告警"
            :value="fmtNum(summary.alerts)"
            :tone="summary.alerts > 0 ? 'warn' : 'default'"
            :sub="`阈值 ${alertPercent}% · 余额不足 / 用量超限`"
          />
          <MetricCard
            label="未配置"
            :value="fmtNum(summary.unconfigured)"
            :sub="summary.unconfigured > 0 ? '前往「设置 → 上游额度」完成配置' : '全部平台均已配置'"
          />
        </section>

        <p v-if="cacheSeconds > 0" class="small muted u-hint">
          服务端缓存 {{ cacheSeconds }} 秒；页面可见时每 60 秒自动拉取一次快照。
        </p>
      </template>
    </section>

    <template v-if="!query.isPending.value && !query.isError.value">
      <section v-for="section in sections" :key="section.key" class="u-section">
        <div class="section-head">
          <div>
            <h3 class="section-title">{{ section.title }}</h3>
            <p class="card-hint">{{ section.hint }}</p>
          </div>
          <span class="badge badge-plain">{{ section.cards.length }}</span>
        </div>

        <div class="u-grid">
          <article v-for="card in section.cards" :key="card.key" class="u-card">
            <header class="u-card-head">
              <span class="dot" :class="card.led" />
              <div class="u-card-heading">
                <div class="u-card-title">{{ card.label }}</div>
                <div class="u-card-sub">{{ card.subtitle }}</div>
              </div>
              <button
                class="btn btn-ghost btn-xs"
                type="button"
                :disabled="busy[card.key]"
                :title="`刷新 ${card.label}`"
                @click="refreshOne(card.key)"
              >
                {{ busy[card.key] ? '…' : '刷新' }}
              </button>
            </header>

            <div v-if="card.badges.length" class="u-badges">
              <span v-for="badge in card.badges" :key="badge.text" class="badge" :class="badge.cls">
                {{ badge.text }}
              </span>
            </div>

            <div v-if="card.plan" class="u-plan">套餐 {{ card.plan }}</div>

            <div v-if="card.balance" class="u-balance">
              <div class="metric-label">{{ card.balance.label }}</div>
              <div class="u-amount">{{ card.balance.amount }}</div>
              <div v-if="card.balance.note" class="small muted">{{ card.balance.note }}</div>
            </div>

            <div v-if="card.vouchers.length" class="u-vouchers">
              <div v-for="voucher in card.vouchers" :key="voucher.id" class="u-voucher">
                <div class="row-between">
                  <span class="small">{{ voucher.label }}</span>
                  <span class="mono-sm">{{ voucher.amount }}</span>
                </div>
                <div v-if="voucher.detail" class="u-meta">{{ voucher.detail }}</div>
              </div>
            </div>

            <div v-if="card.planItems.length" class="u-plan-block">
              <div class="u-block-title">套餐配额</div>
              <div v-for="item in card.planItems" :key="item.id" class="u-quota">
                <div class="row-between small">
                  <span class="u-quota-label" :title="item.label">{{ item.label }}</span>
                  <span class="mono-sm">{{ item.pctText }}</span>
                </div>
                <span v-if="item.hasBar" class="quota-track u-track">
                  <span
                    class="quota-fill"
                    :class="item.tone"
                    :style="{ width: barWidth(item.pct) }"
                  />
                </span>
                <div class="u-meta">
                  <span v-if="item.remaining">剩 {{ item.remaining }}</span>
                  <span v-if="item.used">已用 {{ item.used }}</span>
                  <span v-if="item.reset">{{ item.reset }}</span>
                  <span v-if="item.note">{{ item.note }}</span>
                </div>
              </div>
            </div>

            <div v-if="card.quotaItems.length" class="u-quotas">
              <div v-for="item in card.quotaItems" :key="item.id" class="u-quota">
                <div class="row-between small">
                  <span class="u-quota-label" :title="item.label">{{ item.label }}</span>
                  <span class="mono-sm">{{ item.pctText }}</span>
                </div>
                <span v-if="item.hasBar" class="quota-track u-track">
                  <span
                    class="quota-fill"
                    :class="item.tone"
                    :style="{ width: barWidth(item.pct) }"
                  />
                </span>
                <div class="u-meta">
                  <span v-if="item.remaining">剩 {{ item.remaining }}</span>
                  <span v-if="item.used">已用 {{ item.used }}</span>
                  <span v-if="item.total">总额 {{ item.total }}</span>
                  <span v-if="item.reset">{{ item.reset }}</span>
                  <span v-if="item.note">{{ item.note }}</span>
                </div>
              </div>
            </div>

            <p v-if="card.emptyText" class="small muted u-empty">{{ card.emptyText }}</p>
            <p v-if="card.error" class="u-error" :title="card.error">{{ card.error }}</p>
            <p v-for="warning in card.warnings" :key="warning" class="u-warning">{{ warning }}</p>

            <footer class="u-card-foot">
              <span v-if="card.updated" :title="card.updatedAbs">
                {{ card.cached ? '缓存' : '更新' }} {{ card.updated }}
              </span>
              <span v-if="card.meta" class="u-meta">{{ card.meta }}</span>
              <span class="grow" />
              <a v-if="card.consoleUrl" :href="card.consoleUrl" target="_blank" rel="noreferrer">
                控制台 ↗
              </a>
              <a v-if="card.docsUrl" :href="card.docsUrl" target="_blank" rel="noreferrer"
                >文档 ↗</a
              >
            </footer>
          </article>
        </div>
      </section>

      <EmptyState
        v-if="!hasAnyCard && !inactiveViews.length && !manualViews.length"
        text="暂无上游站点"
        hint="前往「设置 → 上游额度」启用平台并配置凭据后，这里会显示余额与配额快照。"
      />

      <section v-if="inactiveViews.length" class="u-fold">
        <button
          class="u-fold-head"
          type="button"
          :aria-expanded="fold.inactive"
          @click="toggleFold('inactive')"
        >
          <span>{{ fold.inactive ? '收起' : '展开' }} · 未配置 / 已关闭</span>
          <span class="badge badge-plain">{{ inactiveViews.length }}</span>
        </button>
        <div v-if="fold.inactive" class="u-fold-body">
          <div v-for="card in inactiveViews" :key="card.key" class="u-row">
            <span class="dot" :class="card.led" />
            <span class="u-row-label">{{ card.label }}</span>
            <span v-for="badge in card.badges" :key="badge.text" class="badge" :class="badge.cls">
              {{ badge.text }}
            </span>
            <span class="u-row-note" :title="card.error || card.emptyText">
              {{ card.error || card.emptyText }}
            </span>
            <button
              class="btn btn-ghost btn-xs"
              type="button"
              :disabled="busy[card.key]"
              @click="refreshOne(card.key)"
            >
              {{ busy[card.key] ? '…' : '查询' }}
            </button>
          </div>
        </div>
      </section>

      <section v-if="manualViews.length" class="u-fold">
        <button
          class="u-fold-head"
          type="button"
          :aria-expanded="fold.manual"
          @click="toggleFold('manual')"
        >
          <span>{{ fold.manual ? '收起' : '展开' }} · 仅控制台</span>
          <span class="badge badge-plain">{{ manualViews.length }}</span>
        </button>
        <div v-if="fold.manual" class="u-fold-body">
          <div v-for="card in manualViews" :key="card.key" class="u-row">
            <span class="dot" :class="card.led" />
            <span class="u-row-label">{{ card.label }}</span>
            <span class="u-row-note">{{ card.emptyText }}</span>
            <button
              class="btn btn-ghost btn-xs"
              type="button"
              disabled
              title="本机控制台令牌登录未迁移（console-login 返回 501）"
            >
              控制台登录（未迁移）
            </button>
            <a v-if="card.consoleUrl" :href="card.consoleUrl" target="_blank" rel="noreferrer">
              控制台 ↗
            </a>
          </div>
        </div>
      </section>

      <p v-if="data?.note" class="small muted u-note">{{ data.note }}</p>
    </template>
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

.retry-btn {
  margin-left: 8px;
}

.u-hint {
  margin: 12px 0 0;
}

.section-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px;
  margin: 0 0 10px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
}

.section-title {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
}

.section-head .card-hint {
  margin: 2px 0 0;
}

.u-card-heading {
  flex: 1;
  min-width: 0;
}

.u-kpi {
  margin-bottom: 10px;
}

.dot.off {
  background: var(--border-strong);
}

.u-hint {
  margin: 0 0 12px;
  color: var(--dim2);
  font-size: 11.5px;
}

.u-bad-text {
  color: var(--red);
}

.u-section {
  margin-top: 16px;
}

.u-section-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--border);
}

.u-section-head h3 {
  margin: 0;
  font-size: 13.5px;
}

.u-grid {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
}

.u-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 13px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
}

.u-card-head {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.u-card-title {
  overflow: hidden;
  font-size: 13.5px;
  font-weight: 650;
}

.u-card-sub {
  color: var(--dim2);
  font-family: var(--font-mono);
  font-size: 10.5px;
  overflow-wrap: anywhere;
}

.u-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.u-plan {
  color: var(--dim);
  font-size: 11.5px;
}

.u-balance {
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
}

.u-amount {
  font-size: 20px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
}

.u-vouchers {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.u-voucher {
  padding: 7px 9px;
  border: 1px dashed var(--amber);
  border-radius: var(--radius-sm);
  background: var(--amber-soft);
}

.u-plan-block {
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--accent-soft);
}

.u-block-title {
  margin-bottom: 4px;
  color: var(--accent);
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0.03em;
}

.u-quotas {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.u-quota {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.u-quota-label {
  overflow: hidden;
  color: var(--dim);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.u-track {
  display: block;
  width: 100%;
}

.u-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  color: var(--dim2);
  font-family: var(--font-mono);
  font-size: 10.5px;
}

.u-empty {
  margin: 0;
}

.u-error {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  color: var(--red);
  font-size: 11.5px;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.u-warning {
  margin: 0;
  color: var(--amber);
  font-size: 11.5px;
}

.u-card-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: auto;
  padding-top: 6px;
  border-top: 1px solid var(--border);
  color: var(--dim2);
  font-size: 10.5px;
}

.u-card-foot a {
  color: var(--accent);
  text-decoration: none;
}

.u-card-foot a:hover {
  text-decoration: underline;
}

.u-fold {
  margin-top: 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-subtle);
}

.u-fold-head {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border: 0;
  background: transparent;
  color: var(--text);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
}

.u-fold-head:hover {
  background: var(--surface-hover);
}

.u-fold-body {
  display: flex;
  flex-direction: column;
  padding: 0 12px 10px;
  gap: 6px;
}

.u-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

.u-row-label {
  min-width: 96px;
  font-weight: 600;
}

.u-row-note {
  flex: 1;
  overflow: hidden;
  color: var(--dim2);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.u-note {
  margin: 12px 0 0;
}

@media (max-width: 1024px) {
  .u-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .u-row {
    flex-wrap: wrap;
  }

  .u-row-note {
    flex-basis: 100%;
    white-space: normal;
  }
}
</style>
