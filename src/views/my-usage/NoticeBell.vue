<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

import type { NotificationItem } from '@/api/types'
import { fmtStamp } from './helpers'

const props = defineProps<{ unread: number; items: NotificationItem[] }>()
const emit = defineEmits<{ readAll: []; openNotify: []; openItem: [item: NotificationItem] }>()

const open = ref(false)
const root = ref<HTMLElement | null>(null)

const recent = computed(() => props.items.slice(0, 8))

function kindLabel(item: NotificationItem): string {
  return item.noticeType === 'announcement' ? '公告' : '通知'
}

function toggle(): void {
  open.value = !open.value
}

function onDocumentClick(event: MouseEvent): void {
  if (!open.value) return
  const target = event.target as Node | null
  if (root.value && target && !root.value.contains(target)) open.value = false
}

onMounted(() => document.addEventListener('click', onDocumentClick))
onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick))
</script>

<template>
  <div ref="root" class="bell">
    <button
      class="btn btn-ghost btn-sm bell-btn"
      type="button"
      :aria-label="unread > 0 ? `通知，${unread} 条未读` : '通知'"
      :aria-expanded="open"
      @click="toggle"
    >
      通知<span v-if="unread > 0" class="bell-badge">{{ unread > 99 ? '99+' : unread }}</span>
    </button>

    <div v-if="open" class="bell-pop" role="dialog" aria-label="通知列表">
      <header class="bell-pop-head">
        <strong>通知</strong>
        <span v-if="unread > 0" class="bell-unread">{{ unread }} 条未读</span>
        <span v-else class="muted">已全部读完</span>
      </header>
      <ul class="bell-list">
        <li v-for="item in recent" :key="item.id">
          <button
            class="bell-item"
            :class="{ unread: !item.read }"
            type="button"
            @click="emit('openItem', item)"
          >
            <span class="bell-dot" :class="{ on: !item.read }" aria-hidden="true" />
            <span class="bell-main">
              <span class="bell-line">
                <span
                  class="bell-kind"
                  :class="item.noticeType === 'announcement' ? 'announce' : ''"
                >
                  {{ kindLabel(item) }}
                </span>
                <span class="bell-title">{{ item.title }}</span>
              </span>
              <span class="bell-time">{{ fmtStamp(item.createdAt) }}</span>
            </span>
          </button>
        </li>
        <li v-if="recent.length === 0" class="bell-empty">暂无通知</li>
      </ul>
      <footer class="bell-pop-foot">
        <button
          class="bell-foot-btn"
          type="button"
          :disabled="unread === 0"
          @click="emit('readAll')"
        >
          全部已读
        </button>
        <button class="bell-foot-btn accent" type="button" @click="emit('openNotify')">
          查看全部通知 →
        </button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.bell {
  position: relative;
}
.bell-btn {
  position: relative;
}
.bell-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  margin-left: 5px;
  border-radius: 8px;
  background: var(--red);
  color: #fff;
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
}
.bell-pop {
  position: absolute;
  right: 0;
  top: calc(100% + 8px);
  z-index: 30;
  width: 368px;
  max-width: calc(100vw - 32px);
  background: var(--surface);
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  box-shadow: 0 14px 34px rgba(24, 24, 22, 0.16);
  overflow: hidden;
}
.bell-pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
}
.bell-unread {
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
}
.bell-list {
  list-style: none;
  margin: 0;
  padding: 6px;
  max-height: 360px;
  overflow: auto;
}
.bell-item {
  display: flex;
  width: 100%;
  align-items: flex-start;
  gap: 10px;
  padding: 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.bell-item:hover {
  background: var(--surface-subtle);
}
.bell-item.unread {
  background: color-mix(in srgb, var(--accent) 6%, transparent);
}
.bell-item.unread:hover {
  background: color-mix(in srgb, var(--accent) 10%, transparent);
}
.bell-dot {
  width: 7px;
  height: 7px;
  margin-top: 6px;
  border-radius: 50%;
  background: transparent;
  flex: none;
}
.bell-dot.on {
  background: var(--accent);
}
.bell-main {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  flex: 1;
}
.bell-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.bell-kind {
  flex: none;
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid var(--border-strong);
  color: var(--dim);
  font-size: 10px;
  font-weight: 600;
}
.bell-kind.announce {
  border-color: color-mix(in srgb, var(--accent) 35%, transparent);
  background: var(--accent-soft);
  color: var(--accent-strong);
}
.bell-title {
  overflow: hidden;
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bell-time {
  color: var(--dim2);
  font-size: 11px;
}
.bell-empty {
  padding: 18px 12px;
  color: var(--dim2);
  text-align: center;
  font-size: 12px;
}
.bell-pop-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border-top: 1px solid var(--border);
}
.bell-foot-btn {
  border: 0;
  background: none;
  color: var(--dim);
  font-size: 12px;
  padding: 4px 6px;
  border-radius: 6px;
  cursor: pointer;
}
.bell-foot-btn:hover:not(:disabled) {
  background: var(--surface-subtle);
  color: var(--text);
}
.bell-foot-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.bell-foot-btn.accent {
  color: var(--accent);
  font-weight: 600;
}
@media (max-width: 760px) {
  .bell-pop {
    position: fixed;
    top: 62px;
    right: 12px;
    left: 12px;
    width: auto;
    max-width: none;
  }
}
</style>
