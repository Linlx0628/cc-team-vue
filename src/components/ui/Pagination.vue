<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ page: number; pageSize: number; total: number }>()
const emit = defineEmits<{ change: [page: number] }>()

const pages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))
const from = computed(() => (props.total === 0 ? 0 : (props.page - 1) * props.pageSize + 1))
const to = computed(() => Math.min(props.total, props.page * props.pageSize))

function go(next: number): void {
  const target = Math.max(1, Math.min(pages.value, next))
  if (target !== props.page) emit('change', target)
}
</script>

<template>
  <div class="row-between small muted" style="padding: 8px 2px">
    <span>第 {{ from }}–{{ to }} 条，共 {{ total }} 条</span>
    <span class="row" style="gap: 4px">
      <button class="btn btn-sm" type="button" :disabled="page <= 1" @click="go(page - 1)">
        上一页
      </button>
      <span class="mono-sm">{{ page }} / {{ pages }}</span>
      <button class="btn btn-sm" type="button" :disabled="page >= pages" @click="go(page + 1)">
        下一页
      </button>
    </span>
  </div>
</template>
