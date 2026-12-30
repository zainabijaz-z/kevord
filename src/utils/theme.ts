export type AppTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'kevord_theme';

export function getStoredTheme(): AppTheme {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyAppTheme(theme: AppTheme): void {
  const safeTheme: AppTheme = theme === 'dark' ? 'dark' : 'light';
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.theme = safeTheme;
    root.classList.toggle('dark', safeTheme === 'dark');
    root.style.colorScheme = safeTheme;
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, safeTheme);
  } catch {
    // Ignore storage errors (private browsing, quota)
  }
}
