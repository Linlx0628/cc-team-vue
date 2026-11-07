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
    </div>

    <p v-if="pools.length === 0" class="muted">暂无额度池，点击右上角新建。</p>
    <p v-if="message" class="notice warn">{{ message }}</p>
  </section>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'

import { createQuotaPool, deleteQuotaPool, saveQuotaPool } from '@/api/endpoints'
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
</style>
