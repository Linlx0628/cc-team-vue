<script setup lang="ts">
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, ref } from 'vue'

import { getPointBudgets, getPointUsage, savePointBudget, savePointSettings } from '@/api/endpoints'
import type { BudgetPeriod, PointBudgetUser, PointSettings } from '@/api/types'
import AppDialog from '@/components/ui/AppDialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import QuotaBar from '@/components/ui/QuotaBar.vue'
import { useUiStore } from '@/stores/ui'
import { fmtNum, fmtPoints } from '@/utils/format'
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
const keyword = ref('')
const visible = computed(() => {
  const text = keyword.value.trim().toLowerCase()
  if (!text) return users.value
  return users.value.filter(
    (user) => user.username.toLowerCase().includes(text) || user.key.toLowerCase().includes(text),
  )
})

const totalBudget = computed(() =>
  users.value.reduce((sum, user) => sum + (user.budget?.enabled ? user.budget.budgetPoints : 0), 0),
)
const totalUsed = computed(() =>
  users.value.reduce((sum, user) => sum + (user.usage?.usedPoints ?? 0), 0),
)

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
  <div class="stack">
    <section class="metrics">
      <article class="metric-card">
        <div class="metric-label">启用预算用户</div>
        <div class="metric-value">{{ users.filter((user) => user.budget?.enabled).length }}</div>
        <div class="metric-sub">共 {{ users.length }} 位用户</div>
      </article>
      <article class="metric-card">
        <div class="metric-label">预算点数合计</div>
        <div class="metric-value">{{ fmtPoints(totalBudget) }}</div>
        <div class="metric-sub">本周期</div>
      </article>
      <article class="metric-card">
        <div class="metric-label">已用点数</div>
        <div class="metric-value">{{ fmtPoints(totalUsed) }}</div>
        <div class="metric-sub">1 点 = 10000 billing tokens</div>
      </article>
      <article class="metric-card">
        <div class="metric-label">全局点设置</div>
        <div class="metric-value small-metric">
          {{ settings?.defaultPeriod ?? 'month' }} · 缓存读 {{ settings?.cacheReadFactor ?? 0.1 }} /
          写 {{ settings?.cacheWriteFactor ?? 0.01 }}
        </div>
        <div class="metric-sub">
          <button class="btn btn-xs" type="button" @click="openSettings">调整</button>
        </div>
      </article>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2>点数余额</h2>
          <p class="card-sub">点数预算按周期重置；成员可在「我的用量」查看自己的点数余额</p>
        </div>
        <div class="row" style="gap: 8px">
          <input
            v-model="keyword"
            class="input"
            placeholder="搜索用户名 / Key"
            style="width: 200px"
          />
          <button class="btn btn-sm" type="button" @click="query.refetch()">刷新</button>
        </div>
      </header>

      <div v-if="query.isPending.value" class="skeleton" style="height: 160px" />
      <div v-else-if="query.isError.value" class="notice bad">点数数据加载失败</div>
      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>用户</th>
              <th>偏好方案</th>
              <th class="num">周期</th>
              <th class="num">已用点数</th>
              <th class="num">预算点数</th>
              <th class="num">剩余</th>
              <th>进度</th>
              <th>周期起止</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="user in visible" :key="user.key">
              <td>
                <div class="row" style="gap: 6px">
                  <strong>{{ user.username }}</strong>
                  <span v-if="user.disabled" class="badge plain">禁用</span>
                </div>
                <span class="mono-xs muted">{{ user.key.slice(0, 8) }}****</span>
              </td>
              <td class="small">
                <span class="badge plain">{{ user.preferred?.anthropic ?? '—' }}</span>
                <span class="badge plain">{{ user.preferred?.responses ?? '—' }}</span>
              </td>
              <td class="num mono-sm">{{ user.budget?.period ?? '—' }}</td>
              <td class="num mono-sm">{{ fmtPoints(user.usage?.usedPoints ?? 0) }}</td>
              <td class="num mono-sm">
                {{ user.budget?.enabled ? fmtPoints(user.budget.budgetPoints) : '未启用' }}
              </td>
              <td class="num mono-sm">{{ fmtPoints(user.remainingPoints ?? 0) }}</td>
              <td style="min-width: 160px">
                <QuotaBar :pct="user.pct ?? 0" :width="120" />
              </td>
              <td class="small muted">
                {{ user.periodStart ?? '—' }} ~ {{ user.periodEnd ?? '—' }}
              </td>
              <td class="row" style="gap: 4px">
                <button class="btn btn-xs" type="button" @click="openEdit(user)">编辑</button>
                <button class="btn btn-xs" type="button" @click="usageTarget = user">点用量</button>
              </td>
            </tr>
            <tr v-if="visible.length === 0">
              <td colspan="9" class="muted small">暂无匹配用户</td>
            </tr>
          </tbody>
        </table>
      </div>
      <EmptyState
        v-if="!query.isPending.value && users.length === 0"
        text="暂无点数预算成员"
        hint="在「设置 → 点数预算」中为成员开启点数预算。"
      />
    </section>

    <AppDialog :open="editing !== null" title="编辑点数预算" width="560px" @close="editing = null">
      <div v-if="editing" class="stack">
        <p class="small muted">
          {{ editing.username }} · <span class="mono-sm">{{ editing.key.slice(0, 10) }}****</span>
        </p>
        <label class="field">
          <span>启用</span>
          <label class="check"
            ><input v-model="form.enabled" type="checkbox" /><span>启用点数预算</span></label
          >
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
          <span class="row" style="gap: 8px">
            <button class="btn btn-sm" type="button" @click="editing = null">取消</button>
            <button class="btn btn-sm btn-primary" type="button" :disabled="saving" @click="save">
              保存
            </button>
          </span>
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
        <label class="check"
          ><input v-model="settingsForm.allowSelfSelect" type="checkbox" /><span
            >允许成员自选偏好方案</span
          ></label
        >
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
          <span class="row" style="gap: 8px">
            <button class="btn btn-sm" type="button" @click="settingsOpen = false">取消</button>
            <button
              class="btn btn-sm btn-primary"
              type="button"
              :disabled="saving"
              @click="saveSettingsForm"
            >
              保存
            </button>
          </span>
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
          {{ usageTarget?.username }} · 已用 {{ fmtPoints(usageTarget?.usage?.usedPoints ?? 0) }} 点
        </p>
        <div v-if="usageQuery.isPending.value" class="skeleton" style="height: 120px" />
        <div v-else-if="usageQuery.isError.value" class="notice bad">点用量加载失败</div>
        <div v-else class="table-wrap" style="max-height: 360px; overflow: auto">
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
              <tr v-if="usageRows.length === 0">
                <td colspan="5" class="muted small">暂无点用量记录</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </AppDialog>
  </div>
</template>
