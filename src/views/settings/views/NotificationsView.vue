<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>通知管理</h1>
        <p class="page-sub">
          创建 Markdown 站内信：通知进入成员「我的用量 → 通知」；公告会在成员进入用户中心时强制弹窗，仅阅读后关闭。
        </p>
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
          <colgroup>
            <col />
            <col class="col-type" />
            <col class="col-target" />
            <col class="col-status" />
            <col class="col-time" />
            <col class="col-ops" />
          </colgroup>
          <thead>
            <tr>
              <th>标题</th>
              <th>类型</th>
              <th>目标</th>
              <th>状态</th>
              <th>创建时间</th>
              <th class="right">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in rows" :key="item.id">
              <td class="notice-title" :title="item.title">{{ item.title }}</td>
              <td>
                <span
                  class="badge"
                  :class="noticeTypeOf(item) === 'announcement' ? 'badge-info' : 'badge-plain'"
                >
                  {{ noticeTypeLabel(item) }}
                </span>
              </td>
              <td class="notice-target" :title="targetLabel(item)">
                {{ targetLabel(item) }}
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
              <td colspan="6" class="table-empty">正在加载通知…</td>
            </tr>
            <tr v-else-if="rows.length === 0">
              <td colspan="6" class="table-empty">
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
      width="680px"
      @close="closeDialog"
    >
      <div class="form-stack">
        <label class="field">
          <span class="label">标题 <em class="req">*</em></span>
          <input
            v-model="form.title"
            class="input"
            maxlength="100"
            placeholder="一句话说明这条通知的事"
          />
        </label>
        <div class="form-grid two">
          <label class="field">
            <span class="label">类型</span>
            <select v-model="form.noticeType" class="select">
              <option value="notice">通知（铃铛列表）</option>
              <option value="announcement">公告（进入用户中心强制弹窗 + 铃铛）</option>
            </select>
            <small class="hint">
              {{
                form.noticeType === 'announcement'
                  ? '公告会在成员进入用户中心时强制弹窗，只有点击「我已阅读」后不再显示；适合停机通知、制度变更。'
                  : '通知只进入成员的通知铃铛，不打扰页面。'
              }}
            </small>
          </label>
          <label class="field">
            <span class="label">接收对象</span>
            <select v-model="form.targetType" class="select">
              <option value="all">全员</option>
              <option value="user">指定成员</option>
            </select>
          </label>
        </div>
        <div v-if="form.targetType === 'user'" class="field">
          <span class="label">选择成员 <em class="req">*</em></span>
          <div class="member-picker">
            <label v-for="user in users" :key="user.key" class="member-check">
              <input
                type="checkbox"
                :checked="form.targetKeys.includes(user.key ?? '')"
                @change="toggleTarget(user.key ?? '')"
              />
              <span>{{ user.username || user.key }}</span>
            </label>
            <span v-if="users.length === 0" class="muted">暂无成员</span>
          </div>
          <small class="hint">可多选；保存后修改名单需先下架再编辑。</small>
        </div>
        <label class="field">
          <span class="label">正文（Markdown） <em class="req">*</em></span>
          <textarea
            v-model="form.content"
            class="textarea"
            rows="8"
            placeholder="支持 Markdown：**加粗**、列表、链接"
          />
        </label>
        <p v-if="formError" class="notice notice-bad">{{ formError }}</p>
      </div>
      <template #footer>
        <span class="grow" />
        <button class="btn" type="button" @click="closeDialog">取消</button>
        <button class="btn btn-primary" type="button" :disabled="saving" @click="save">
          {{ saving ? '保存中…' : '保存草稿' }}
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

const query = useQuery({ queryKey: ['notifications'], queryFn: getNotifications })
const rows = computed(() => query.data.value?.rows ?? [])
const users = computed(() => query.data.value?.users ?? [])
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

const userNames = computed(() => {
  const map = new Map<string, string>()
  for (const user of users.value) if (user.key) map.set(user.key, user.username || user.key)
  return map
})

/** 兼容历史数据：info/maintenance/warning 视为通知。 */
function noticeTypeOf(item: NotificationItem): 'notice' | 'announcement' {
  return (item.noticeType ?? item.kind) === 'announcement' ? 'announcement' : 'notice'
}

function noticeTypeLabel(item: NotificationItem): string {
  return noticeTypeOf(item) === 'announcement' ? '公告' : '通知'
}

function targetLabel(item: NotificationItem): string {
  if ((item.targetType ?? 'all') !== 'user') return '全员'
  const keys = item.targetKeys ?? []
  if (keys.length === 0) return '全员'
  const names = keys.map((key) => userNames.value.get(key) ?? key)
  return names.length <= 2
    ? names.join('、')
    : `${names.slice(0, 2).join('、')} 等 ${names.length} 人`
}

const form = reactive({
  title: '',
  content: '',
  noticeType: 'notice' as 'notice' | 'announcement',
  targetType: 'all' as 'all' | 'user',
  targetKeys: [] as string[],
})

function resetForm(): void {
  form.title = ''
  form.content = ''
  form.noticeType = 'notice'
  form.targetType = 'all'
  form.targetKeys = []
  formError.value = ''
}

function openCreate(): void {
  editingId.value = null
  resetForm()
  dialogOpen.value = true
}

function openEdit(item: NotificationItem): void {
  editingId.value = item.id
  form.title = item.title
  form.content = item.content ?? item.body ?? ''
  form.noticeType = noticeTypeOf(item)
  form.targetType = (item.targetType ?? 'all') === 'user' ? 'user' : 'all'
  form.targetKeys = [...(item.targetKeys ?? [])]
  formError.value = ''
  dialogOpen.value = true
}

function toggleTarget(key: string): void {
  const index = form.targetKeys.indexOf(key)
  if (index >= 0) form.targetKeys.splice(index, 1)
  else form.targetKeys.push(key)
}

function closeDialog(): void {
  dialogOpen.value = false
  formError.value = ''
}

async function save(): Promise<void> {
  if (!form.title.trim()) {
    formError.value = '标题不能为空'
    message.value = '标题不能为空'
    messageTone.value = 'warn'
    return
  }
  if (!form.content.trim()) {
    formError.value = '正文不能为空'
    message.value = '正文不能为空'
    messageTone.value = 'warn'
    return
  }
  if (form.targetType === 'user' && form.targetKeys.length === 0) {
    formError.value = '选择「指定成员」时至少选择一名成员'
    message.value = formError.value
    messageTone.value = 'warn'
    return
  }
  if (saving.value) return
  saving.value = true
  formError.value = ''
  const payload = {
    title: form.title.trim(),
    content: form.content,
    noticeType: form.noticeType,
    targetType: form.targetType,
    targetKeys: form.targetType === 'user' ? form.targetKeys : [],
  }
  try {
    if (editingId.value !== null) await updateNotification({ id: editingId.value, ...payload })
    else await createNotification(payload)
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
  min-width: 700px;
}
.col-type {
  width: 76px;
}
.col-target {
  width: 120px;
}
.col-status {
  width: 72px;
}
.col-time {
  width: 120px;
}
.col-ops {
  width: 196px;
}
.notice-title,
.notice-target {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.notice-title {
  font-weight: 550;
}
.row-actions {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
}
.notice-msg {
  margin-top: 12px;
}
.form-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.req {
  color: var(--red);
  font-style: normal;
}
.member-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  max-height: 156px;
  overflow: auto;
  padding: 8px 10px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
}
.member-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  cursor: pointer;
}
@media (max-width: 1024px) {
  .notices-table {
    min-width: 680px;
  }
}
</style>
