<script setup lang="ts">
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, ref } from 'vue'

import { getPointBudgets, getPointUsage, savePointBudget, savePointSettings } from '@/api/endpoints'
import type { BudgetPeriod, PointBudgetUser, PointSettings } from '@/api/types'
import AppDialog from '@/components/ui/AppDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import QuotaBar from '@/components/ui/QuotaBar.vue'
import { useUiStore } from '@/stores/ui'
import { fmtCompact, fmtNum, fmtPoints } from '@/utils/format'
import { todayBJ } from '@/utils/time'

defineProps<{ refreshTick: number }>()

const ui = useUiStore()
const client = useQueryClient()

const query = useQuery({
  queryKey: ['point-budgets'],
  queryFn: getPointBudgets,
  refetchInterval: 60_000,
})

const users = computed(() => query.data.value?.rows ?? [])
const settings = computed(() => query.data.value?.settings)
const unitTokens = computed(() => query.data.value?.unitTokens ?? 10_000)
const keyword = ref('')

/** 启用优先、再按用户名排序（对齐旧版）。 */
const sorted = computed(() =>
  [...users.value].sort((a, b) => {
    const enabledDelta = Number(Boolean(b.budget?.enabled)) - Number(Boolean(a.budget?.enabled))
    return enabledDelta || a.username.localeCompare(b.username, 'zh-Hans-CN')
  }),
)

const visible = computed(() => {
  const text = keyword.value.trim().toLowerCase()
  if (!text) return sorted.value
  return sorted.value.filter(
    (user) => user.username.toLowerCase().includes(text) || user.key.toLowerCase().includes(text),
  )
})

const enabledUsers = computed(() => users.value.filter((user) => user.budget?.enabled))
const totalBudget = computed(() =>
  enabledUsers.value.reduce((sum, user) => sum + (user.budget?.budgetPoints ?? 0), 0),
)
const totalRemaining = computed(() =>
  enabledUsers.value.reduce((sum, user) => sum + (user.remainingPoints ?? 0), 0),
)
const totalUsed = computed(() =>
  users.value.reduce((sum, user) => sum + (user.usage?.usedPoints ?? 0), 0),
)
const exhaustedUsers = computed(() => enabledUsers.value.filter((user) => user.exhausted))
const todayUsed = computed(() =>
  users.value.reduce((sum, user) => sum + (todayPoints(user) ?? 0), 0),
)

/**
 * Go 当前 `/api/point-budgets` 不下发 preferred；只有成员端 `/api/my-preferred-profile` 有。
 * 这里不再渲染一列恒为「—」的偏好方案——后端补齐 preferred 后自动出现该列。
 */
const hasPreferred = computed(() =>
  users.value.some((user) => Boolean(user.preferred?.anthropic || user.preferred?.responses)),
)

function periodLabel(period?: BudgetPeriod | string): string {
  switch (period) {
    case 'day':
      return '每日'
    case 'week':
      return '每周'
    case 'month':
      return '每月'
    default:
      return period || '—'
  }
}

function statusOf(user: PointBudgetUser): { label: string; badge: string } {
  if (user.disabled) return { label: '已禁用', badge: 'badge-plain' }
  if (!user.budget?.enabled) return { label: '未启用', badge: 'badge-plain' }
  if (user.exhausted) return { label: '已用尽', badge: 'badge-bad' }
  return { label: '正常', badge: 'badge-ok' }
}

/** 后端真的下发了 usedExact 才用精确值；否则 undefined。 */
function exactUsed(user: PointBudgetUser): number | null {
  const value = user.usage?.usedPointsExact
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function usedText(user: PointBudgetUser): string {
  return fmtPoints(exactUsed(user) ?? user.usage?.usedPoints ?? 0)
}

function usedTitle(user: PointBudgetUser): string {
  return exactUsed(user) === null
    ? '后端未下发精确值（usedExact），按已用点数四舍五入两位展示'
    : '后端下发的精确已用点数'
}

/** 旧版：8 位 + **** + 末 4 位；短 Key 原样展示。 */
function maskKey(key: string): string {
  if (!key) return '—'
  if (key.length <= 12) return key
  return `${key.slice(0, 8)}****${key.slice(-4)}`
}

/** 计权 Token 的悬停说明：金额口径 = 计权 Token ÷ unitTokens × 点数倍率。 */
function weightedTitle(user: PointBudgetUser): string {
  if (user.usedWeighted == null) return '后端未下发 usedWeighted（计权 Token）；仅能展示点数'
  const unit = unitTokens.value
  return `计权 Token ${fmtNum(user.usedWeighted)}${user.limitWeighted != null ? ` / 上限 ${fmtNum(user.limitWeighted)}` : ''}；1 点 = ${fmtNum(unit)} 计权 Token`
}

function todayPoints(user: PointBudgetUser): number | null {
  const value = user.usageBreakdown?.today?.points
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function windowNote(user: PointBudgetUser): string {
  const start = user.windowStart
  if (!start || start === user.periodStart) return ''
  return `本期窗口自 ${start} 起算`
}

// ── 编辑预算 ────────────────────────────────────────────────────────────────
const editing = ref<PointBudgetUser | null>(null)
const form = ref<{
  enabled: boolean
  budgetPoints: number
  period: BudgetPeriod
  startsAt: string
  note: string
  billingFactor: number
}>({
  enabled: true,
  budgetPoints: 0,
  period: 'month',
  startsAt: todayBJ(),
  note: '',
  billingFactor: 1,
})
const saving = ref(false)

function openEdit(user: PointBudgetUser): void {
  editing.value = user
  form.value = {
    enabled: user.budget?.enabled ?? false,
    budgetPoints: user.budget?.budgetPoints ?? 0,
    period: user.budget?.period ?? 'month',
    startsAt: user.budget?.startsAt ?? todayBJ(),
    note: user.budget?.note ?? '',
    billingFactor: user.budget?.billingFactor ?? 1,
  }
}

async function save(): Promise<void> {
  if (!editing.value) return
  if (!Number.isFinite(Number(form.value.budgetPoints)) || Number(form.value.budgetPoints) < 0) {
    ui.toast('预算点数需为非负数', 'error')
    return
  }
  saving.value = true
  try {
    await savePointBudget(editing.value.key, {
      ...form.value,
      budgetPoints: Number(form.value.budgetPoints),
    })
    ui.toast('点数预算已保存')
    editing.value = null
    await client.invalidateQueries({ queryKey: ['point-budgets'] })
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '保存失败', 'error')
  } finally {
    saving.value = false
  }
}

// ── 点设置 ──────────────────────────────────────────────────────────────────
const settingsOpen = ref(false)
const settingsForm = ref<PointSettings>({
  defaultPeriod: 'month',
  allowSelfSelect: true,
  cacheReadFactor: 0.1,
  cacheWriteFactor: 0.01,
})

function openSettings(): void {
  const current = settings.value
  if (current) {
    settingsForm.value = {
      defaultPeriod: current.defaultPeriod ?? 'month',
      allowSelfSelect: current.allowSelfSelect ?? true,
      cacheReadFactor: current.cacheReadFactor ?? 0.1,
      cacheWriteFactor: current.cacheWriteFactor ?? 0.01,
    }
  }
  settingsOpen.value = true
}

async function saveSettingsForm(): Promise<void> {
  saving.value = true
  try {
    await savePointSettings({ ...settingsForm.value })
    ui.toast('点数设置已保存')
    settingsOpen.value = false
    await client.invalidateQueries({ queryKey: ['point-budgets'] })
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '保存失败', 'error')
  } finally {
    saving.value = false
  }
}

// ── 点用量 ──────────────────────────────────────────────────────────────────
const usageTarget = ref<PointBudgetUser | null>(null)
const usageQuery = useQuery({
  queryKey: computed(() => ['point-usage', usageTarget.value?.key]),
  queryFn: () => getPointUsage({ key: usageTarget.value?.key ?? '' }),
  enabled: computed(() => usageTarget.value !== null),
})
const usageRows = computed(() => usageQuery.data.value?.rows ?? [])
</script>

<template>
  <div class="stack ws">
    <section class="metrics">
      <MetricCard
        label="启用预算成员"
        :value="fmtNum(enabledUsers.length)"
        :sub="`共 ${users.length} 位成员${exhaustedUsers.length ? ` · ${exhaustedUsers.length} 人已用尽` : ''}`"
        :tone="exhaustedUsers.length ? 'warn' : 'default'"
      />
      <MetricCard
        label="合计剩余点数"
        :value="fmtPoints(totalRemaining)"
        sub="启用成员剩余点数之和"
      />
      <MetricCard
        label="合计已用点数"
        :value="fmtPoints(totalUsed)"
        :sub="`本期预算 ${fmtPoints(totalBudget)} 点 · 今日 ${fmtPoints(todayUsed)} 点`"
      />
      <MetricCard label="今日消耗" :value="fmtPoints(todayUsed)" sub="北京时间今日点数消耗" />
      <MetricCard
        label="全局点设置"
        :value="periodLabel(settings?.defaultPeriod ?? 'month')"
        :sub="`缓存读 ${settings?.cacheReadFactor ?? 0.1} / 写 ${settings?.cacheWriteFactor ?? 0.01} · 1 点 = ${fmtNum(unitTokens)} Token`"
      />
      <MetricCard
        label="已用尽成员"
        :value="fmtNum(exhaustedUsers.length)"
        :tone="exhaustedUsers.length ? 'bad' : 'ok'"
        sub="预算耗尽、请求将被拒绝"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">点数余额</h2>
          <p class="card-hint">
            点数预算按周期重置；「本期已用」优先使用后端精确值，未下发时按已用点数四舍五入两位展示
          </p>
        </div>
        <div class="card-tools">
          <span class="badge badge-ok">{{ enabledUsers.length }} 人启用</span>
          <span class="badge badge-plain">合计剩余 {{ fmtPoints(totalRemaining) }} 点</span>
          <span v-if="exhaustedUsers.length" class="badge badge-bad">
            {{ exhaustedUsers.length }} 人已用尽
          </span>
          <input v-model="keyword" class="input search-input" placeholder="搜索用户名 / Key" />
          <button class="btn btn-sm" type="button" @click="openSettings">全局设置</button>
          <button class="btn btn-sm" type="button" @click="query.refetch()">刷新</button>
        </div>
      </header>

      <div v-if="query.isPending.value" class="skeleton" style="height: 160px" />
      <div v-else-if="query.isError.value" class="notice notice-bad">
        点数数据加载失败，请稍后重试。
      </div>
      <template v-else-if="visible.length">
        <div class="table-wrap">
          <table class="table points-table">
            <thead>
              <tr>
                <th>成员</th>
                <th>虚拟 Key</th>
                <th>状态</th>
                <th>周期</th>
                <th class="num">预算点数</th>
                <th class="num">计权 Token</th>
                <th class="num">本期已用</th>
                <th class="num">剩余</th>
                <th>使用率</th>
                <th>本期</th>
                <th v-if="hasPreferred">偏好方案</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <tr v-for="user in visible" :key="user.key">
                <td>
                  <div class="member-cell">
                    <strong>{{ user.username }}</strong>
                    <span v-if="user.disabled" class="badge badge-plain">已禁用</span>
                  </div>
                  <span v-if="user.budget?.note" class="small muted">{{ user.budget.note }}</span>
                </td>
                <td>
                  <span class="mono-xs muted" :title="user.key">{{ maskKey(user.key) }}</span>
                </td>
                <td>
                  <span class="badge" :class="statusOf(user).badge">{{
                    statusOf(user).label
                  }}</span>
                </td>
                <td class="small">{{ periodLabel(user.budget?.period) }}</td>
                <td class="num mono-sm">
                  <template v-if="user.budget?.enabled">
                    {{ fmtPoints(user.budget.budgetPoints) }}
                    <div v-if="(user.grantPoints ?? 0) > 0" class="mono-xs muted">
                      发放 +{{ fmtPoints(user.grantPoints) }}
                    </div>
                    <div
                      v-else-if="
                        user.limitPoints != null && user.limitPoints !== user.budget.budgetPoints
                      "
                      class="mono-xs muted"
                    >
                      上限 {{ fmtPoints(user.limitPoints) }}
                    </div>
                  </template>
                  <template v-else>
                    <span class="muted">未启用</span>
                    <div v-if="(user.grantPoints ?? 0) > 0" class="mono-xs muted">
                      发放 +{{ fmtPoints(user.grantPoints) }}
                    </div>
                  </template>
                </td>
                <td class="num mono-sm" :title="weightedTitle(user)">
                  <template v-if="user.usedWeighted != null">
                    {{ fmtCompact(user.usedWeighted) }}
                    <div v-if="user.limitWeighted != null" class="mono-xs muted">
                      / {{ fmtCompact(user.limitWeighted) }}
                    </div>
                  </template>
                  <span
                    v-else
                    class="muted"
                    title="后端未下发 usedWeighted；计权 Token 按 billing_weighted_tokens 累计"
                  >
                    —
                  </span>
                </td>
                <td class="num mono-sm" :title="usedTitle(user)">{{ usedText(user) }}</td>
                <td class="num mono-sm">{{ fmtPoints(user.remainingPoints ?? 0) }}</td>
                <td class="usage-cell">
                  <QuotaBar
                    :pct="user.pct ?? 0"
                    :width="110"
                    :detail="`已用 ${usedText(user)} / ${fmtPoints(user.budget?.budgetPoints ?? user.limitPoints ?? 0)} 点`"
                  />
                </td>
                <td class="small muted nowrap" :title="windowNote(user)">
                  {{ user.periodStart ?? '—' }} ~ {{ user.periodEnd ?? '—' }}
                  <div v-if="todayPoints(user) != null" class="mono-xs">
                    今日 {{ fmtPoints(todayPoints(user)) }} 点
                  </div>
                </td>
                <td v-if="hasPreferred" class="small">
                  <span class="badge badge-plain">{{ user.preferred?.anthropic ?? '—' }}</span>
                  <span class="badge badge-plain">{{ user.preferred?.responses ?? '—' }}</span>
                </td>
                <td>
                  <div class="table-actions">
                    <button class="btn btn-xs" type="button" @click="openEdit(user)">编辑</button>
                    <button class="btn btn-xs" type="button" @click="usageTarget = user">
                      点用量
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="small muted table-note">
          计权 Token = 输入 + 输出 + 缓存读 × 读系数 + 缓存写 × 写系数；点数 = 计权 Token ÷
          {{ fmtNum(unitTokens) }} × 点数倍率 × 用户系数 × 方案系数。后端未下发计权值时显示「—」。
        </p>
        <p v-if="!hasPreferred" class="small muted table-note">
          偏好方案：Go <code>/api/point-budgets</code> 未下发
          <code>preferred</code> 字段；成员偏好仅在成员端
          <code>/api/my-preferred-profile</code> 提供，管理面暂不可见，故不单独占列。
        </p>
      </template>
      <EmptyState
        v-else-if="users.length === 0"
        text="暂无点数预算成员"
        hint="在「设置 → 点数预算」中为成员开启点数预算后，这里会显示余额与使用率。"
      />
      <EmptyState
        v-else
        text="没有匹配的成员"
        hint="清除搜索关键字，或先在「设置 → 点数预算」中启用成员预算。"
      />
    </section>

    <AppDialog :open="editing !== null" title="编辑点数预算" width="560px" @close="editing = null">
      <div v-if="editing" class="stack">
        <p class="small muted">
          {{ editing.username }} · <span class="mono-sm">{{ maskKey(editing.key) }}</span>
        </p>
        <label class="field">
          <span>启用</span>
          <label class="check-line">
            <input v-model="form.enabled" type="checkbox" /><span>启用点数预算</span>
          </label>
        </label>
        <div class="grid-2">
          <label class="field">
            <span>预算点数</span>
            <input
              v-model.number="form.budgetPoints"
              class="input"
              type="number"
              min="0"
              step="100"
            />
          </label>
          <label class="field">
            <span>周期</span>
            <select v-model="form.period" class="select">
              <option value="day">每日</option>
              <option value="week">每周</option>
              <option value="month">每月</option>
            </select>
          </label>
          <label class="field">
            <span>起始日期</span>
            <input v-model="form.startsAt" class="input" type="date" />
          </label>
          <label class="field">
            <span>计费系数</span>
            <input
              v-model.number="form.billingFactor"
              class="input"
              type="number"
              min="0"
              step="0.1"
            />
          </label>
        </div>
        <label class="field">
          <span>备注</span>
          <input v-model="form.note" class="input" maxlength="100" placeholder="可选" />
        </label>
      </div>
      <template #footer>
        <div class="row-between">
          <span class="small muted">保存后立即生效，按周期自动重置。</span>
          <div class="dialog-actions">
            <button class="btn btn-sm" type="button" @click="editing = null">取消</button>
            <button class="btn btn-sm btn-primary" type="button" :disabled="saving" @click="save">
              保存
            </button>
          </div>
        </div>
      </template>
    </AppDialog>

    <AppDialog
      :open="settingsOpen"
      title="全局点数设置"
      width="560px"
      @close="settingsOpen = false"
    >
      <div class="stack">
        <label class="field">
          <span>默认周期</span>
          <select v-model="settingsForm.defaultPeriod" class="select">
            <option value="day">每日</option>
            <option value="week">每周</option>
            <option value="month">每月</option>
          </select>
        </label>
        <label class="check-line">
          <input v-model="settingsForm.allowSelfSelect" type="checkbox" /><span
            >允许成员自选偏好方案</span
          >
        </label>
        <div class="grid-2">
          <label class="field">
            <span>缓存读系数</span>
            <input
              v-model.number="settingsForm.cacheReadFactor"
              class="input"
              type="number"
              min="0"
              max="1"
              step="0.01"
            />
          </label>
          <label class="field">
            <span>缓存写系数</span>
            <input
              v-model.number="settingsForm.cacheWriteFactor"
              class="input"
              type="number"
              min="0"
              max="1"
              step="0.01"
            />
          </label>
        </div>
        <p class="small muted">
          点数公式：bill = (新鲜输入 + 缓存读 × 读系数 + 缓存写 × 写系数 + 输出) × 点数倍率 ×
          用户系数 × 方案系数。
        </p>
      </div>
      <template #footer>
        <div class="row-between">
          <span />
          <div class="dialog-actions">
            <button class="btn btn-sm" type="button" @click="settingsOpen = false">取消</button>
            <button
              class="btn btn-sm btn-primary"
              type="button"
              :disabled="saving"
              @click="saveSettingsForm"
            >
              保存
            </button>
          </div>
        </div>
      </template>
    </AppDialog>

    <AppDialog
      :open="usageTarget !== null"
      title="成员点用量"
      width="760px"
      @close="usageTarget = null"
    >
      <div class="stack">
        <p class="small muted">
          {{ usageTarget?.username }} · 本期已用 {{ usageTarget ? usedText(usageTarget) : '0' }} 点
          · 剩余 {{ fmtPoints(usageTarget?.remainingPoints ?? 0) }} 点
        </p>
        <div v-if="usageQuery.isPending.value" class="skeleton" style="height: 120px" />
        <div v-else-if="usageQuery.isError.value" class="notice notice-bad">点用量加载失败</div>
        <div v-else-if="usageRows.length" class="table-wrap table-scroll">
          <table class="table">
            <thead>
              <tr>
                <th>周期起点</th>
                <th>粒度</th>
                <th class="num">点数</th>
                <th class="num">计费 Token</th>
                <th class="num">请求数</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, index) in usageRows" :key="index">
                <td class="small">{{ row.bucketStart }}</td>
                <td class="small">{{ row.granularity }}</td>
                <td class="num mono-sm">{{ fmtNum(row.points ?? 0) }}</td>
                <td class="num mono-sm">{{ fmtNum(row.billingWeightedTokens ?? 0) }}</td>
                <td class="num mono-sm">{{ fmtNum(row.requests ?? 0) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <EmptyState
          v-else
          text="暂无点用量记录"
          hint="该成员在当前周期还没有计费请求，或周期起点尚未到达。"
        />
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

.search-input {
  width: 200px;
}

.member-cell {
  display: flex;
  align-items: center;
  gap: 6px;
}

.mono-xs {
  font-family: var(--font-mono);
  font-size: 11px;
}

.points-table {
  min-width: 1100px;
}

.points-table th,
.points-table td {
  padding-right: 6px;
  padding-left: 6px;
}

.points-table th:first-child,
.points-table td:first-child {
  padding-left: 10px;
}

.points-table th:last-child,
.points-table td:last-child {
  padding-right: 10px;
}

.points-table td:nth-child(2),
.points-table td:nth-child(9) {
  white-space: nowrap;
}

.usage-cell {
  min-width: 120px;
}

.table-actions {
  display: flex;
  gap: 4px;
  white-space: nowrap;
}

.table-note {
  margin: 10px 0 0;
}

.dialog-actions {
  display: flex;
  gap: 8px;
}

@media (max-width: 1024px) {
  .search-input {
    width: 100%;
  }
}
</style>
