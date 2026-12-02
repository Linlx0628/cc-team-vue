<script setup lang="ts">
import { computed } from 'vue'

import { fmtPercent, quotaTone } from '@/utils/format'

const props = withDefaults(
  defineProps<{
    pct: number
    label?: string
    width?: number
    detail?: string
  }>(),
  { label: '', width: 92, detail: '' },
)

const tone = computed(() => quotaTone(props.pct))
const clamped = computed(() => Math.max(0, Math.min(100, props.pct)))
</script>

<template>
  <span class="quota" :title="`${pct.toFixed(1)}%${label ? ` · ${label}` : ''}`">
    <span class="quota-main">
      <span class="quota-track" :style="{ width: `${width}px` }">
        <span
          class="quota-fill"
          :class="tone"
          :style="{ width: clamped > 0 ? `max(${clamped}%, 4px)` : '0%' }"
        />
      </span>
      <span class="quota-value">{{ fmtPercent(pct) }}</span>
    </span>
    <span v-if="detail" class="quota-detail">{{ detail }}</span>
  </span>
</template>
