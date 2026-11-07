import { defineStore } from 'pinia'
import { ref } from 'vue'

export type ToastKind = 'ok' | 'error'

export interface ToastItem {
  id: number
  message: string
  kind: ToastKind
}

let toastSeq = 0

export const useUiStore = defineStore('ui', () => {
  const toasts = ref<ToastItem[]>([])
  const sidebarOpen = ref(false)

  function toast(message: string, kind: ToastKind = 'ok'): void {
    const id = ++toastSeq
    toasts.value.push({ id, message, kind })
    window.setTimeout(() => {
      toasts.value = toasts.value.filter((item) => item.id !== id)
    }, 2300)
  }

  function closeToast(id: number): void {
    toasts.value = toasts.value.filter((item) => item.id !== id)
  }

  function toggleSidebar(): void {
    sidebarOpen.value = !sidebarOpen.value
  }

  return { toasts, sidebarOpen, toast, closeToast, toggleSidebar }
})
