<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>额度池</h1>
        <p class="page-sub">
          每日加权 Token 上限；0
          表示不限。成员可在签到中获得当日额外额度；改完限额请点对应池的「保存」。
        </p>
      </div>
      <div class="card-tools">
        <span class="badge badge-plain">{{ pools.length }} 个额度池</span>
        <button class="btn btn-sm btn-primary" @click="createPool">＋ 新建额度池</button>
      </div>
    </header>

    <p v-if="message" class="notice notice-bad">{{ message }}</p>

    <section v-for="pool in pools" :key="pool.name" class="card pool-card">
      <header class="card-head">
        <div>
          <div class="card-title">
            {{ pool.name }}
            <span class="badge" :class="hasFiniteLimit(pool) ? 'badge-ok' : 'badge-plain'">
              {{
                hasFiniteLimit(pool)
                  ? `限额 ${formatTokens(pool.dailyTokenLimit ?? 0)} / 日`
                  : '不限量'
              }}
            </span>
          </div>
          <div class="card-hint">
            {{ pool.label || '未设置显示名' }} · {{ pool.profiles?.length ?? 0 }} 个方案引用 ·
            {{ quotaMemberCount(pool.name) }} 名参与额度池
            <template v-if="pointsMemberCount(pool.name)">
              · {{ pointsMemberCount(pool.name) }} 名点数计费不计入
            </template>
          </div>
        </div>
        <div class="card-tools">
          <button class="btn btn-sm btn-ghost" @click="removePool(pool)">删除</button>
          <button class="btn btn-sm btn-primary" @click="savePool(pool)">保存</button>
        </div>
      </header>

      <div class="form-grid two">
        <label class="field">
          <span class="label">显示名</span>
          <input v-model="pool.label" class="input" placeholder="额度池名称" />
        </label>
        <label class="field">
          <span class="label">全池每日限额</span>
          <input
            v-model.number="pool.dailyTokenLimit"
            type="number"
            class="input num"
            min="0"
            step="10000"
            placeholder="0 = 不限"
          />
        </label>
      </div>

      <div class="sub-block">
        <div class="sub-head">
          <div>
            <div class="sub-title">成员限额</div>
            <div class="card-hint">
              成员限额 0 表示继承全池限额；点数计费成员不参与额度池，输入已停用。
            </div>
          </div>
          <div class="card-tools add-member">
            <select v-model="addMemberUser[pool.name]" class="select input-sm">
              <option value="">选择成员</option>
              <option v-for="user in addableUsers" :key="user.key" :value="user.key">
                {{ user.username }} · {{ user.key }}
              </option>
            </select>
            <button
              class="btn btn-sm btn-ghost"
              :disabled="!addMemberUser[pool.name]"
              @click="addMember(pool.name)"
            >
              ＋ 加入成员
            </button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>成员</th>
                <th class="col-limit num">每日限额</th>
                <th class="col-actions" />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(member, index) in poolMemberRows(pool.name)"
                :key="member.userKey"
                :class="{ 'member-points': member.pointsMode }"
              >
                <td class="member-cell">
                  <span class="member-name">{{ member.username }}</span>
                  <span class="mono-sm member-key">{{ member.userKey }}</span>
                  <span v-if="member.pointsMode" class="badge badge-plain points-badge">点数计费</span>
                </td>
                <td class="num">
                  <input
                    v-model.number="member.limit"
                    type="number"
                    class="input input-sm num"
                    min="0"
                    step="1000"
                    :disabled="member.pointsMode"
                    :title="member.pointsMode ? '该成员已启用点数计费，不参与额度池' : undefined"
                    :placeholder="member.pointsMode ? '点数计费' : '0 = 继承全池'"
                    @change="setMemberLimit(pool.name, member.userKey, member.limit)"
                  />
                </td>
                <td class="col-actions">
                  <div class="row-actions">
                    <button
                      class="btn btn-xs btn-ghost"
                      @click="removeMember(pool.name, member.userKey, index)"
                    >
                      移出
                    </button>
                  </div>
                </td>
              </tr>
              <tr v-if="!poolMemberRows(pool.name).length">
                <td colspan="3" class="table-empty">该池还没有成员，从上方选择成员加入。</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="sub-block ops">
        <div class="sub-head">
          <div>
            <div class="sub-title">今日临时额度</div>
            <div class="card-hint">加量按当日覆盖（不累加）；重置把当前用量记为新的起点。</div>
          </div>
        </div>
        <div class="row-inline ops-row">
          <select v-model="opUser[pool.name]" class="select input-sm op-user">
            <option value="">选择成员</option>
            <option
              v-for="member in eligiblePoolMembers(pool.name)"
              :key="member.userKey"
              :value="member.userKey"
            >
              {{ member.username }} · {{ member.userKey }}
            </option>
          </select>
          <input
            v-model.number="opAmount[pool.name]"
            type="number"
            class="input input-sm op-amount num"
            min="0"
            step="1000"
            placeholder="额外 token"
          />
          <button
            class="btn btn-sm btn-accent"
            :disabled="opBusy[pool.name] || !hasFiniteLimit(pool) || !opUser[pool.name]"
            @click="applyBonus(pool)"
          >
            今日加量
          </button>
          <button
            class="btn btn-sm btn-ghost"
            :disabled="opBusy[pool.name] || !opUser[pool.name]"
            @click="resetToday(pool)"
          >
            重置今日用量
          </button>
        </div>
        <p v-if="!hasFiniteLimit(pool)" class="hint-line badge-warn-hint">
          该池当前不限量，无法加量；请先保存一个大于 0 的全池每日限额。
        </p>
        <p v-if="opFeedback[pool.name]" class="hint-line" :class="`op-${opTone[pool.name]}`">
          {{ opFeedback[pool.name] }}
        </p>
      </div>
    </section>

    <section v-if="pools.length === 0" class="card">
      <div class="empty">
        暂无额度池。额度池用于给一组方案设置共享的每日 Token 上限。
        <div class="empty-actions">
          <button class="btn btn-sm btn-primary" @click="createPool">＋ 新建额度池</button>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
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
const addableUsers = computed(() => users.value.filter((user) => !isPointsMode(user.key)))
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
    pools.value = quotaPoolList(props.view).map((pool) => {
      const users = { ...(pool.users ?? {}) }
      // 点数计费成员不参与额度池，加载时把旧限额归零，避免保存时继续下发。
      for (const key of Object.keys(users)) {
        if (isPointsMode(key)) users[key] = { dailyTokenLimit: 0 }
      }
      return { ...pool, users }
    })
    users.value = globalUserOptions(props.view)
  },
  { immediate: true },
)

function isPointsMode(userKey: string): boolean {
  return Boolean(props.view.pointBudgets?.[userKey]?.enabled)
}

function poolMemberRows(
  poolName: string,
): { userKey: string; username: string; limit: number; pointsMode: boolean }[] {
  const pool = pools.value.find((item) => item.name === poolName)
  if (!pool) return []
  const limits = pool.users ?? {}
  return Object.entries(limits).map(([userKey, value]) => ({
    userKey,
    username: users.value.find((user) => user.key === userKey)?.username ?? userKey,
    limit: isPointsMode(userKey) ? 0 : (value.dailyTokenLimit ?? 0),
    pointsMode: isPointsMode(userKey),
  }))
}

function eligiblePoolMembers(poolName: string) {
  return poolMemberRows(poolName).filter((member) => !member.pointsMode)
}

function quotaMemberCount(poolName: string): number {
  return poolMemberRows(poolName).filter((member) => !member.pointsMode).length
}

function pointsMemberCount(poolName: string): number {
  return poolMemberRows(poolName).filter((member) => member.pointsMode).length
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
  if (isPointsMode(userKey)) return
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
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.form-grid.two {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.sub-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 12px;
  border-top: 1px dashed var(--border);
}

.sub-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.sub-title {
  font-size: 12.5px;
  font-weight: 650;
  margin-bottom: 2px;
}

.add-member .select {
  width: 220px;
}

.table-wrap .table {
  table-layout: fixed;
}

.table .input,
.table .select {
  width: 100%;
}

.member-cell {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.member-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.member-key {
  color: var(--dim2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.points-badge {
  margin-left: 2px;
  flex: none;
}

.member-points td {
  color: var(--dim2);
}

.col-limit {
  width: 150px;
}

.col-actions {
  width: 76px;
}

.row-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.row-inline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.ops-row .op-user {
  width: 220px;
}

.ops-row .op-amount {
  width: 140px;
}

.hint-line {
  margin: 0;
  font-size: 12px;
  color: var(--dim2);
}

.badge-warn-hint {
  color: var(--yellow);
}

.op-ok {
  color: var(--accent);
}

.op-warn {
  color: var(--yellow);
}

.op-bad {
  color: var(--red);
}

.empty-actions {
  margin-top: 12px;
  display: flex;
  justify-content: center;
}

@media (width < 1024px) {
  .form-grid.two {
    grid-template-columns: minmax(0, 1fr);
  }

  .add-member .select,
  .ops-row .op-user {
    width: 100%;
  }
}
</style>
