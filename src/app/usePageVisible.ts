import { onBeforeUnmount, onMounted, ref } from 'vue'

/** 页面可见性（document.hidden），用于轮询暂停。 */
export function usePageVisible() {
  const pageVisible = ref(typeof document !== 'undefined' ? !document.hidden : true)
  function update(): void {
    pageVisible.value = !document.hidden
  }
  onMounted(() => document.addEventListener('visibilitychange', update))
  onBeforeUnmount(() => document.removeEventListener('visibilitychange', update))
  return { pageVisible }
}
