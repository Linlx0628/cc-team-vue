<script setup lang="ts">
import { computed } from 'vue'
import { RouterView, useRoute } from 'vue-router'

import AppShell from '@/components/layout/AppShell.vue'
import ToastHost from '@/components/ui/ToastHost.vue'

const route = useRoute()
const layout = computed(() => route.meta.layout ?? 'app')
</script>

<template>
  <AppShell v-if="layout === 'app'">
    <RouterView />
  </AppShell>
  <RouterView v-else />
  <ToastHost />
</template>
