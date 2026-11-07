<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  status: 'ok' | 'error' | 'loading'
  label?: string
}>()

const text = computed(
  () => props.label ?? { ok: '正常', error: '异常', loading: '加载中' }[props.status],
)
</script>

<template>
  <span class="status-badge" :data-status="status">{{ text }}</span>
</template>

<style scoped>
.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 10px;
  border: 1px solid var(--color-line);
  border-radius: 999px;
  font-size: 12px;
  line-height: 20px;
  color: var(--color-muted);
  background: var(--color-surface);
}

.status-badge::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.status-badge[data-status='ok'] {
  color: var(--color-ok);
}

.status-badge[data-status='error'] {
  color: var(--color-danger);
}
</style>
