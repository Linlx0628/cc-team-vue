<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>通知管理</h1>
        <p class="page-sub">站内通知：发布后成员在「我的用量 → 通知」中查看。</p>
      </div>
      <div class="card-tools">
        <span class="badge badge-ok">已发布 {{ publishedCount }}</span>
        <span class="badge badge-plain">草稿 {{ rows.length - publishedCount }}</span>
        <button class="btn btn-primary btn-sm" type="button" @click="openCreate">新建通知</button>
      </div>
    </header>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">通知列表</div>
          <div class="card-hint">草稿仅管理员可见；发布后立即出现在成员端。</div>
        </div>
      </header>

      <div class="table-wrap">
        <table class="table notices-table">
          <thead>
            <tr>
              <th>标题</th>
              <th class="nowrap">类型</th>
              <th class="nowrap">状态</th>
              <th class="nowrap">创建时间</th>
              <th class="nowrap right">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in rows" :key="item.id">
              <td class="notice-title" :title="item.title">{{ item.title }}</td>
              <td>
                <span class="badge badge-plain">{{ typeLabel(item.noticeType ?? item.kind) }}</span>
              </td>
              <td>
                <span
                  class="badge"
                  :class="item.status === 'published' ? 'badge-ok' : 'badge-plain'"
                >
                  {{ item.status === 'published' ? '已发布' : '草稿' }}
                </span>
              </td>
              <td class="mono-sm nowrap">{{ item.createdAt ? bjClock(item.createdAt) : '—' }}</td>
              <td>
                <div class="row-actions">
                  <button class="btn btn-ghost btn-sm" type="button" @click="openEdit(item)">
                    编辑
                  </button>
                  <button
                    v-if="item.status !== 'published'"
                    class="btn btn-sm"
                    type="button"
                    @click="publish(item)"
                  >
                    发布
                  </button>
                  <button
                    v-else
                    class="btn btn-ghost btn-sm"
                    type="button"
                    @click="unpublish(item)"
                  >
                    下架
                  </button>
                  <button class="btn btn-danger btn-sm" type="button" @click="remove(item)">
                    删除
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="query.isPending.value">
              <td colspan="5" class="table-empty">正在加载通知…</td>
            </tr>
            <tr v-else-if="rows.length === 0">
              <td colspan="5" class="table-empty">
                还没有通知。点击右上角「新建通知」撰写第一条站内通知。
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p v-if="message" class="notice notice-msg" :class="noticeClass">{{ message }}</p>
    </section>

    <AppDialog
      :open="dialogOpen"
      :title="editingId ? '编辑通知' : '新建通知'"
      width="640px"
      @close="closeDialog"
    >
      <div class="form-stack">
        <label class="field">
          <span class="label">标题</span>
          <input v-model="form.title" class="input" placeholder="例如：周末维护窗口" />
        </label>
        <label class="field">
          <span class="label">正文（Markdown）</span>
          <textarea
            v-model="form.content"
            class="textarea"
            rows="8"
            placeholder="支持 Markdown：**加粗**、列表、链接"
          />
        </label>
        <div class="form-grid two">
          <label class="field">
            <span class="label">类型</span>
            <select v-model="form.noticeType" class="select">
              <option value="info">普通</option>
              <option value="maintenance">维护</option>
              <option value="warning">警告</option>
            </select>
          </label>
          <label class="field">
            <span class="label">目标</span>
            <select v-model="form.targetType" class="select">
              <option value="all">全部成员</option>
              <option value="selected">指定成员</option>
            </select>
          </label>
        </div>
        <label v-if="form.targetType === 'selected'" class="field">
          <span class="label">指定成员（可多选）</span>
          <select v-model="form.targetKeys" class="select" multiple size="6">
            <option v-for="user in users" :key="user.key" :value="user.key">
              {{ user.username }}
            </option>
          </select>
          <small class="hint">按住 ⌘ / Ctrl 可多选；未选择成员时按「全部成员」处理。</small>
        </label>
        <p v-if="formError" class="notice notice-bad">{{ formError }}</p>
      </div>
      <template #footer>
        <span class="grow" />
        <button class="btn" type="button" @click="closeDialog">取消</button>
        <button class="btn btn-primary" type="button" :disabled="saving" @click="save">
          {{ saving ? '保存中…' : '保存' }}
        </button>
      </template>
    </AppDialog>
  </div>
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
const saving = ref(false)
const formError = ref('')
const publishedCount = computed(
  () => rows.value.filter((item) => item.status === 'published').length,
)
const noticeClass = computed(() =>
  messageTone.value === 'bad'
    ? 'notice-bad'
    : messageTone.value === 'warn'
      ? 'notice-warn'
      : 'notice-accent',
)

function typeLabel(value?: string | null): string {
  const map: Record<string, string> = {
    info: '普通',
    maintenance: '维护',
    warning: '警告',
  }
  return value ? (map[value] ?? value) : '普通'
}

function closeDialog(): void {
  dialogOpen.value = false
  formError.value = ''
}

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
  formError.value = ''
  dialogOpen.value = true
}

function openEdit(item: NotificationItem): void {
  editingId.value = item.id
  form.title = item.title
  form.content = item.content ?? item.body ?? ''
  form.noticeType = item.noticeType ?? 'info'
  form.targetType = item.targetType ?? 'all'
  form.targetKeys = item.targetKeys ?? []
  formError.value = ''
  dialogOpen.value = true
}

async function save(): Promise<void> {
  if (!form.title.trim()) {
    formError.value = '标题不能为空'
    message.value = '标题不能为空'
    messageTone.value = 'warn'
    return
  }
  if (saving.value) return
  saving.value = true
  formError.value = ''
  try {
    if (editingId.value !== null) await updateNotification({ id: editingId.value, ...form })
    else await createNotification({ ...form })
    dialogOpen.value = false
    message.value = '通知已保存'
    messageTone.value = 'ok'
    await invalidate()
  } catch (err) {
    formError.value = (err as Error).message || '保存失败'
    message.value = formError.value
    messageTone.value = 'bad'
  } finally {
    saving.value = false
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
.notices-table {
  table-layout: fixed;
}

.notices-table th:nth-child(2),
.notices-table th:nth-child(3) {
  width: 96px;
}

.notices-table th:nth-child(4) {
  width: 148px;
}

.notices-table th:nth-child(5) {
  width: 232px;
}

.notice-title {
  overflow: hidden;
  font-weight: 550;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.notice-msg {
  margin-top: 12px;
}

.form-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

@media (width < 1024px) {
  .form-grid.two {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
