<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{ size?: number; inverse?: boolean }>(), {
  size: 30,
  inverse: false,
})
const bg = computed(() => (props.inverse ? '#f4fbf2' : 'var(--accent)'))
const fg = computed(() => (props.inverse ? '#1e5c43' : '#fff'))
</script>

<template>
  <svg
    class="brand-svg"
    :width="size"
    :height="size"
    viewBox="0 0 40 40"
    role="img"
    aria-label="CC-Team AI网关系统"
  >
    <rect width="40" height="40" rx="11" :fill="bg" />
    <g fill="none" :stroke="fg" stroke-linecap="round" stroke-linejoin="round">
      <path d="M11 13.5h6.2M11 20h6.2M11 26.5h6.2" stroke-width="2.1" opacity="0.92" />
      <path d="M17.2 13.5 21 20l-3.8 6.5M17.2 20H21" stroke-width="2.1" opacity="0.92" />
      <circle cx="11" cy="13.5" r="1.5" :fill="fg" stroke="none" />
      <circle cx="11" cy="20" r="1.5" :fill="fg" stroke="none" />
      <circle cx="11" cy="26.5" r="1.5" :fill="fg" stroke="none" />
      <path d="M22 20h7.6M26.7 17.2 29.9 20l-3.2 2.8" stroke-width="2.1" />
    </g>
  </svg>
</template>

<style scoped>
.brand-svg {
  display: block;
  flex: 0 0 auto;
}
</style>
