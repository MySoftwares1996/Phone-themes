import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { onStatusChanged } from '../hooks/changeEvents';

/** Settings > Appearance: always light, always dark, or as the phone's own dark theme is (Display › Dark theme). */
export const THEME_MODES = ['light', 'dark', 'auto'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

let mode: ThemeMode = 'auto';
let systemDark: boolean | undefined;
let light = false;
const listeners = new Set<() => void>();
const phoneListeners = new Set<() => void>();

/** Read again on the way back too: the Night routine changes it while the app is away. */
function readMode() {
  try {
    const saved = LauncherKit?.getSetting('themeMode');
    mode = saved === 'light' || saved === 'dark' ? saved : 'auto';
  } catch {
    // as it was
  }
}

function apply() {
  const next = mode === 'light' || (mode === 'auto' && systemDark === false);
  if (next === light) return;
  light = next;
  listeners.forEach((l) => l());
}

function readSystem() {
  readMode();
  try {
    const dark: unknown = LauncherKit?.getPhoneStatus()?.darkTheme;
    if (typeof dark === 'boolean' && dark !== systemDark) {
      systemDark = dark;
      phoneListeners.forEach((l) => l());
    }
  } catch {
    // keep the last reading
  }
  apply();
}

export function themeMode() {
  return mode;
}

export function setThemeMode(next: ThemeMode) {
  mode = next;
  LauncherKit?.setSetting('themeMode', next);
  apply();
}

readSystem();
AppState.addEventListener('change', (s) => s === 'active' && readSystem());
onStatusChanged(readSystem);

/** True while the Pixel colours are the light ones. */
export function isLightScheme() {
  return light;
}

/**
 * The phone's own dark theme; undefined where it does not say. useColorScheme() can't be asked for it: the launcher is dark
 * throughout, so that says "dark" on every phone.
 */
export function usePhoneDark() {
  return useSyncExternalStore((l) => { phoneListeners.add(l); return () => void phoneListeners.delete(l); }, () => systemDark, () => systemDark);
}

/** Told of every change, in the order asked: colour tables register before the screens that draw with them. */
export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** The same, and a redraw when it changes (the phone's dark theme switched). */
export function useLightScheme() {
  return useSyncExternalStore(subscribe, isLightScheme, isLightScheme);
}
