<script setup lang="ts">
import { computed } from 'vue'

import { fmtPercent, quotaTone } from '@/utils/format'

const props = withDefaults(
  defineProps<{
    pct: number
    label?: string
    width?: number
  }>(),
  { label: '', width: 92 },
)

const tone = computed(() => quotaTone(props.pct))
const clamped = computed(() => Math.max(0, Math.min(100, props.pct)))
</script>

<template>
  <span class="quota" :title="`${pct.toFixed(1)}%${label ? ` · ${label}` : ''}`">
    <span class="quota-track" :style="{ width: `${width}px` }">
      <span class="quota-fill" :class="tone" :style="{ width: `${clamped}%` }" />
    </span>
    <span class="quota-value">{{ fmtPercent(pct) }}</span>
  </span>
</template>
