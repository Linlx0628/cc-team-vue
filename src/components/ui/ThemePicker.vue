<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { THEMES, type ThemeId } from '@/theme/themes'
import { useThemeStore } from '@/stores/theme'

const theme = useThemeStore()
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const popRef = ref<HTMLElement | null>(null)
const popStyle = ref<Record<string, string>>({})

const current = computed(() => theme.theme())

function positionPopover() {
  const trigger = triggerRef.value
  if (!trigger) return
  const rect = trigger.getBoundingClientRect()
  const width = Math.min(300, window.innerWidth - 24)
  const height = popRef.value?.offsetHeight || 330
  const left = Math.min(Math.max(12, rect.left), window.innerWidth - width - 12)
  let top = rect.bottom + 8
  if (top + height > window.innerHeight - 12) top = Math.max(12, rect.top - height - 8)
  popStyle.value = { left: `${left}px`, top: `${top}px` }
}

function toggle() {
  open.value = !open.value
  if (open.value) void nextTick(positionPopover)
}

function close() {
  open.value = false
}

function onViewportChange() {
  if (open.value) positionPopover()
}

function choose(id: ThemeId) {
  theme.setTheme(id)
  open.value = false
}

function onDocumentClick(event: MouseEvent) {
  if (!open.value) return
  const target = event.target as Node | null
  if (root.value && target && !root.value.contains(target) && !(popRef.value && popRef.value.contains(target))) close()
}

onMounted(() => {
  document.addEventListener('mousedown', onDocumentClick)
  window.addEventListener('resize', onViewportChange)
  window.addEventListener('scroll', onViewportChange, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocumentClick)
  window.removeEventListener('resize', onViewportChange)
  window.removeEventListener('scroll', onViewportChange, true)
})
</script>

<template>
  <div ref="root" class="theme-picker">
    <button
      ref="triggerRef"
      class="theme-trigger"
      type="button"
      :aria-expanded="open"
      aria-label="切换主题配色"
      @click="toggle"
    >
      <span class="theme-dot" :style="{ background: current.swatch }" />
      <span class="theme-label">{{ current.name }}</span>
      <span class="theme-caret" aria-hidden="true">▾</span>
    </button>

    <Teleport to="body">
      <div
        v-if="open"
        ref="popRef"
        class="theme-pop"
        :style="popStyle"
        role="menu"
        aria-label="选择主题"
      >
      <div class="theme-pop-head">
        <strong>主题配色</strong>
        <span>仅影响当前浏览器</span>
      </div>
      <button
        v-for="item in THEMES"
        :key="item.id"
        class="theme-option"
        :class="{ active: item.id === theme.current }"
        type="button"
        role="menuitemradio"
        :aria-checked="item.id === theme.current"
        @click="choose(item.id)"
      >
        <span class="theme-option-dot" :style="{ background: item.swatch }" />
        <span class="theme-option-text">
          <strong>{{ item.name }}</strong>
          <small>{{ item.description }}</small>
        </span>
        <span class="theme-option-swatches">
          <i v-for="level in [100, 300, 500, 700]" :key="level" :style="{ background: item.levels[level as 100 | 300 | 500 | 700] }" />
        </span>
        <span v-if="item.id === theme.current" class="theme-check">✓</span>
        </button>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.theme-picker { position: relative; }
.theme-trigger {
  display: inline-flex; align-items: center; gap: 7px;
  border: 1px solid var(--border); background: var(--surface);
  color: var(--text); border-radius: 999px; padding: 4px 10px 4px 7px;
  font: inherit; font-size: 12px; cursor: pointer; line-height: 1.6;
}
.theme-trigger:hover { border-color: var(--border-strong); background: var(--surface-subtle); }
.theme-dot { width: 12px; height: 12px; border-radius: 50%; box-shadow: inset 0 0 0 1px rgb(0 0 0 / 12%); }
.theme-caret { color: var(--dim); font-size: 10px; }
.theme-pop {
  position: fixed; z-index: 90;
  width: 300px; max-width: calc(100vw - 24px); padding: 10px; border-radius: 12px;
  border: 1px solid var(--border); background: var(--surface);
  box-shadow: var(--shadow-pop);
}
.theme-pop-head { display: flex; justify-content: space-between; align-items: baseline; padding: 4px 6px 8px; border-bottom: 1px solid var(--border); }
.theme-pop-head strong { font-size: 12.5px; }
.theme-pop-head span { color: var(--dim2); font-size: 11px; }
.theme-option {
  width: 100%; display: flex; align-items: center; gap: 9px;
  padding: 8px 7px; border: 0; border-radius: 8px; background: transparent;
  font: inherit; text-align: left; cursor: pointer; color: var(--text);
}
.theme-option:hover { background: var(--surface-subtle); }
.theme-option.active { background: var(--accent-soft); }
.theme-option-dot { width: 14px; height: 14px; border-radius: 50%; flex: none; box-shadow: inset 0 0 0 1px rgb(0 0 0 / 12%); }
.theme-option-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1; }
.theme-option-text strong { font-size: 12.5px; }
.theme-option-text small { color: var(--dim); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.theme-option-swatches { display: inline-flex; gap: 2px; flex: none; }
.theme-option-swatches i { width: 9px; height: 18px; border-radius: 2px; display: block; }
.theme-check { width: 16px; color: var(--accent); font-weight: 700; flex: none; }
</style>
