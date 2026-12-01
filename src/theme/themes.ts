export type ThemeId = 'sage' | 'baby-blue' | 'rose' | 'amber' | 'lavender'

export interface ThemeDefinition {
  id: ThemeId
  name: string
  description: string
  swatch: string
  levels: Record<50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900, string>
}

export const THEMES: ThemeDefinition[] = [
  {
    id: 'sage',
    name: '鼠尾草绿',
    description: '沉稳、克制，适合长时间盯盘',
    swatch: '#3F7A3D',
    levels: {
      50: '#F4FBF2', 100: '#E7F4E1', 200: '#D2EAC9', 300: '#A8CBA0', 400: '#86B97D',
      500: '#6AA565', 600: '#52924F', 700: '#3F7A3D', 800: '#30612F', 900: '#214B21'
    }
  },
  {
    id: 'baby-blue',
    name: '湖泊蓝',
    description: '干净、清透，像湖面一样安静',
    swatch: '#1D4ED8',
    levels: {
      50: '#EEF6FF', 100: '#DBEAFE', 200: '#BFDBFE', 300: '#93C5FD', 400: '#60A5FA',
      500: '#3B82F6', 600: '#2563EB', 700: '#1D4ED8', 800: '#1E40AF', 900: '#172554'
    }
  },
  {
    id: 'rose',
    name: '玫瑰粉',
    description: '柔和、有温度，适合轻量审美',
    swatch: '#C92866',
    levels: {
      50: '#FEF2F6', 100: '#FDE1EC', 200: '#FCCADC', 300: '#F9A8C4', 400: '#F482A9',
      500: '#EC5E94', 600: '#DC3D7C', 700: '#C92866', 800: '#A91F54', 900: '#86193F'
    }
  },
  {
    id: 'amber',
    name: '琥珀暖黄',
    description: '暖色低饱和，夜间友好',
    swatch: '#C97415',
    levels: {
      50: '#FFF9EB', 100: '#FFF1D6', 200: '#FFE7B8', 300: '#FFD28A', 400: '#FFC464',
      500: '#FFB340', 600: '#F59E2B', 700: '#E6891D', 800: '#C97415', 900: '#9B5A0E'
    }
  },
  {
    id: 'lavender',
    name: '薰衣草紫',
    description: '冷静、专注，偏技术氛围',
    swatch: '#7D57E3',
    levels: {
      50: '#F6F4FF', 100: '#EEE8FF', 200: '#E3D9FF', 300: '#D8C9FF', 400: '#C6B3FF',
      500: '#AE95FF', 600: '#9675F4', 700: '#7D57E3', 800: '#623FCA', 900: '#4C2E9E'
    }
  }
]

export const DEFAULT_THEME: ThemeId = 'sage'
export const STORAGE_KEY = 'cc-team-theme'

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return !!value && THEMES.some((theme) => theme.id === value)
}

export function loadTheme(): ThemeId {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (isThemeId(stored)) return stored
  } catch {
    // localStorage unavailable (private mode); fall back silently.
  }
  return DEFAULT_THEME
}

export function applyTheme(id: ThemeId): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = id
  }
  try {
    localStorage.setItem(STORAGE_KEY, id)
  } catch {
    // ignore
  }
}

export function themeById(id: ThemeId): ThemeDefinition {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0]
}
