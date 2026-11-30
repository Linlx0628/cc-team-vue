<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string
    value: string
    sub?: string
    hint?: string
    tone?: 'default' | 'ok' | 'warn' | 'bad'
  }>(),
  { sub: '', hint: '', tone: 'default' },
)
</script>

<template>
  <article class="metric-card" :title="hint || sub || undefined">
    <div class="metric-label">{{ label }}</div>
    <div
      class="metric-value"
      :style="{
        color:
          tone === 'bad'
            ? 'var(--red)'
            : tone === 'warn'
              ? 'var(--orange)'
              : tone === 'ok'
                ? 'var(--accent)'
                : undefined,
      }"
    >
      {{ value }}
    </div>
    <div v-if="sub" class="metric-sub">{{ sub }}</div>
  </article>
</template>
