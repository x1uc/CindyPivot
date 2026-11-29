export type ThemeMode = 'light' | 'dark'

const STORAGE_KEY = 'wb-theme'

export function useTheme() {
  const theme = useState<ThemeMode>('wb-theme-mode', () => 'light')
  const hydrated = useState<boolean>('wb-theme-hydrated', () => false)

  const applyTheme = (mode: ThemeMode, persist = true) => {
    theme.value = mode
    if (import.meta.client) {
      document.documentElement.dataset.theme = mode
      if (persist) {
        try {
          localStorage.setItem(STORAGE_KEY, mode)
        } catch {
          // Ignore storage errors in private browsing modes
        }
      }
    }
  }

  const initTheme = () => {
    if (!import.meta.client || hydrated.value) return
    hydrated.value = true
    const current = document.documentElement.dataset.theme
    if (current === 'dark' || current === 'light') {
      theme.value = current
      return
    }
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    applyTheme(prefersDark ? 'dark' : 'light', false)
  }

  const toggleTheme = () => {
    applyTheme(theme.value === 'dark' ? 'light' : 'dark', true)
  }

  return {
    theme,
    isDark: computed(() => theme.value === 'dark'),
    initTheme,
    toggleTheme,
    applyTheme
  }
}
