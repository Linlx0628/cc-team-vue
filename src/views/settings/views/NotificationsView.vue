<template>
  <section class="card">
    <header class="card-head">
      <div>
        <p class="eyebrow">Notifications</p>
        <h2>通知管理</h2>
        <p class="muted">站内通知：发布后成员在「我的用量 → 通知」中查看。</p>
      </div>
      <button class="btn primary sm" @click="openCreate">＋ 新建通知</button>
    </header>

    <table class="table">
      <thead>
        <tr>
          <th>标题</th>
          <th>类型</th>
          <th>状态</th>
          <th>创建时间</th>
          <th />
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in rows" :key="item.id">
          <td>{{ item.title }}</td>
          <td>{{ item.noticeType ?? item.kind ?? '普通' }}</td>
          <td>
            <span class="badge" :class="item.status === 'published' ? 'ok' : 'plain'">
              {{ item.status === 'published' ? '已发布' : '草稿' }}
            </span>
          </td>
          <td>{{ item.createdAt ? bjClock(item.createdAt) : '—' }}</td>
          <td>
            <div class="toolbar">
              <button class="btn ghost xs" @click="openEdit(item)">编辑</button>
              <button
                v-if="item.status !== 'published'"
                class="btn accent xs"
                @click="publish(item)"
              >
                发布
              </button>
              <button v-else class="btn ghost xs" @click="unpublish(item)">下架</button>
              <button class="btn danger xs" @click="remove(item)">删除</button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="rows.length === 0" class="muted">暂无通知。</p>

    <AppDialog
      :open="dialogOpen"
      :title="editingId ? '编辑通知' : '新建通知'"
      width="640px"
      @close="dialogOpen = false"
    >
      <div class="form-stack">
        <label class="field">
          <span>标题</span>
          <input v-model="form.title" class="input" placeholder="通知标题" />
        </label>
        <label class="field">
          <span>正文（Markdown）</span>
          <textarea v-model="form.content" class="textarea" rows="6" placeholder="支持 Markdown" />
        </label>
        <div class="form-grid">
          <label class="field">
            <span>类型</span>
            <select v-model="form.noticeType" class="select">
              <option value="info">普通</option>
              <option value="maintenance">维护</option>
              <option value="warning">警告</option>
            </select>
          </label>
          <label class="field">
            <span>目标</span>
            <select v-model="form.targetType" class="select">
              <option value="all">全部成员</option>
              <option value="selected">指定成员</option>
            </select>
          </label>
        </div>
        <label v-if="form.targetType === 'selected'" class="field">
          <span>指定成员（可多选）</span>
          <select v-model="form.targetKeys" class="select" multiple size="5">
            <option v-for="user in users" :key="user.key" :value="user.key">
              {{ user.username }}
            </option>
          </select>
        </label>
      </div>
      <template #tools>
        <button class="btn accent sm" @click="save">保存</button>
        <button class="btn ghost sm" @click="dialogOpen = false">取消</button>
      </template>
    </AppDialog>

    <p v-if="message" class="notice" :class="messageTone">{{ message }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'

import {
  createNotification,
  deleteNotification,
  getNotifications,
  publishNotification,
  unpublishNotification,
  updateNotification,
} from '@/api/endpoints'
import type { NotificationItem } from '@/api/types'
import { bjClock } from '@/utils/time'
import AppDialog from '@/components/ui/AppDialog.vue'

const queryClient = useQueryClient()
const dialogOpen = ref(false)
const editingId = ref<number | string | null>(null)
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')

const query = useQuery({ queryKey: ['notifications'], queryFn: getNotifications })
const rows = computed(() => query.data.value?.rows ?? [])
const users = computed(() => query.data.value?.users ?? [])

const form = reactive({
  title: '',
  content: '',
  noticeType: 'info',
  targetType: 'all',
  targetKeys: [] as string[],
})

function openCreate(): void {
  editingId.value = null
  form.title = ''
  form.content = ''
  form.noticeType = 'info'
  form.targetType = 'all'
  form.targetKeys = []
  dialogOpen.value = true
}

function openEdit(item: NotificationItem): void {
  editingId.value = item.id
  form.title = item.title
  form.content = item.content ?? item.body ?? ''
  form.noticeType = item.noticeType ?? 'info'
  form.targetType = item.targetType ?? 'all'
  form.targetKeys = item.targetKeys ?? []
  dialogOpen.value = true
}

async function save(): Promise<void> {
  if (!form.title.trim()) {
    message.value = '标题不能为空'
    messageTone.value = 'warn'
    return
  }
  try {
    if (editingId.value !== null) await updateNotification({ id: editingId.value, ...form })
    else await createNotification({ ...form })
    dialogOpen.value = false
    message.value = '通知已保存'
    messageTone.value = 'ok'
    await invalidate()
  } catch (err) {
    message.value = (err as Error).message || '保存失败'
    messageTone.value = 'bad'
  }
}

async function publish(item: NotificationItem): Promise<void> {
  await publishNotification(item.id)
  await invalidate()
}

async function unpublish(item: NotificationItem): Promise<void> {
  await unpublishNotification(item.id)
  await invalidate()
}

async function remove(item: NotificationItem): Promise<void> {
  if (!window.confirm(`确认删除通知「${item.title}」？`)) return
  await deleteNotification(item.id)
  await invalidate()
}

async function invalidate(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: ['notifications'] })
  await queryClient.invalidateQueries({ queryKey: ['member-notifications'] })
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
.form-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
</style>
