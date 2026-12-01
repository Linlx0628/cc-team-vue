import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_THEME, STORAGE_KEY, THEMES, applyTheme, isThemeId, loadTheme, themeById } from './themes'

describe('theme registry', () => {
  const store = new Map<string, string>()

  beforeEach(() => {
    store.clear()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, String(value)),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
    })
    delete document.documentElement.dataset.theme
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('ships the five palettes with complete 50-900 ramps', () => {
    expect(THEMES.map((t) => t.id)).toEqual(['sage', 'baby-blue', 'rose', 'amber', 'lavender'])
    for (const theme of THEMES) {
      const levels = Object.values(theme.levels)
      expect(levels).toHaveLength(10)
      expect(new Set(levels).size).toBe(10)
      expect(theme.levels[300]).toMatch(/^#[0-9A-F]{6}$/i)
    }
  })

  it('defaults to sage and validates ids', () => {
    expect(DEFAULT_THEME).toBe('sage')
    expect(loadTheme()).toBe('sage')
    expect(isThemeId('lavender')).toBe(true)
    expect(isThemeId('midnight')).toBe(false)
    expect(themeById('rose').name).toBe('玫瑰粉')
  })

  it('applies the palette to html[data-theme] and persists it', () => {
    applyTheme('amber')
    expect(document.documentElement.dataset.theme).toBe('amber')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('amber')
    expect(loadTheme()).toBe('amber')
  })
})
