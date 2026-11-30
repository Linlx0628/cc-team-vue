<template>
  <section class="card">
    <header class="card-head">
      <div>
        <p class="eyebrow">Quota Pools</p>
        <h2>额度池</h2>
        <p class="muted">每日加权 Token 上限；0 表示不限。成员可在签到中获得当日额外额度。</p>
      </div>
      <button class="btn primary sm" @click="createPool">＋ 新建额度池</button>
    </header>

    <div v-for="pool in pools" :key="pool.name" class="pool-card">
      <div class="pool-head">
        <div>
          <h3>{{ pool.name }}</h3>
          <p class="muted">{{ pool.label || '—' }} · {{ pool.profiles?.length ?? 0 }} 个方案引用</p>
        </div>
        <div class="toolbar">
          <button class="btn accent sm" @click="savePool(pool)">保存</button>
          <button class="btn danger sm" @click="removePool(pool)">删除</button>
        </div>
      </div>

      <div class="form-grid">
        <label class="field">
          <span>显示名</span>
          <input v-model="pool.label" class="input" placeholder="额度池名称" />
        </label>
        <label class="field">
          <span>全池每日限额</span>
          <input
            v-model.number="pool.dailyTokenLimit"
            type="number"
            class="input"
            min="0"
            step="10000"
            placeholder="0 = 不限"
          />
        </label>
      </div>

      <table class="table">
        <thead>
          <tr>
            <th>成员</th>
            <th>每日限额</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(member, index) in poolMemberRows(pool.name)" :key="member.userKey">
            <td>
              {{ member.username }} <span class="muted">{{ member.userKey }}</span>
            </td>
            <td>
              <input
                v-model.number="member.limit"
                type="number"
                class="input sm"
                min="0"
                step="1000"
                placeholder="0 = 继承全池"
                @change="setMemberLimit(pool.name, member.userKey, member.limit)"
              />
            </td>
            <td>
              <button class="btn ghost xs" @click="removeMember(pool.name, member.userKey, index)">
                移出
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <div class="row-inline">
        <select v-model="addMemberUser[pool.name]" class="select sm">
          <option value="">选择成员</option>
          <option v-for="user in users" :key="user.key" :value="user.key">
            {{ user.username }} · {{ user.key }}
          </option>
        </select>
        <button class="btn ghost sm" @click="addMember(pool.name)">＋ 加入成员</button>
      </div>

      <div class="daily-op">
        <div class="daily-op-head">
          <h4>今日临时额度</h4>
          <span class="small muted">加量按当日覆盖（不累加）；重置把当前用量记为新的起点</span>
        </div>
        <div class="row-inline">
          <select v-model="opUser[pool.name]" class="select sm">
            <option value="">选择成员</option>
            <option
              v-for="member in poolMemberRows(pool.name)"
              :key="member.userKey"
              :value="member.userKey"
            >
              {{ member.username }} · {{ member.userKey }}
            </option>
          </select>
          <input
            v-model.number="opAmount[pool.name]"
            type="number"
            class="input sm"
            min="0"
            step="1000"
            placeholder="额外 token"
          />
          <button
            class="btn accent sm"
            :disabled="opBusy[pool.name] || !hasFiniteLimit(pool)"
            @click="applyBonus(pool)"
          >
            今日加量
          </button>
          <button class="btn ghost sm" :disabled="opBusy[pool.name]" @click="resetToday(pool)">
            重置今日用量
          </button>
        </div>
        <p v-if="!hasFiniteLimit(pool)" class="small muted">
          该池当前不限量，无法加量；请先保存一个大于 0 的全池每日限额。
        </p>
        <p v-if="opFeedback[pool.name]" class="small" :class="`op-${opTone[pool.name]}`">
          {{ opFeedback[pool.name] }}
        </p>
      </div>
    </div>

    <p v-if="pools.length === 0" class="muted">暂无额度池，点击右上角新建。</p>
    <p v-if="message" class="notice warn">{{ message }}</p>
  </section>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'

import { createQuotaPool, deleteQuotaPool, saveQuotaDailyOp, saveQuotaPool } from '@/api/endpoints'
import { globalUserOptions, quotaPoolList } from '@/api/settings-model'
import type { SettingsQuotaPool, SettingsView } from '@/api/types'
import { useUiStore } from '@/stores/ui'

const props = defineProps<{ view: SettingsView }>()
const emit = defineEmits<{ saved: [] }>()
const queryClient = useQueryClient()
const ui = useUiStore()

const pools = ref<SettingsQuotaPool[]>([])
const users = ref<{ key: string; username: string; disabled: boolean }[]>([])
const addMemberUser = reactive<Record<string, string>>({})
const message = ref('')
const opUser = reactive<Record<string, string>>({})
const opAmount = reactive<Record<string, number>>({})
const opBusy = reactive<Record<string, boolean>>({})
const opFeedback = reactive<Record<string, string>>({})
const opTone = reactive<Record<string, 'ok' | 'warn' | 'bad'>>({})

watch(
  () => props.view,
  () => {
    pools.value = quotaPoolList(props.view).map((pool) => ({
      ...pool,
      users: { ...(pool.users ?? {}) },
    }))
    users.value = globalUserOptions(props.view)
  },
  { immediate: true },
)

function poolMemberRows(poolName: string): { userKey: string; username: string; limit: number }[] {
  const pool = pools.value.find((item) => item.name === poolName)
  if (!pool) return []
  const limits = pool.users ?? {}
  const rows = Object.entries(limits).map(([userKey, value]) => ({
    userKey,
    username: users.value.find((user) => user.key === userKey)?.username ?? userKey,
    limit: value.dailyTokenLimit ?? 0,
  }))
  return rows
}

async function savePool(pool: SettingsQuotaPool): Promise<void> {
  try {
    await saveQuotaPool({
      pool: pool.name,
      label: pool.label,
      dailyTokenLimit: Number(pool.dailyTokenLimit) || 0,
      users: pool.users,
    })
    ui.toast(`额度池「${pool.name}」已保存`)
    emit('saved')
  } catch (err) {
    message.value = (err as Error).message || '保存失败'
  }
}

async function createPool(): Promise<void> {
  const name = window.prompt('额度池名称（英文/数字/下划线）')
  if (!name) return
  try {
    await createQuotaPool(name, name)
    ui.toast('额度池已创建')
    await queryClient.invalidateQueries({ queryKey: ['settings'] })
    emit('saved')
  } catch (err) {
    message.value = (err as Error).message || '创建失败'
  }
}

async function removePool(pool: SettingsQuotaPool): Promise<void> {
  if (!window.confirm(`确认删除额度池「${pool.name}」？引用它的方案将失去池限额。`)) return
  try {
    await deleteQuotaPool(pool.name)
    ui.toast('额度池已删除')
    emit('saved')
  } catch (err) {
    message.value = (err as Error).message || '删除失败'
  }
}

function setMemberLimit(poolName: string, userKey: string, limit: number): void {
  const pool = pools.value.find((item) => item.name === poolName)
  if (!pool) return
  pool.users = { ...(pool.users ?? {}), [userKey]: { dailyTokenLimit: Number(limit) || 0 } }
}

function addMember(poolName: string): void {
  const userKey = addMemberUser[poolName]
  if (!userKey) return
  setMemberLimit(poolName, userKey, 0)
  addMemberUser[poolName] = ''
}

function removeMember(poolName: string, userKey: string, _index: number): void {
  const pool = pools.value.find((item) => item.name === poolName)
  if (!pool) return
  const users = { ...(pool.users ?? {}) }
  delete users[userKey]
  pool.users = users
}

function hasFiniteLimit(pool: SettingsQuotaPool): boolean {
  return Number(pool.dailyTokenLimit) > 0
}

function formatTokens(value: number | undefined): string {
  return (Number(value) || 0).toLocaleString('zh-CN')
}

function setOpFeedback(poolName: string, text: string, tone: 'ok' | 'warn' | 'bad'): void {
  opFeedback[poolName] = text
  opTone[poolName] = tone
}

/**
 * 今日加量：Go 的 bonus 是「覆盖当日 bonus 值」而不是累加，且要求额度池有有限每日限额。
 */
async function applyBonus(pool: SettingsQuotaPool): Promise<void> {
  const userKey = opUser[pool.name]
  if (!userKey) {
    setOpFeedback(pool.name, '请选择要加量的成员', 'warn')
    return
  }
  const amount = Number(opAmount[pool.name])
  if (!Number.isInteger(amount) || amount < 0) {
    setOpFeedback(pool.name, '加量必须是大于等于 0 的整数 token', 'warn')
    return
  }
  opBusy[pool.name] = true
  try {
    const result = await saveQuotaDailyOp({
      pool: pool.name,
      user: userKey,
      action: 'bonus',
      amount,
    })
    setOpFeedback(
      pool.name,
      `已把 ${userKey} 今日额外额度设为 ${formatTokens(result.dailyOp?.bonus ?? amount)} token（覆盖，不累加）`,
      'ok',
    )
    ui.toast('今日临时额度已更新')
  } catch (err) {
    setOpFeedback(pool.name, (err as Error).message || '加量失败', 'bad')
  } finally {
    opBusy[pool.name] = false
  }
}

/** 重置今日用量：把当前加权用量记为新的起点，之后的用量从 0 重新累计。 */
async function resetToday(pool: SettingsQuotaPool): Promise<void> {
  const userKey = opUser[pool.name]
  if (!userKey) {
    setOpFeedback(pool.name, '请选择要重置的成员', 'warn')
    return
  }
  if (
    !window.confirm(
      `确认把 ${userKey} 在「${pool.name}」今日已用量记为新的起点？之后的用量从 0 重新累计。`,
    )
  )
    return
  opBusy[pool.name] = true
  try {
    const result = await saveQuotaDailyOp({ pool: pool.name, user: userKey, action: 'reset' })
    setOpFeedback(
      pool.name,
      `已重置 ${userKey} 今日用量（新基线 ${formatTokens(result.resetBaselineWeighted)} token）`,
      'ok',
    )
    ui.toast('今日用量已重置')
  } catch (err) {
    setOpFeedback(pool.name, (err as Error).message || '重置失败', 'bad')
  } finally {
    opBusy[pool.name] = false
  }
}
</script>

<style scoped>
.pool-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 14px;
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: var(--surface-subtle);
}
.pool-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}
.pool-head h3 {
  margin: 0 0 2px;
  font-size: 15px;
}
.card-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}
.card-head h2 {
  margin: 2px 0 4px;
  font-size: 22px;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.row-inline {
  display: flex;
  align-items: center;
  gap: 8px;
}
.daily-op {
  border-top: 1px dashed var(--border);
  padding-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.daily-op-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}
.daily-op-head h4 {
  margin: 0;
  font-size: 13px;
}
.op-ok {
  color: var(--green);
}
.op-warn {
  color: var(--yellow);
}
.op-bad {
  color: var(--red);
}
</style>
