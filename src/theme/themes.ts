/**
 * Theme definitions for the launcher.
 *
 * Every theme follows the same `LauncherTheme` shape, so new themes can be
 * added (or shipped over-the-air via EAS Update) without touching the UI code.
 */
export type LauncherTheme = {
  id: string;
  name: string;
  /** Wallpaper gradient, top to bottom. */
  wallpaper: [string, string, ...string[]];
  statusBar: 'light' | 'dark';
  colors: {
    text: string;
    textMuted: string;
    iconBackground: string;
    iconForeground: string;
    dockBackground: string;
    searchBackground: string;
    accent: string;
  };
  radius: {
    icon: number;
    dock: number;
  };
  font: {
    clockSize: number;
    clockWeight: '200' | '300' | '400' | '600';
  };
};

export const simpleTheme: LauncherTheme = {
  id: 'simple',
  name: 'Simple',
  wallpaper: ['#1E2A3A', '#2E4057', '#4F6D7A'],
  statusBar: 'light',
  colors: {
    text: '#FFFFFF',
    textMuted: 'rgba(255,255,255,0.7)',
    iconBackground: 'rgba(255,255,255,0.16)',
    iconForeground: '#FFFFFF',
    dockBackground: 'rgba(255,255,255,0.12)',
    searchBackground: 'rgba(255,255,255,0.14)',
    accent: '#8FD3FE',
  },
  radius: {
    icon: 18,
    dock: 28,
  },
  font: {
    clockSize: 72,
    clockWeight: '200',
  },
};

export const themes: Record<string, LauncherTheme> = {
  [simpleTheme.id]: simpleTheme,
};

export const defaultTheme = simpleTheme;
