/**
 * Theme definitions for the launcher.
 *
 * Every theme follows the same `LauncherTheme` shape, so new themes can be
 * added (or shipped over-the-air via EAS Update) without touching the UI code.
 */
export type LauncherTheme = {
  id: string;
  name: string;
  /** Wallpaper preset (theme/wallpapers) this theme brings with it. */
  wallpaperId: string;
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

type Spec = {
  id: string;
  name: string;
  wallpaperId: string;
  accent: string;
  icon: number;
  dock: number;
  clockSize: number;
  clockWeight: LauncherTheme['font']['clockWeight'];
};

/** Every theme shares the same glass look; they differ in color, shape and type. */
function make(s: Spec): LauncherTheme {
  return {
    id: s.id,
    name: s.name,
    wallpaperId: s.wallpaperId,
    statusBar: 'light',
    colors: {
      text: '#FFFFFF',
      textMuted: 'rgba(255,255,255,0.7)',
      iconBackground: 'rgba(255,255,255,0.16)',
      iconForeground: '#FFFFFF',
      dockBackground: 'rgba(255,255,255,0.12)',
      searchBackground: 'rgba(255,255,255,0.14)',
      accent: s.accent,
    },
    radius: { icon: s.icon, dock: s.dock },
    font: { clockSize: s.clockSize, clockWeight: s.clockWeight },
  };
}

export const simpleTheme = make({ id: 'simple', name: 'Simple', wallpaperId: 'default', accent: '#8FD3FE', icon: 18, dock: 28, clockSize: 72, clockWeight: '200' });

const LIST: LauncherTheme[] = [
  simpleTheme,
  make({ id: 'midnight', name: 'Midnight', wallpaperId: 'midnight', accent: '#8E9BFF', icon: 16, dock: 24, clockSize: 76, clockWeight: '200' }),
  make({ id: 'ocean', name: 'Ocean', wallpaperId: 'ocean', accent: '#6FE3F0', icon: 20, dock: 30, clockSize: 72, clockWeight: '300' }),
  make({ id: 'aurora', name: 'Aurora', wallpaperId: 'aurora', accent: '#7CF2C9', icon: 24, dock: 32, clockSize: 72, clockWeight: '200' }),
  make({ id: 'sunset', name: 'Sunset', wallpaperId: 'sunset', accent: '#FFB38A', icon: 28, dock: 34, clockSize: 78, clockWeight: '300' }),
  make({ id: 'rose', name: 'Rose', wallpaperId: 'rose', accent: '#FF9DBB', icon: 22, dock: 30, clockSize: 72, clockWeight: '300' }),
  make({ id: 'forest', name: 'Forest', wallpaperId: 'forest', accent: '#A5E08F', icon: 14, dock: 22, clockSize: 70, clockWeight: '400' }),
  make({ id: 'mono', name: 'Mono', wallpaperId: 'graphite', accent: '#FFFFFF', icon: 10, dock: 16, clockSize: 68, clockWeight: '600' }),
];

export const themes: Record<string, LauncherTheme> = Object.fromEntries(LIST.map((t) => [t.id, t]));
export const themeList = LIST;
export const defaultTheme = simpleTheme;

export function getTheme(id: string | undefined): LauncherTheme {
  return (id && themes[id]) || defaultTheme;
}

const pixelCache = new Map<string, LauncherTheme>();

/**
 * The theme as the chosen design draws it. Pixel keeps the theme's colours and wallpaper but uses Material
 * shapes: round app icons, a borderless dock and a lighter, left-aligned clock.
 */
export function themeFor(id: string | undefined, design: 'pixel' | 'ios'): LauncherTheme {
  const base = getTheme(id);
  if (design !== 'pixel') return base;
  let t = pixelCache.get(base.id);
  if (!t) {
    t = { ...base, radius: { icon: 28, dock: 28 }, font: { clockSize: base.font.clockSize, clockWeight: '400' } };
    pixelCache.set(base.id, t);
  }
  return t;
}
