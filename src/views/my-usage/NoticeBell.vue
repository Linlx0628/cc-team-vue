<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

import type { NotificationItem } from '@/api/types'
import { fmtStamp } from './helpers'

const props = defineProps<{ unread: number; items: NotificationItem[] }>()
const emit = defineEmits<{ readAll: []; openNotify: []; openItem: [item: NotificationItem] }>()

const open = ref(false)
const root = ref<HTMLElement | null>(null)

const recent = computed(() => props.items.slice(0, 8))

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
        <span class="muted">{{ unread }} 条未读</span>
      </header>
      <ul class="bell-list">
        <li v-for="item in recent" :key="item.id" class="bell-item" :class="{ unread: !item.read }">
          <button class="link bell-title" type="button" @click="emit('openItem', item)">
            {{ item.title }}
          </button>
          <span class="muted mono">{{ fmtStamp(item.createdAt) }}</span>
        </li>
        <li v-if="recent.length === 0" class="muted bell-empty">暂无通知</li>
      </ul>
      <footer class="bell-pop-foot">
        <button
          class="btn btn-ghost btn-xs"
          type="button"
          :disabled="unread === 0"
          @click="emit('readAll')"
        >
          全部已读
        </button>
        <button class="btn btn-ghost btn-xs" type="button" @click="emit('openNotify')">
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
  width: 320px;
  max-width: calc(100vw - 32px);
  background: var(--surface);
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  box-shadow: 0 10px 28px rgba(24, 24, 22, 0.12);
  overflow: hidden;
}
.bell-pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
}
.bell-list {
  list-style: none;
  margin: 0;
  padding: 4px 0;
  max-height: 320px;
  overflow: auto;
}
.bell-item {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  font-size: 12px;
}
.bell-item.unread {
  background: var(--accent-soft);
}
.bell-title {
  text-align: left;
  color: var(--text);
  font-weight: 600;
}
.bell-empty {
  padding: 14px 12px;
  font-size: 12px;
}
.bell-pop-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border-top: 1px solid var(--border);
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
