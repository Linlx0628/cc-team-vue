<script setup lang="ts">
withDefaults(defineProps<{ text?: string; hint?: string }>(), {
  text: '暂无数据',
  hint: '',
})
</script>

<template>
  <div class="empty">
    <div>{{ text }}</div>
    <div v-if="hint" class="hint" style="margin-top: 4px">{{ hint }}</div>
  </div>
</template>
