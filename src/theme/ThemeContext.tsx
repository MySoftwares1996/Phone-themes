import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { useLauncherSettings } from '../settings/LauncherSettings';
import { themeById, type LauncherTheme } from './themes';

const ThemeContext = createContext<LauncherTheme>(themeById(undefined));

/**
 * Provides the theme: the one passed in, or else the one chosen in the
 * launcher settings (so it must sit inside LauncherSettingsProvider).
 */
export function ThemeProvider({ theme, children }: { theme?: LauncherTheme; children: ReactNode }) {
  const { settings } = useLauncherSettings();
  const value = theme ?? themeById(settings.themeId);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): LauncherTheme {
  return useContext(ThemeContext);
}

/** Styles built from the current theme, rebuilt only when the theme changes. */
export function useThemedStyles<T>(make: (theme: LauncherTheme) => T): T {
  const theme = useTheme();
  return useMemo(() => make(theme), [make, theme]);
}
