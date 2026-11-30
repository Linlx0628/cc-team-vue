<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>点数预算</h1>
        <p class="page-sub">1 点 = 10000 计费 tokens；点数预算与额度池互相独立。</p>
      </div>
      <div class="card-tools">
        <span class="badge badge-plain">{{ budgetRows.length }} 位成员</span>
      </div>
    </header>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">全局点数设置</div>
          <div class="card-hint">未单独配置预算的成员按这里的周期与计费系数执行。</div>
        </div>
      </header>

      <div class="form-grid two">
        <label class="field">
          <span>默认周期</span>
          <select v-model="pointForm.defaultPeriod" class="select">
            <option value="day">每日</option>
            <option value="week">每周</option>
            <option value="month">每月</option>
          </select>
        </label>
        <label class="field">
          <span>缓存读系数</span>
          <input
            v-model.number="pointForm.cacheReadFactor"
            type="number"
            class="input"
            min="0"
            max="1"
            step="0.05"
          />
        </label>
        <label class="field">
          <span>缓存写系数</span>
          <input
            v-model.number="pointForm.cacheWriteFactor"
            type="number"
            class="input"
            min="0"
            max="1"
            step="0.01"
          />
        </label>
        <label class="check pb-field">
          <input v-model="pointForm.allowSelfSelect" type="checkbox" />
          允许成员自选点数周期
        </label>
      </div>

      <div class="form-actions">
        <button class="btn btn-sm" type="button" @click="saveGlobalPointSettings">
          保存点数设置
        </button>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">成员点数预算</div>
          <div class="card-hint">
            未设置预算的成员按全局设置执行；预算为 0 表示不限制。每行单独保存。
          </div>
        </div>
      </header>

      <div class="table-wrap">
        <table class="table pb-budget-table">
          <thead>
            <tr>
              <th>成员</th>
              <th class="pb-flag">启用</th>
              <th class="pb-num">预算点数</th>
              <th class="pb-period">周期</th>
              <th class="pb-date">起始日</th>
              <th class="pb-num">计费系数</th>
              <th>备注</th>
              <th class="pb-action">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in budgetRows" :key="row.key">
              <td class="pb-user">
                <span class="pb-name">{{ row.username }}</span>
                <span class="mono-sm pb-key">{{ row.key }}</span>
              </td>
              <td class="pb-flag">
                <input v-model="row.budget.enabled" type="checkbox" aria-label="启用预算" />
              </td>
              <td class="pb-num">
                <input
                  v-model.number="row.budget.budgetPoints"
                  type="number"
                  class="input input-sm pb-cell"
                  min="0"
                  step="100"
                  aria-label="预算点数"
                />
              </td>
              <td class="pb-period">
                <select v-model="row.budget.period" class="select select-sm pb-cell">
                  <option value="day">每日</option>
                  <option value="week">每周</option>
                  <option value="month">每月</option>
                </select>
              </td>
              <td class="pb-date">
                <input
                  v-model="row.budget.startsAt"
                  type="date"
                  class="input input-sm pb-cell"
                  aria-label="起始日"
                />
              </td>
              <td class="pb-num">
                <input
                  v-model.number="row.budget.billingFactor"
                  type="number"
                  class="input input-sm pb-cell"
                  min="0.1"
                  max="10"
                  step="0.05"
                  aria-label="计费系数"
                />
              </td>
              <td>
                <input
                  v-model="row.budget.note"
                  class="input input-sm pb-cell"
                  placeholder="备注"
                  aria-label="备注"
                />
              </td>
              <td class="pb-action">
                <button class="btn btn-sm" type="button" @click="saveBudget(row)">保存</button>
              </td>
            </tr>
            <tr v-if="budgetRows.length === 0">
              <td colspan="8" class="table-empty">
                暂无成员。请先在「用户管理」中创建成员，再回来配置点数预算。
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">方案点数上限</div>
          <div class="card-hint">
            只覆盖方案级总量上限；已配置的逐成员上限会原样保留。启用时点数需大于 0。
          </div>
        </div>
        <div class="card-tools">
          <button class="btn btn-sm" type="button" @click="saveLimits">保存全部</button>
        </div>
      </header>

      <div class="table-wrap">
        <table class="table pb-limit-table">
          <thead>
            <tr>
              <th>方案</th>
              <th class="pb-flag">启用</th>
              <th class="pb-num">总量点数</th>
              <th class="pb-period">周期</th>
              <th class="pb-date">起始日</th>
              <th class="pb-action">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in limitRows" :key="row.profile">
              <td class="pb-name">{{ row.profile }}</td>
              <td class="pb-flag">
                <input v-model="row.enabled" type="checkbox" aria-label="启用方案上限" />
              </td>
              <td class="pb-num">
                <input
                  v-model.number="row.points"
                  type="number"
                  class="input input-sm pb-cell"
                  min="0"
                  step="100"
                  aria-label="总量点数"
                />
              </td>
              <td class="pb-period">
                <select v-model="row.period" class="select select-sm pb-cell">
                  <option value="day">每日</option>
                  <option value="week">每周</option>
                  <option value="month">每月</option>
                </select>
              </td>
              <td class="pb-date">
                <input
                  v-model="row.startsAt"
                  type="date"
                  class="input input-sm pb-cell"
                  aria-label="起始日"
                />
              </td>
              <td class="pb-action">
                <button class="btn btn-sm" type="button" @click="saveLimits">保存</button>
              </td>
            </tr>
            <tr v-if="limitRows.length === 0">
              <td colspan="6" class="table-empty">暂无方案。请先在「方案配置」中创建方案。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">点数发放 / 回收</div>
          <div class="card-hint">到期日留空时默认 30 天；重置只清空本期已用量，不修改预算。</div>
        </div>
      </header>

      <div class="form-grid two">
        <label class="field">
          <span>成员</span>
          <select v-model="grantUser" class="select">
            <option value="">选择成员</option>
            <option v-for="row in budgetRows" :key="row.key" :value="row.key">
              {{ row.username }}
            </option>
          </select>
        </label>
        <label class="field">
          <span>发放点数</span>
          <input
            v-model.number="grantPointsValue"
            type="number"
            class="input"
            placeholder="点数"
            min="1"
          />
        </label>
        <label class="field">
          <span>到期日</span>
          <input v-model="grantExpires" type="date" class="input" />
        </label>
        <label class="field">
          <span>备注</span>
          <input v-model="grantNote" class="input" placeholder="用途或来源" />
        </label>
      </div>

      <div class="form-actions">
        <button class="btn btn-danger btn-sm" type="button" @click="reset">重置本期用量</button>
        <button class="btn btn-primary" type="button" @click="grant">发放点数</button>
      </div>

      <div v-if="grantUser" class="grant-list">
        <div class="grant-list-head">
          <span>该成员当前生效的发放</span>
          <button class="btn btn-ghost btn-xs" type="button" @click="loadGrants">刷新</button>
        </div>
        <div v-if="grants.length === 0" class="table-empty">没有生效中的发放记录。</div>
        <div v-for="g in grants" :key="g.id" class="grant-row">
          <span class="grant-amount">+{{ g.points }} 点</span>
          <span class="muted">{{ g.startsAt || '至今' }} → {{ g.expiresAt || '长期' }}</span>
          <span class="grant-note">{{ g.note || '—' }}</span>
          <button class="btn btn-danger btn-xs" type="button" @click="revoke(g.id)">撤销</button>
        </div>
      </div>
    </section>

    <p v-if="message" class="notice" :class="noticeClass">{{ message }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'

import {
  getPointGrants,
  grantPoints,
  resetPoints,
  revokePointsGrant,
  savePointSettings,
  saveProfilePointLimits,
  savePointBudget,
} from '@/api/endpoints'
import { globalUserOptions } from '@/api/settings-model'
import type { BudgetPeriod, PointGrant, PointSettings, SettingsView } from '@/api/types'
import { useUiStore } from '@/stores/ui'
import { addDays, todayBJ } from '@/utils/time'

const props = defineProps<{ view: SettingsView }>()
const emit = defineEmits<{ saved: [] }>()
const queryClient = useQueryClient()
const ui = useUiStore()

const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')
const noticeClass = computed(() =>
  messageTone.value === 'bad'
    ? 'notice-bad'
    : messageTone.value === 'warn'
      ? 'notice-warn'
      : 'notice-accent',
)
const pointForm = reactive<PointSettings>({
  defaultPeriod: 'month',
  allowSelfSelect: true,
  cacheReadFactor: 0.1,
  cacheWriteFactor: 0.01,
})

interface BudgetRow {
  key: string
  username: string
  budget: {
    enabled: boolean
    budgetPoints: number
    period: BudgetPeriod
    startsAt: string
    note: string
    billingFactor: number
  }
}
interface LimitRow {
  profile: string
  enabled: boolean
  points: number
  period: BudgetPeriod
  startsAt: string
}

const budgetRows = ref<BudgetRow[]>([])
const limitRows = ref<LimitRow[]>([])
const grantUser = ref('')
const grantPointsValue = ref(100)
const grantExpires = ref('')
const grantNote = ref('')
const grants = ref<PointGrant[]>([])

async function loadGrants(): Promise<void> {
  if (!grantUser.value) {
    grants.value = []
    return
  }
  try {
    grants.value = (await getPointGrants(grantUser.value)).rows.filter((g) => !g.revokedAt)
  } catch {
    grants.value = []
  }
}

async function revoke(id: number | undefined): Promise<void> {
  if (!grantUser.value || !id) return
  await revokePointsGrant(grantUser.value, id)
  ui.toast('已撤销发放')
  await loadGrants()
}

watch(grantUser, () => {
  void loadGrants()
})

watch(
  () => props.view,
  (view) => {
    if (view.pointSettings) Object.assign(pointForm, view.pointSettings)
    const users = globalUserOptions(view)
    const budgets = view.pointBudgets ?? {}
    budgetRows.value = users.map((user) => {
      const budget = budgets[user.key]
      return {
        key: user.key,
        username: user.username,
        budget: {
          enabled: budget?.enabled ?? false,
          budgetPoints: budget?.budgetPoints ?? 0,
          period: budget?.period ?? pointForm.defaultPeriod,
          startsAt: budget?.startsAt ?? '',
          note: budget?.note ?? '',
          billingFactor: budget?.billingFactor ?? 1,
        },
      }
    })
    const limits = view.profilePointLimits ?? {}
    limitRows.value = (view.profiles ?? []).map((profile) => {
      const total = limits[profile.name]?.total
      return {
        profile: profile.name,
        enabled: total?.enabled ?? false,
        points: total?.points ?? 0,
        period: total?.period ?? ('month' as BudgetPeriod),
        startsAt: total?.startsAt ?? '',
      }
    })
  },
  { immediate: true },
)

async function saveGlobalPointSettings(): Promise<void> {
  try {
    await savePointSettings(pointForm)
    ui.toast('点数设置已保存')
    emit('saved')
  } catch (err) {
    message.value = (err as Error).message || '保存失败'
    messageTone.value = 'bad'
  }
}

async function saveBudget(row: BudgetRow): Promise<void> {
  try {
    await savePointBudget(row.key, {
      enabled: row.budget.enabled,
      budgetPoints: Number(row.budget.budgetPoints) || 0,
      period: row.budget.period,
      startsAt: row.budget.startsAt || null,
      note: row.budget.note,
      billingFactor: Number(row.budget.billingFactor) || 1,
    })
    ui.toast(`已保存 ${row.username} 的点数预算`)
    emit('saved')
  } catch (err) {
    message.value = (err as Error).message || '保存失败'
    messageTone.value = 'bad'
  }
}

async function saveLimits(): Promise<void> {
  try {
    // Go 契约：{ limits: { <方案名>: { total: {...}, users: {...} } } }。
    // 不发送 users 字段：服务端会沿用已有的逐成员上限（显式传 {} 会把成员级封顶清空）。
    const limits: Record<string, { total: Record<string, unknown> }> = {}
    for (const row of limitRows.value) {
      limits[row.profile] = {
        total: {
          enabled: row.enabled,
          points: Number(row.points) || 0,
          period: row.period,
          startsAt: row.startsAt || '',
        },
      }
    }
    await saveProfilePointLimits(limits)
    ui.toast('方案点数上限已保存')
    emit('saved')
  } catch (err) {
    message.value = (err as Error).message || '保存失败'
    messageTone.value = 'bad'
  }
}

async function grant(): Promise<void> {
  if (!grantUser.value) {
    message.value = '请选择成员'
    messageTone.value = 'warn'
    return
  }
  try {
    await grantPoints(
      grantUser.value,
      Number(grantPointsValue.value) || 0,
      // cc-team-go 要求 expiresAt 为必填的 YYYY-MM-DD，未填默认 30 天后。
      grantExpires.value || addDays(todayBJ(), 30),
      grantNote.value,
    )
    ui.toast('点数已发放')
    await loadGrants()
    emit('saved')
  } catch (err) {
    message.value = (err as Error).message || '发放失败'
    messageTone.value = 'bad'
  }
}

async function reset(): Promise<void> {
  if (!grantUser.value) return
  if (!window.confirm('确认重置该成员本期点数用量？')) return
  try {
    await resetPoints(grantUser.value)
    ui.toast('已重置本期点数用量')
    await queryClient.invalidateQueries({ queryKey: ['point-budgets'] })
  } catch (err) {
    message.value = (err as Error).message || '重置失败'
    messageTone.value = 'bad'
  }
}
</script>

<style scoped>
.grant-list {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px dashed var(--border);
  display: grid;
  gap: 8px;
}

.grant-list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  color: var(--dim);
}

.grant-row {
  display: grid;
  grid-template-columns: 90px 220px 1fr auto;
  align-items: center;
  gap: 12px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  font-size: 12.5px;
}

.grant-amount {
  font-weight: 600;
  color: var(--accent);
}

.grant-note {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dim);
}

.pb-field {
  align-self: end;
  padding-bottom: 8px;
}

.pb-budget-table {
  min-width: 840px;
  table-layout: fixed;
}

.pb-budget-table th:nth-child(1) {
  width: 160px;
}

.pb-budget-table th:nth-child(7) {
  width: 130px;
}

.pb-limit-table {
  table-layout: fixed;
}

.pb-limit-table th:nth-child(1) {
  width: 220px;
}

.pb-flag {
  width: 56px;
  text-align: center;
}

.pb-flag input {
  accent-color: var(--accent);
}

.pb-num {
  width: 100px;
  text-align: right;
}

.pb-period {
  width: 92px;
}

.pb-date {
  width: 138px;
}

.pb-action {
  width: 68px;
  text-align: right;
}

.pb-user {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pb-name {
  font-weight: 550;
}

.pb-key {
  color: var(--dim2);
}

.pb-cell {
  width: 100%;
  min-width: 0;
}

@media (width < 1024px) {
  .form-grid.two {
    grid-template-columns: minmax(0, 1fr);
  }

  .pb-budget-table th:nth-child(1),
  .pb-limit-table th:nth-child(1) {
    width: 160px;
  }
}

/* 操作行内控件统一高度，避免主/次按钮与输入框高低不齐 */
.form-actions .btn,
.form-actions .btn-sm,
.form-actions .input,
.form-actions .select {
  height: 34px;
  padding-block: 0;
}

.form-actions .input,
.form-actions .select {
  min-height: 34px;
}
</style>
