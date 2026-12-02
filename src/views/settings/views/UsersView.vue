<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>用户管理</h1>
        <p class="page-sub">
          全局成员与虚拟 Key；方案下的真实上游 Key 在「方案配置 → 成员」中维护。
        </p>
      </div>
      <div class="card-tools">
        <span class="badge badge-plain">共 {{ rows.length }} 个成员</span>
      </div>
    </header>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">成员列表</div>
          <div class="card-hint">
            修改后需点行内「保存」提交；过期时间按北京时间当天 23:59:59 计算。
          </div>
        </div>
      </header>

      <div class="table-wrap">
        <table class="table users-table">
          <thead>
            <tr>
              <th class="nowrap">虚拟 Key</th>
              <th>成员名</th>
              <th class="nowrap">过期时间</th>
              <th class="users-flag">禁用</th>
              <th class="users-flag">超级用户</th>
              <th class="nowrap">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.key">
              <td
                class="mono-sm users-key-cell"
                :class="{ 'is-copied': copiedKey === row.key }"
                title="点击复制虚拟 Key"
                role="button"
                tabindex="0"
                @click="copyKey(row)"
                @keydown.enter="copyKey(row)"
              >
                {{ row.key }}
                <span class="users-key-copy">{{ copiedKey === row.key ? '已复制' : '复制' }}</span>
              </td>
              <td>
                <input
                  v-model="row.username"
                  class="input input-sm cell-input"
                  aria-label="成员名"
                />
              </td>
              <td>
                <input
                  v-model="row.expiresAt"
                  type="date"
                  class="input input-sm users-date"
                  aria-label="过期时间"
                />
              </td>
              <td class="users-flag">
                <input v-model="row.disabled" type="checkbox" aria-label="禁用" />
              </td>
              <td class="users-flag">
                <input v-model="row.superUser" type="checkbox" aria-label="超级用户" />
              </td>
              <td class="nowrap">
                <div class="row-actions">
                  <button class="btn btn-sm" type="button" @click="saveUser(row)">保存</button>
                  <button class="btn btn-danger btn-sm" type="button" @click="removeUser(row)">
                    删除
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="rows.length === 0">
              <td colspan="6" class="table-empty">
                还没有成员。在下方填写成员名（虚拟 Key 可留空自动生成）后点击「新增成员」。
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="form-actions users-create">
        <input v-model="newKey" class="input users-key" placeholder="虚拟 Key（留空自动生成）" />
        <input v-model="newName" class="input users-name" placeholder="成员名" />
        <button class="btn btn-primary" type="button" @click="createUser">新增成员</button>
      </div>

      <p v-if="message" class="notice users-msg" :class="noticeClass">{{ message }}</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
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
const copiedKey = ref('')
const newKey = ref('')
const newName = ref('')
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')
const noticeClass = computed(() =>
  messageTone.value === 'bad'
    ? 'notice-bad'
    : messageTone.value === 'warn'
      ? 'notice-warn'
      : 'notice-accent',
)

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

async function copyKey(row: Row): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(row.key)
    } else {
      const input = document.createElement('textarea')
      input.value = row.key
      input.style.position = 'fixed'
      input.style.opacity = '0'
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
    }
    copiedKey.value = row.key
    window.setTimeout(() => {
      if (copiedKey.value === row.key) copiedKey.value = ''
    }, 1600)
    message.value = `已复制虚拟 Key：${row.key}`
    messageTone.value = 'ok'
  } catch {
    message.value = '复制失败，请手动选择 Key 文本复制'
    messageTone.value = 'bad'
  }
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
.users-table {
  table-layout: fixed;
}

.users-table th:nth-child(1) {
  width: 340px;
}

.users-key-cell {
  position: relative;
  overflow: hidden;
  padding-right: 30px;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
}
.users-key-cell:hover {
  color: var(--accent);
}
.users-key-cell.is-copied {
  color: var(--accent);
}
.users-key-copy {
  position: absolute;
  top: 50%;
  right: 6px;
  padding-left: 8px;
  background: var(--surface);
  font-size: 10px;
  opacity: 0.55;
  transform: translateY(-50%);
}
.users-key-cell:hover .users-key-copy,
.users-key-cell.is-copied .users-key-copy {
  opacity: 1;
}

.users-table th:nth-child(2) {
  width: 220px;
}

.users-table th:nth-child(3) {
  width: 150px;
}

.users-flag {
  width: 84px;
  text-align: center;
}

.users-flag input {
  accent-color: var(--accent);
}

.cell-input {
  width: 100%;
}

.users-date {
  width: 100%;
}

.row-actions {
  display: flex;
  gap: 6px;
  justify-content: flex-end;
}

.users-create {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px dashed var(--border);
  justify-content: flex-end;
}

.users-key {
  width: 220px;
}

.users-name {
  width: 160px;
}

.users-msg {
  margin-top: 12px;
}

@media (width < 1024px) {
  .users-key,
  .users-name {
    width: 100%;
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
