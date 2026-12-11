import { createContext, useContext, type ReactNode } from 'react';

import { defaultTheme, type LauncherTheme } from './themes';

const ThemeContext = createContext<LauncherTheme>(defaultTheme);

export function ThemeProvider({
  theme = defaultTheme,
  children,
}: {
  theme?: LauncherTheme;
  children: ReactNode;
}) {
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): LauncherTheme {
  return useContext(ThemeContext);
}
