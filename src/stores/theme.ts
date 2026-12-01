import { defineStore } from 'pinia'
import { ref } from 'vue'
import { applyTheme, loadTheme, themeById, type ThemeDefinition, type ThemeId } from '@/theme/themes'

export const useThemeStore = defineStore('theme', () => {
  const current = ref<ThemeId>(loadTheme())

  function setTheme(id: ThemeId): void {
    current.value = id
    applyTheme(id)
  }

  function theme(): ThemeDefinition {
    return themeById(current.value)
  }

  applyTheme(current.value)
  return { current, setTheme, theme }
})
