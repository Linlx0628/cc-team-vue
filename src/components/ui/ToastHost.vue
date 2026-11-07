<script setup lang="ts">
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
</script>

<template>
  <div class="toast-wrap" role="status" aria-live="polite">
    <div
      v-for="toast in ui.toasts"
      :key="toast.id"
      class="toast"
      :class="{ error: toast.kind === 'error' }"
      @click="ui.closeToast(toast.id)"
    >
      {{ toast.message }}
    </div>
  </div>
</template>
