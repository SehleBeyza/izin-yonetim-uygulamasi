export type ThemeId =
  | 'yellow-coffee'
  | 'cream-latte'
  | 'midnight-cyan'
  | 'royal-violet'
  | 'rose-aurora'

export interface ThemeOption {
  id: ThemeId
  name: string
  swatches: [string, string]
}

export const THEME_STORAGE_KEY = 'izin_yonetim_theme'

export const THEMES: ThemeOption[] = [
  {
    id: 'yellow-coffee',
    name: 'Pastel Sarı & Kahve',
    swatches: ['#f6d979', '#6b472a'],
  },
  {
    id: 'cream-latte',
    name: 'Açık Krem & Latte',
    swatches: ['#fae28c', '#c8a378'],
  },
  {
    id: 'midnight-cyan',
    name: 'Gece Turkuaz',
    swatches: ['#38bdf8', '#0f3d4c'],
  },
  {
    id: 'royal-violet',
    name: 'Mor Cam',
    swatches: ['#a78bfa', '#3b1f6e'],
  },
  {
    id: 'rose-aurora',
    name: 'Gül & Kehribar',
    swatches: ['#fda4af', '#6b2c40'],
  },
]

export function getInitialTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    if (saved && THEMES.some((t) => t.id === saved)) {
      return saved as ThemeId
    }
  } catch {
    // ignore storage errors
  }
  return 'yellow-coffee'
}
