<template>
  <section class="card">
    <header class="card-head">
      <div>
        <p class="eyebrow">Point Budgets</p>
        <h2>点数预算</h2>
        <p class="muted">1 点 = 10000 计费 tokens；点数预算与额度池互相独立。</p>
      </div>
    </header>

    <div class="bullet">
      <h3>全局点数设置</h3>
      <div class="form-grid">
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
        <label class="check-line">
          <input v-model="pointForm.allowSelfSelect" type="checkbox" />
          允许成员自选点数周期
        </label>
      </div>
      <button class="btn accent sm" @click="saveGlobalPointSettings">保存点数设置</button>
    </div>

    <div class="bullet">
      <h3>成员点数预算</h3>
      <table class="table">
        <thead>
          <tr>
            <th>成员</th>
            <th>启用</th>
            <th>预算点数</th>
            <th>周期</th>
            <th>起始日</th>
            <th>计费系数</th>
            <th>备注</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in budgetRows" :key="row.key">
            <td>
              {{ row.username }} <span class="muted">{{ row.key }}</span>
            </td>
            <td><input v-model="row.budget.enabled" type="checkbox" /></td>
            <td>
              <input
                v-model.number="row.budget.budgetPoints"
                type="number"
                class="input sm"
                min="0"
                step="100"
              />
            </td>
            <td>
              <select v-model="row.budget.period" class="select sm">
                <option value="day">每日</option>
                <option value="week">每周</option>
                <option value="month">每月</option>
              </select>
            </td>
            <td><input v-model="row.budget.startsAt" type="date" class="input sm" /></td>
            <td>
              <input
                v-model.number="row.budget.billingFactor"
                type="number"
                class="input sm"
                min="0.1"
                max="10"
                step="0.05"
              />
            </td>
            <td><input v-model="row.budget.note" class="input sm" /></td>
            <td><button class="btn accent xs" @click="saveBudget(row)">保存</button></td>
          </tr>
        </tbody>
      </table>
      <p class="muted">未设置预算的成员按全局设置执行；预算为 0 表示不限制。</p>
    </div>

    <div class="bullet">
      <h3>方案点数上限</h3>
      <table class="table">
        <thead>
          <tr>
            <th>方案</th>
            <th>启用</th>
            <th>总量点数</th>
            <th>周期</th>
            <th>起始日</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in limitRows" :key="row.profile">
            <td>{{ row.profile }}</td>
            <td><input v-model="row.enabled" type="checkbox" /></td>
            <td>
              <input
                v-model.number="row.points"
                type="number"
                class="input sm"
                min="0"
                step="100"
              />
            </td>
            <td>
              <select v-model="row.period" class="select sm">
                <option value="day">每日</option>
                <option value="week">每周</option>
                <option value="month">每月</option>
              </select>
            </td>
            <td><input v-model="row.startsAt" type="date" class="input sm" /></td>
            <td><button class="btn accent xs" @click="saveLimits">保存</button></td>
          </tr>
        </tbody>
      </table>
      <p class="small muted">
        保存只覆盖方案级总量上限；已配置的逐成员上限会原样保留。启用时点数需要大于 0。
      </p>
    </div>

    <div class="bullet">
      <h3>点数发放 / 回收</h3>
      <div class="row-inline">
        <select v-model="grantUser" class="select sm">
          <option value="">选择成员</option>
          <option v-for="row in budgetRows" :key="row.key" :value="row.key">
            {{ row.username }}
          </option>
        </select>
        <input
          v-model.number="grantPointsValue"
          type="number"
          class="input sm"
          placeholder="点数"
          min="1"
        />
        <input v-model="grantExpires" type="date" class="input sm" />
        <input v-model="grantNote" class="input sm" placeholder="备注" />
        <button class="btn accent sm" @click="grant">发放</button>
        <button class="btn ghost sm" @click="reset">重置本期用量</button>
      </div>
    </div>

    <p v-if="message" class="notice" :class="messageTone">{{ message }}</p>
  </section>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'

import {
  grantPoints,
  resetPoints,
  savePointSettings,
  saveProfilePointLimits,
  savePointBudget,
} from '@/api/endpoints'
import { globalUserOptions } from '@/api/settings-model'
import type { BudgetPeriod, PointSettings, SettingsView } from '@/api/types'
import { useUiStore } from '@/stores/ui'
import { addDays, todayBJ } from '@/utils/time'

const props = defineProps<{ view: SettingsView }>()
const emit = defineEmits<{ saved: [] }>()
const queryClient = useQueryClient()
const ui = useUiStore()

const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')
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
.card-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.card-head h2 {
  margin: 2px 0 4px;
  font-size: 22px;
}
.bullet {
  border-top: 1px solid var(--border);
  padding-top: 14px;
  margin-top: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.bullet h3 {
  margin: 0;
  font-size: 14px;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.check-line {
  display: flex;
  gap: 6px;
  align-items: center;
  font-size: 13px;
  color: var(--dim);
}
.row-inline {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
</style>
