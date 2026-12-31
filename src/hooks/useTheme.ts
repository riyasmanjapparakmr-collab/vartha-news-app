import { useCallback, useEffect, useState } from 'react';

export type AppTheme = 'light' | 'dark' | 'sepia';

export const THEME_STORAGE_KEY = 'vartha-theme';

export const THEME_OPTIONS: {
  id: AppTheme;
  label: string;
  description: string;
  metaColor: string;
  swatchBg: string;
  swatchAccent: string;
  swatchDot: string;
}[] = [
  {
    id: 'light',
    label: 'Light',
    description: 'Editorial white & deep blue',
    metaColor: '#1B3B6F',
    swatchBg: '#FFFFFF',
    swatchAccent: '#1B3B6F',
    swatchDot: '#D97036',
  },
  {
    id: 'dark',
    label: 'Dark',
    description: 'Dark slate for night reading',
    metaColor: '#0F172A',
    swatchBg: '#182336',
    swatchAccent: '#60A5FA',
    swatchDot: '#F59E6B',
  },
  {
    id: 'sepia',
    label: 'Sepia',
    description: 'Warm paper cream newsprint',
    metaColor: '#F5EFE0',
    swatchBg: '#FBF7EE',
    swatchAccent: '#294A68',
    swatchDot: '#B85A28',
  },
];

function isValidTheme(value: unknown): value is AppTheme {
  return value === 'light' || value === 'dark' || value === 'sepia';
}

function readStoredTheme(): AppTheme {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isValidTheme(saved) ? saved : 'light';
  } catch {
    return 'light';
  }
}

export function applyThemeToDocument(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.style.colorScheme = theme === 'dark' ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  const opt = THEME_OPTIONS.find((t) => t.id === theme);
  if (meta && opt) {
    meta.setAttribute('content', opt.metaColor);
  }
}

export function useTheme(): {
  theme: AppTheme;
  setTheme: (next: AppTheme) => void;
} {
  const [theme, setThemeState] = useState<AppTheme>(() => readStoredTheme());

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const setTheme = useCallback((next: AppTheme) => {
    setThemeState(next);
    applyThemeToDocument(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage failures (e.g., restricted private mode)
    }
  }, []);

  return { theme, setTheme };
}
