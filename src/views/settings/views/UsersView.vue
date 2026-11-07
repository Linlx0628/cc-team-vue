<template>
  <section class="card">
    <header class="card-head">
      <div>
        <p class="eyebrow">Users</p>
        <h2>用户管理</h2>
        <p class="muted">全局成员与虚拟 Key；方案下的真实上游 Key 在「方案配置 → 成员」中维护。</p>
      </div>
      <button class="btn primary sm" @click="createUser">＋ 新增成员</button>
    </header>

    <table class="table">
      <thead>
        <tr>
          <th>虚拟 Key</th>
          <th>成员名</th>
          <th>过期时间</th>
          <th>禁用</th>
          <th>超级用户</th>
          <th />
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.key">
          <td class="mono">{{ row.key }}</td>
          <td><input v-model="row.username" class="input sm" /></td>
          <td><input v-model="row.expiresAt" type="date" class="input sm" /></td>
          <td><input v-model="row.disabled" type="checkbox" /></td>
          <td><input v-model="row.superUser" type="checkbox" /></td>
          <td>
            <div class="toolbar">
              <button class="btn accent xs" @click="saveUser(row)">保存</button>
              <button class="btn danger xs" @click="removeUser(row)">删除</button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>

    <div class="row-inline">
      <input v-model="newKey" class="input sm" placeholder="虚拟 Key（留空自动生成）" />
      <input v-model="newName" class="input sm" placeholder="成员名" />
      <button class="btn primary sm" @click="createUser">＋ 新增成员</button>
    </div>

    <p v-if="message" class="notice" :class="messageTone">{{ message }}</p>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'

import { deleteGlobalUser, saveGlobalUser } from '@/api/endpoints'
import type { SettingsView } from '@/api/types'

interface Row {
  key: string
  username: string
  expiresAt: string
  disabled: boolean
  superUser: boolean
}

const props = defineProps<{ view: SettingsView }>()
const emit = defineEmits<{ saved: [] }>()
const queryClient = useQueryClient()

const rows = ref<Row[]>([])
const newKey = ref('')
const newName = ref('')
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')

watch(
  () => props.view,
  (view) => {
    rows.value = Object.entries(view.globalUsers ?? {}).map(([key, user]) => ({
      key,
      username: user.username ?? '',
      expiresAt: user.expiresAt ? toDateInput(user.expiresAt) : '',
      disabled: Boolean(user.disabled),
      superUser: Boolean(user.superUser),
    }))
  },
  { immediate: true },
)

function toDateInput(value: string | number): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toISOString().slice(0, 10)
}

function randomKey(): string {
  const text = Math.random().toString(36).slice(2, 10)
  return `jx-${text}`
}

async function saveUser(row: Row): Promise<void> {
  try {
    await saveGlobalUser({
      users: {
        [row.key]: {
          username: row.username,
          expiresAt: row.expiresAt ? new Date(`${row.expiresAt}T23:59:59+08:00`).getTime() : null,
          disabled: row.disabled,
          superUser: row.superUser,
        },
      },
    })
    message.value = `成员「${row.username}」已保存`
    messageTone.value = 'ok'
    await invalidate()
    emit('saved')
  } catch (err) {
    message.value = (err as Error).message || '保存失败'
    messageTone.value = 'bad'
  }
}

async function createUser(): Promise<void> {
  const key = newKey.value.trim() || randomKey()
  const username = newName.value.trim() || '新成员'
  try {
    await saveGlobalUser({
      users: { [key]: { username, expiresAt: null, disabled: false, superUser: false } },
    })
    newKey.value = ''
    newName.value = ''
    message.value = `已创建成员「${username}」`
    messageTone.value = 'ok'
    await invalidate()
    emit('saved')
  } catch (err) {
    message.value = (err as Error).message || '创建失败'
    messageTone.value = 'bad'
  }
}

async function removeUser(row: Row): Promise<void> {
  if (!window.confirm(`确认删除成员「${row.username}」？其虚拟 Key 将立即失效。`)) return
  try {
    await deleteGlobalUser(row.key)
    message.value = '成员已删除'
    messageTone.value = 'ok'
    await invalidate()
    emit('saved')
  } catch (err) {
    message.value = (err as Error).message || '删除失败'
    messageTone.value = 'bad'
  }
}

async function invalidate(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: ['settings'] })
}
</script>

<style scoped>
.card-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  align-items: flex-start;
}
.card-head h2 {
  margin: 2px 0 4px;
  font-size: 22px;
}
.row-inline {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 12px;
}
.mono {
  font-family: var(--font-mono);
  font-size: 12px;
}
</style>
