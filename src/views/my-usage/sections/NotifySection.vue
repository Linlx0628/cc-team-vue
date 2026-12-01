<template>
  <section class="section">
    <div class="grid-2">
      <article class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">通知偏好</h2>
            <p class="card-hint">告警与日报会按以下渠道推送，邮箱用于代码评审通知</p>
          </div>
          <label class="check-line"
            ><input v-model="form.enabled" type="checkbox" /> 启用通知</label
          >
        </header>
        <label class="field">
          <span>邮箱</span>
          <input
            v-model.trim="form.email"
            class="input"
            type="email"
            placeholder="name@example.com"
          />
        </label>
        <label class="field">
          <span>飞书 Webhook</span>
          <input
            v-model.trim="form.feishuWebhook"
            class="input"
            placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/…"
          />
        </label>
        <label class="field">
          <span>钉钉 Webhook</span>
          <input v-model.trim="form.dingtalkWebhook" class="input" />
        </label>
        <label class="field">
          <span>企业微信 Webhook</span>
          <input v-model.trim="form.wecomWebhook" class="input" />
        </label>
        <label class="field">
          <span>Server 酱 SendKey</span>
          <input v-model.trim="form.serverchanSendKey" class="input" />
        </label>
        <div class="grid-2">
          <label class="field">
            <span>Bark Server</span>
            <input v-model.trim="form.barkServer" class="input" />
          </label>
          <label class="field">
            <span>Bark Device Key</span>
            <input v-model.trim="form.barkDeviceKey" class="input" />
          </label>
        </div>
        <div class="form-actions">
          <button class="btn btn-primary" :disabled="busy" @click="save">保存通知偏好</button>
          <button class="btn btn-ghost btn-sm" :disabled="busy" @click="test('feishu')">
            测试飞书
          </button>
          <button class="btn btn-ghost btn-sm" :disabled="busy" @click="test('email')">
            测试邮箱
          </button>
        </div>
        <p
          v-if="message"
          class="notice"
          :class="messageTone === 'ok' ? '' : `notice-${messageTone}`"
        >
          {{ message }}
        </p>
      </article>

      <article class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">站内通知</h2>
            <p class="card-hint">管理员发布的通知与个人消息</p>
          </div>
          <div class="card-tools">
            <span v-if="unread" class="badge badge-warn">{{ unread }} 未读</span>
            <button class="btn btn-ghost btn-sm" :disabled="!unread || busy" @click="readAll">
              全部已读
            </button>
          </div>
        </header>
        <ul class="notify-list">
          <li
            v-for="item in notifications"
            :key="item.id"
            class="notify-item"
            :class="{ unread: !item.read, open: expandedId === String(item.id) }"
            @click="toggleDetail(item)"
          >
            <div class="row-between notify-head">
              <strong>{{ item.title }}</strong>
              <span class="notify-meta">
                <span class="muted mono">{{ fmtStamp(item.createdAt) }}</span>
                <span class="notify-toggle">{{ expandedId === String(item.id) ? '收起' : '查看详情' }}</span>
              </span>
            </div>
            <template v-if="expandedId === String(item.id)">
              <div v-if="detailLoadingId === String(item.id)" class="muted small">加载中…</div>
              <div
                v-else-if="detailContent(item)"
                class="notify-body md-lite"
                v-html="renderMarkdownLite(detailContent(item))"
              />
              <p v-else class="muted small">该通知只有标题，没有正文。</p>
            </template>
            <p v-else class="notify-preview">{{ previewText(item) }}</p>
            <button
              v-if="!item.read"
              class="btn btn-ghost btn-xs"
              @click.stop="readOne(item.id)"
            >
              标为已读
            </button>
          </li>
          <li v-if="notifications.length === 0" class="empty">暂无站内通知</li>
        </ul>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'

import type { MemberNotifyPrefs, NotificationItem } from '@/api/types'
import {
  getMyNotification,
  getMyNotifications,
  getMyNotify,
  readMyNotifications,
  saveMyNotify,
  testMyNotify,
} from '@/api/endpoints'
import { fmtStamp } from '../helpers'
import { renderMarkdownLite } from '@/utils/md-lite'
import { usePageVisible } from '@/app/usePageVisible'

const queryClient = useQueryClient()
const { pageVisible } = usePageVisible()

const notifyQuery = useQuery({ queryKey: ['my-notify'], queryFn: getMyNotify })
const notifyListQuery = useQuery({
  queryKey: ['my-notifications'],
  queryFn: () => getMyNotifications(false),
  refetchInterval: computed(() => (pageVisible.value ? 60_000 : false)),
})

const form = reactive<MemberNotifyPrefs>({
  enabled: true,
  email: '',
  feishuWebhook: '',
  dingtalkWebhook: '',
  wecomWebhook: '',
  serverchanSendKey: '',
  barkServer: '',
  barkDeviceKey: '',
})

const busy = ref(false)
const expandedId = ref('')
const detailLoadingId = ref('')
const details = reactive<Record<string, NotificationItem>>({})
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')

type MemberNotification = NotificationItem & { readAt?: string | null }

const notifications = computed<NotificationItem[]>(() => {
  const items = (notifyListQuery.data.value?.items ?? []) as MemberNotification[]
  return items.map((item) => ({
    ...item,
    createdAt: item.createdAt || item.publishedAt || '',
    read: item.read ?? Boolean(item.readAt),
  }))
})
const unread = computed(
  () =>
    notifyListQuery.data.value?.unread ?? notifications.value.filter((item) => !item.read).length,
)

function hydrate(): void {
  const data = notifyQuery.data.value
  if (!data) return
  form.enabled = data.enabled ?? true
  form.email = String(data.email ?? '')
  form.feishuWebhook = String(data.feishuWebhook ?? '')
  form.dingtalkWebhook = String(data.dingtalkWebhook ?? '')
  form.wecomWebhook = String(data.wecomWebhook ?? '')
  form.serverchanSendKey = String(data.serverchanSendKey ?? '')
  form.barkServer = String(data.barkServer ?? '')
  form.barkDeviceKey = String(data.barkDeviceKey ?? '')
}
watch(notifyQuery.data, hydrate, { immediate: true })

async function refresh(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: ['my-notify'] })
  await queryClient.invalidateQueries({ queryKey: ['my-notifications'] })
  hydrate()
}

async function save(): Promise<void> {
  busy.value = true
  try {
    await saveMyNotify({ ...form })
    message.value = '通知偏好已保存'
    messageTone.value = 'ok'
    await refresh()
  } catch (err) {
    message.value = (err as Error).message
    messageTone.value = 'bad'
  } finally {
    busy.value = false
  }
}

async function test(channel: string): Promise<void> {
  busy.value = true
  try {
    const result = await testMyNotify(channel)
    message.value = result.message ?? (result.ok ? '测试消息已发送' : '测试失败')
    messageTone.value = result.ok ? 'ok' : 'bad'
  } catch (err) {
    message.value = (err as Error).message
    messageTone.value = 'bad'
  } finally {
    busy.value = false
  }
}

async function readAll(): Promise<void> {
  await readMyNotifications({ all: true })
  await queryClient.invalidateQueries({ queryKey: ['my-notifications'] })
}

function detailContent(item: NotificationItem): string {
  const detail = details[String(item.id)] ?? item
  return String(detail.content ?? detail.body ?? '')
}

function previewText(item: NotificationItem): string {
  const raw = String(item.content ?? item.body ?? '').replace(/\s+/g, ' ').trim()
  if (!raw) return '点击查看详情'
  return raw.length > 80 ? `${raw.slice(0, 80)}…` : raw
}

async function toggleDetail(item: NotificationItem): Promise<void> {
  const id = String(item.id)
  if (expandedId.value === id) {
    expandedId.value = ''
    return
  }
  expandedId.value = id
  if (!details[id]) {
    detailLoadingId.value = id
    try {
      const result = await getMyNotification(item.id)
      if (result.item) details[id] = result.item
    } catch {
      /* 保留列表已带内容 */
    } finally {
      detailLoadingId.value = ''
    }
  }
  if (!item.read) {
    await readOne(item.id)
  }
}

async function readOne(id: number | string): Promise<void> {
  await readMyNotifications({ ids: [id] })
  await queryClient.invalidateQueries({ queryKey: ['my-notifications'] })
}
</script>

<style scoped>
.notify-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.notify-item {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px 12px;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}
.notify-item:hover {
  border-color: var(--border-strong);
}
.notify-item.open {
  border-color: var(--accent);
}
.notify-head {
  align-items: center;
}
.notify-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
}
.notify-toggle {
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}
.notify-preview {
  margin: 6px 0 0;
  color: var(--dim);
  font-size: 12.5px;
  line-height: 1.6;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.notify-item.unread {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.notify-body {
  white-space: pre-wrap;
  font-size: 13px;
  margin: 6px 0;
}
.form-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 4px;
}
.notify-list {
  max-height: 560px;
  overflow-y: auto;
  padding-right: 2px;
}
.notify-item .muted {
  font-size: 11.5px;
}
@media (max-width: 760px) {
  .notify-list {
    max-height: none;
  }
}

.md-lite :deep(p) {
  margin: 0 0 6px;
}
.md-lite :deep(h1),
.md-lite :deep(h2),
.md-lite :deep(h3) {
  margin: 8px 0 4px;
  font-size: 14px;
}
.md-lite :deep(ul),
.md-lite :deep(ol) {
  margin: 4px 0 8px;
  padding-left: 20px;
}
.md-lite :deep(blockquote) {
  margin: 6px 0;
  padding-left: 10px;
  border-left: 2px solid var(--line-strong);
  color: var(--muted);
}
.md-lite :deep(pre) {
  background: var(--bg-soft);
  padding: 8px 10px;
  border-radius: 8px;
  overflow-x: auto;
}
.md-lite :deep(code) {
  font-family: var(--font-mono);
  font-size: 12px;
}
.md-lite :deep(a) {
  color: var(--accent);
  text-decoration: underline;
}
</style>
