<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'

const props = withDefaults(defineProps<{ open: boolean; title: string; width?: string }>(), {
  width: '',
})
const emit = defineEmits<{ close: [] }>()

function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
}

watch(
  () => props.open,
  (open) => {
    if (open) window.addEventListener('keydown', onKey)
    else window.removeEventListener('keydown', onKey)
  },
)

onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="dlg-overlay" @click.self="emit('close')">
      <section
        class="dlg-card"
        :style="width ? { maxWidth: width } : {}"
        role="dialog"
        aria-modal="true"
      >
        <header class="dlg-head">
          <div class="grow">
            <h2>{{ title }}</h2>
            <slot name="sub" />
          </div>
          <div class="dlg-tools">
            <slot name="tools" />
            <button
              class="btn btn-ghost btn-sm"
              type="button"
              aria-label="关闭"
              @click="emit('close')"
            >
              关闭
            </button>
          </div>
        </header>
        <div class="dlg-body">
          <slot />
        </div>
        <footer v-if="$slots.footer" class="dlg-foot">
          <slot name="footer" />
        </footer>
      </section>
    </div>
  </Teleport>
</template>
