import { createContext, useContext } from 'react';

import { theme, type LauncherTheme } from './themes';

const ThemeContext = createContext<LauncherTheme>(theme);

/** Draws everything below it with other colours (the app screen uses dark text on its light sheet). */
export const ThemeProvider = ThemeContext.Provider;

export function useTheme(): LauncherTheme {
  return useContext(ThemeContext);
}
