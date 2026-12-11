/**
 * Theme definitions for the launcher.
 *
 * Every theme follows the same `LauncherTheme` shape, so new themes can be
 * added (or shipped over-the-air via EAS Update) without touching the UI code.
 */

/**
 * glass: clear iOS 26 "liquid glass" panes over a blurred background.
 * soft: matte "soft UI" (neumorphic) surfaces that look gently raised out of,
 * or pressed into, the background, lit from the top left.
 */
export type ThemeStyle = 'glass' | 'soft';

export type Palette = {
  /** Main text and icons. */
  text: string;
  textMuted: string;
  /** Hints, placeholders, disabled. */
  textFaint: string;
  iconBackground: string;
  /** Color of tinted icons. */
  iconForeground: string;
  dockBackground: string;
  searchBackground: string;
  accent: string;
  /** Text and icons on the accent color. */
  onAccent: string;
  /** Soft UI surface: the same color as the background, so shadows shape it. */
  surface: string;
  /** Soft UI highlight (top left) and shadow (bottom right). */
  shadowLight: string;
  shadowDark: string;
  /** Subtle fill for inactive controls, chips and fields. */
  fill: string;
  fillStrong: string;
  /** Hairlines between rows. */
  separator: string;
  /** Laid over the blurred home screen behind sheets. */
  scrim: string;
  /** The same, over another app (no blur there on older phones). */
  scrimOverApp: string;
  /** "White glass": the active state of flashlight-style toggles. */
  light: string;
  /** Text and icons on `light`. */
  onLight: string;
  sliderTrack: string;
  sliderFill: string;
  /** Slider icon once the fill covers it. */
  sliderIcon: string;
  /** Pop-up menus and dialogs. */
  menu: string;
};

export type LauncherTheme = {
  id: string;
  name: string;
  style: ThemeStyle;
  /** Wallpaper gradient, top to bottom. */
  wallpaper: [string, string, ...string[]];
  statusBar: 'light' | 'dark';
  /** Tint of the blur behind sheets. */
  blurTint: 'dark' | 'light';
  colors: Palette;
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
  name: 'Glass',
  style: 'glass',
  wallpaper: ['#1E2A3A', '#2E4057', '#4F6D7A'],
  statusBar: 'light',
  blurTint: 'dark',
  colors: {
    text: '#FFFFFF',
    textMuted: 'rgba(255,255,255,0.7)',
    textFaint: 'rgba(255,255,255,0.45)',
    iconBackground: 'rgba(255,255,255,0.16)',
    iconForeground: '#FFFFFF',
    dockBackground: 'rgba(255,255,255,0.12)',
    searchBackground: 'rgba(255,255,255,0.14)',
    accent: '#8FD3FE',
    onAccent: '#0B1B2B',
    surface: 'rgba(255,255,255,0.12)',
    shadowLight: 'rgba(255,255,255,0)',
    shadowDark: 'rgba(0,0,0,0)',
    fill: 'rgba(255,255,255,0.14)',
    fillStrong: 'rgba(255,255,255,0.22)',
    separator: 'rgba(255,255,255,0.18)',
    scrim: 'rgba(0,0,0,0.12)',
    scrimOverApp: 'rgba(0,0,0,0.38)',
    light: '#FFFFFF',
    onLight: '#1C1C1E',
    sliderTrack: 'rgba(255,255,255,0.08)',
    sliderFill: 'rgba(255,255,255,0.92)',
    sliderIcon: '#8E8E93',
    menu: 'rgba(28,32,46,0.96)',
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

/** Light soft UI: pale blue-grey surfaces raised and pressed by soft light and shade. */
export const softTheme: LauncherTheme = {
  id: 'soft',
  name: 'Soft',
  style: 'soft',
  wallpaper: ['#E9EDF3', '#E3E8EF', '#DDE3EB'],
  statusBar: 'dark',
  blurTint: 'light',
  colors: {
    text: '#2F3B52',
    textMuted: '#66738A',
    textFaint: '#9AA5B5',
    iconBackground: '#E3E8EF',
    iconForeground: '#4F6283',
    dockBackground: '#E3E8EF',
    searchBackground: '#E3E8EF',
    accent: '#4F7DF3',
    onAccent: '#FFFFFF',
    surface: '#E3E8EF',
    shadowLight: 'rgba(255,255,255,0.95)',
    shadowDark: 'rgba(158,172,194,0.75)',
    fill: 'rgba(47,59,82,0.06)',
    fillStrong: 'rgba(47,59,82,0.12)',
    separator: 'rgba(47,59,82,0.10)',
    scrim: 'rgba(227,232,239,0.82)',
    scrimOverApp: 'rgba(227,232,239,0.9)',
    light: '#FFFFFF',
    onLight: '#2F3B52',
    sliderTrack: 'rgba(47,59,82,0.05)',
    sliderFill: '#4F7DF3',
    sliderIcon: '#FFFFFF',
    menu: '#E3E8EF',
  },
  radius: {
    icon: 18,
    dock: 30,
  },
  font: {
    clockSize: 72,
    clockWeight: '300',
  },
};

export const themes: Record<string, LauncherTheme> = {
  [softTheme.id]: softTheme,
  [simpleTheme.id]: simpleTheme,
};

export const defaultTheme = softTheme;

export function themeById(id: string | undefined): LauncherTheme {
  return (id && themes[id]) || defaultTheme;
}
