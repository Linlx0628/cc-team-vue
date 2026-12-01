<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>预算告警</h1>
        <p class="page-sub">
          按成员/方案设置月度 Token 预算，离线巡检命中阈值或用量异常时写入告警并推送通知渠道。
          评估只读聚合数据，不经过请求链路。
        </p>
      </div>
      <div class="card-tools">
        <button class="btn btn-sm" type="button" :disabled="running" @click="runNow">
          {{ running ? '评估中…' : '立即评估' }}
        </button>
        <button class="btn btn-sm" type="button" :disabled="loading" @click="load(false)">
          刷新
        </button>
      </div>
    </header>

    <p v-if="error" class="notice notice-bad">{{ error }}</p>
    <p v-if="notice" class="notice notice-accent">{{ notice }}</p>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">巡检设置</div>
          <div class="card-hint">关闭总开关后预算规则不再评估；异常检测可独立开启。</div>
        </div>
        <div class="card-tools">
          <button class="btn btn-primary btn-sm" type="button" :disabled="saving" @click="save">
            {{ saving ? '保存中…' : '保存设置' }}
          </button>
        </div>
      </header>
      <div class="form-grid budget-grid">
        <label class="field checkbox-field">
          <input v-model="enabled" type="checkbox" />
          <span>启用预算规则评估</span>
        </label>
        <label class="field">
          <span>检查间隔（分钟）</span>
          <input v-model.number="interval" class="input" type="number" min="1" max="1440" />
        </label>
        <label class="field">
          <span>告警阈值（%，逗号分隔）</span>
          <input v-model="thresholdsText" class="input" placeholder="80, 100, 120" />
        </label>
        <label class="field checkbox-field">
          <input v-model="anomalyEnabled" type="checkbox" />
          <span>启用用量异常检测</span>
        </label>
        <label class="field">
          <span>异常倍率（相对近 7 日 P95）</span>
          <input
            v-model.number="multiplier"
            class="input"
            type="number"
            min="1.1"
            max="100"
            step="0.1"
          />
        </label>
        <label class="field">
          <span>异常最小日用量（Token，低于不计）</span>
          <input v-model.number="minTokens" class="input" type="number" min="0" step="10000" />
        </label>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">预算规则</div>
          <div class="card-hint">
            成员 scope 填虚拟 Key（如 jx-…），方案 scope 填后缀；target 填 *
            表示全部成员/方案。命中阈值时告警，同一周期同一档只提醒一次。
          </div>
        </div>
        <div class="card-tools">
          <button class="btn btn-sm" type="button" @click="addRule">+ 添加规则</button>
        </div>
      </header>
      <div class="table-wrap">
        <table class="table budget-rules">
          <colgroup>
            <col style="width: 78px" />
            <col style="width: 270px" />
            <col style="width: 150px" />
            <col style="width: 150px" />
            <col style="width: 58px" />
          </colgroup>
          <thead>
            <tr>
              <th>范围</th>
              <th>目标（Key / 后缀 / *）</th>
              <th>显示名</th>
              <th>月度上限（Token）</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(rule, idx) in rules" :key="idx">
              <td>
                <select v-model="rule.scope" class="select">
                  <option value="member">成员</option>
                  <option value="profile">方案</option>
                </select>
              </td>
              <td><input v-model="rule.target" class="input" placeholder="jx-… / 后缀 / *" /></td>
              <td><input v-model="rule.label" class="input" placeholder="可选，告警展示名" /></td>
              <td>
                <input
                  v-model.number="rule.limitTokens"
                  class="input"
                  type="number"
                  min="1"
                  step="100000"
                />
                <span class="rule-hint">{{ fmtTokens(rule.limitTokens) }}</span>
              </td>
              <td>
                <button class="btn btn-sm btn-danger" type="button" @click="removeRule(idx)">
                  删除
                </button>
              </td>
            </tr>
            <tr v-if="rules.length === 0">
              <td colspan="5" class="table-empty">还没有预算规则。点右上角「+ 添加规则」。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">告警记录</div>
          <div class="card-hint">
            最近 {{ alerts.length }} 条；评估每 {{ interval || 15 }} 分钟一次。
          </div>
        </div>
        <div class="card-tools">
          <label class="field checkbox-field compact">
            <input v-model="openOnly" type="checkbox" @change="load(true)" />
            <span>只看未确认</span>
          </label>
        </div>
      </header>
      <div class="table-wrap">
        <table class="table budget-alerts">
          <colgroup>
            <col style="width: 130px" />
            <col style="width: 76px" />
            <col style="width: 150px" />
            <col style="width: 130px" />
            <col />
            <col style="width: 84px" />
            <col style="width: 70px" />
          </colgroup>
          <thead>
            <tr>
              <th>时间</th>
              <th>级别</th>
              <th>对象</th>
              <th>已用 / 上限</th>
              <th>消息</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="alert in alerts" :key="alert.id">
              <td class="nowrap">{{ bjClock(alert.createdAt) }}</td>
              <td>
                <span :class="['badge', levelClass(alert.level)]">{{
                  levelLabel(alert.level)
                }}</span>
              </td>
              <td>
                <div>{{ alert.label || alert.target }}</div>
                <div class="rule-hint">
                  {{ alert.scope === 'profile' ? '方案' : '成员' }} · {{ alert.periodKey }}
                </div>
              </td>
              <td class="nowrap">
                {{ fmtTokens(alert.used) }}
                <span class="rule-hint"
                  >/ {{ alert.limitTokens ? fmtTokens(alert.limitTokens) : '—' }}</span
                >
              </td>
              <td class="alert-message">{{ alert.message }}</td>
              <td>
                <span :class="['badge', alert.status === 'acked' ? 'badge-plain' : 'badge-warn']">
                  {{ alert.status === 'acked' ? '已确认' : '未确认' }}
                </span>
              </td>
              <td>
                <button
                  v-if="alert.status !== 'acked'"
                  class="btn btn-sm"
                  type="button"
                  :disabled="acking === alert.id"
                  @click="ack(alert.id)"
                >
                  确认
                </button>
                <span v-else class="rule-hint">{{ alert.ackedBy || '—' }}</span>
              </td>
            </tr>
            <tr v-if="alerts.length === 0">
              <td colspan="7" class="table-empty">
                暂无告警。规则命中阈值或检测到异常后会在这里出现。
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'

import {
  ackBudgetAlert,
  getBudgetAlerts,
  runBudgetEvaluation,
  saveBudgetConfig,
  type BudgetAlert,
  type BudgetRule,
} from '@/api/endpoints'
import { bjClock } from '@/utils/time'

const loading = ref(false)
const saving = ref(false)
const running = ref(false)
const error = ref('')
const notice = ref('')
const enabled = ref(false)
const interval = ref(15)
const thresholdsText = ref('80, 100, 120')
const anomalyEnabled = ref(false)
const multiplier = ref(3)
const minTokens = ref(500000)
const rules = ref<BudgetRule[]>([])
const alerts = ref<BudgetAlert[]>([])
const openOnly = ref(true)
const acking = ref(0)

onMounted(() => load(false))

async function load(keepNotice = false): Promise<void> {
  loading.value = true
  error.value = ''
  if (!keepNotice) notice.value = ''
  try {
    const data = await getBudgetAlerts({ limit: 100, status: openOnly.value ? 'open' : '' })
    enabled.value = data.enabled
    interval.value = data.checkIntervalMinutes || 15
    thresholdsText.value = (data.thresholds || []).join(', ')
    anomalyEnabled.value = data.anomalyEnabled
    multiplier.value = data.anomalyMultiplier || 3
    minTokens.value = data.anomalyMinTokens || 500000
    rules.value = (data.rules || []).map((r) => ({ ...r }))
    alerts.value = data.alerts || []
  } catch (err) {
    error.value = (err as Error).message || '加载失败'
  } finally {
    loading.value = false
  }
}

function parseThresholds(): number[] {
  return thresholdsText.value
    .split(/[,，\s]+/)
    .map((v) => Number.parseInt(v, 10))
    .filter((v) => Number.isFinite(v) && v > 0)
}

async function save(): Promise<void> {
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    await saveBudgetConfig({
      enabled: enabled.value,
      checkIntervalMinutes: interval.value,
      thresholds: parseThresholds(),
      anomalyEnabled: anomalyEnabled.value,
      anomalyMultiplier: multiplier.value,
      anomalyMinTokens: minTokens.value,
      rules: rules.value
        .filter((r) => r.target.trim() !== '' && Number(r.limitTokens) > 0)
        .map((r) => ({ ...r, target: r.target.trim(), label: (r.label || '').trim() })),
    })
    notice.value = '预算告警设置已保存'
    await load(true)
  } catch (err) {
    error.value = (err as Error).message || '保存失败'
  } finally {
    saving.value = false
  }
}

async function runNow(): Promise<void> {
  running.value = true
  error.value = ''
  notice.value = ''
  try {
    const res = await runBudgetEvaluation()
    const parts = [`检查 ${res.checked} 个目标`, `新增 ${res.created} 条告警`]
    if (res.notified) parts.push(`推送 ${res.notified} 条`)
    if (res.problems?.length) parts.push(`${res.problems.length} 个问题：${res.problems[0]}`)
    notice.value = `评估完成：${parts.join('，')}`
    await load(true)
  } catch (err) {
    error.value = (err as Error).message || '评估失败'
  } finally {
    running.value = false
  }
}

async function ack(id: number): Promise<void> {
  acking.value = id
  try {
    await ackBudgetAlert(id)
    await load(true)
  } catch (err) {
    error.value = (err as Error).message || '确认失败'
  } finally {
    acking.value = 0
  }
}

function addRule(): void {
  rules.value.push({
    id: '',
    scope: 'member',
    target: '',
    label: '',
    limitTokens: 0,
    period: 'month',
  })
}

function removeRule(index: number): void {
  rules.value.splice(index, 1)
}

function fmtTokens(value: number): string {
  if (!value || value <= 0) return '—'
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`
  return String(value)
}

function levelLabel(level: string): string {
  return { warn: '提醒', critical: '严重', over: '超限', anomaly: '异常' }[level] ?? level
}

function levelClass(level: string): string {
  if (level === 'over' || level === 'critical') return 'badge-bad'
  if (level === 'anomaly') return 'badge-warn'
  return 'badge-info'
}
</script>

<style scoped>
.budget-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.field.checkbox-field {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 10px;
  min-height: 36px;
  padding-top: 20px;
}
.field.checkbox-field span {
  color: var(--ink);
  font-size: 13px;
}
.field.checkbox-field input {
  width: 16px;
  height: 16px;
  margin: 0;
}
.checkbox-field.compact {
  min-height: 0;
  font-size: 13px;
}
.budget-rules {
  table-layout: fixed;
}
.budget-alerts {
  table-layout: fixed;
  min-width: 900px;
}
.budget-rules td,
.budget-alerts td {
  vertical-align: top;
}
.budget-rules .input,
.budget-rules .select {
  min-width: 0;
}
.alert-message {
  word-break: break-word;
}
.rule-hint {
  display: block;
  margin-top: 2px;
  color: var(--ink-soft);
  font-size: 12px;
}
.rule-note {
  color: var(--ink-soft);
  font-size: 12px;
}
.alert-message {
  color: var(--ink);
}
@media (max-width: 900px) {
  .budget-grid {
    grid-template-columns: 1fr;
  }
}
</style>
