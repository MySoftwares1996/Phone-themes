import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { onStatusChanged } from '../hooks/changeEvents';

/** Light or dark Pixel colours: follow the phone (Auto), or always one of them. */
export type SchemeChoice = 'auto' | 'light' | 'dark';

let choice: SchemeChoice = 'auto';
/** Only the Pixel design has a light scheme; the iPhone look is always dark. */
let pixel = true;
/** The phone's own dark theme (Display › Dark theme), read from the system; dark until known. */
let systemDark = true;
let light = false;
const listeners = new Set<() => void>();

function readSystem() {
  try {
    const dark = LauncherKit?.getControlStatus()?.darkTheme;
    if (typeof dark === 'boolean') systemDark = dark;
  } catch {
    // keep the last reading
  }
}

function recompute() {
  const next = pixel && (choice === 'auto' ? !systemDark : choice === 'light');
  if (next === light) return;
  light = next;
  listeners.forEach((l) => l());
}

readSystem();
recompute();
AppState.addEventListener('change', (s) => {
  if (s !== 'active') return;
  readSystem();
  recompute();
});
onStatusChanged(() => {
  readSystem();
  recompute();
});

/** Set from the saved settings (Settings › Design, and its Colours). */
export function setSchemeChoice(next: SchemeChoice | undefined, pixelDesign: boolean) {
  choice = next ?? 'auto';
  pixel = pixelDesign;
  recompute();
}

/** True while the Pixel colours are the light ones. */
export function isLightScheme() {
  return light;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** The same, and a redraw when it changes (the phone's dark theme switched, or the choice). */
export function useLightScheme() {
  return useSyncExternalStore(subscribe, isLightScheme, isLightScheme);
}
