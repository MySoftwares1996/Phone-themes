import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { onStatusChanged } from '../hooks/changeEvents';

/** The colours follow the phone's own dark theme (Display › Dark theme), read from the system; dark until known. */
let light = false;
const listeners = new Set<() => void>();

function readSystem() {
  let dark: unknown;
  try {
    dark = LauncherKit?.getControlStatus()?.darkTheme;
  } catch {
    // keep the last reading
  }
  if (typeof dark !== 'boolean' || dark === !light) return;
  light = !dark;
  listeners.forEach((l) => l());
}

readSystem();
AppState.addEventListener('change', (s) => s === 'active' && readSystem());
onStatusChanged(readSystem);

/** True while the Pixel colours are the light ones. */
export function isLightScheme() {
  return light;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** The same, and a redraw when it changes (the phone's dark theme switched). */
export function useLightScheme() {
  return useSyncExternalStore(subscribe, isLightScheme, isLightScheme);
}
