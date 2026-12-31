import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { onStatusChanged } from './changeEvents';

/**
 * Whether the launcher should go easy: Android's Battery saver is on, or the phone runs hot (Android reports
 * its heat level). Shared by the whole launcher (one reading for everyone). Like an iPhone in Low Power Mode or
 * when it warms up, the launcher then stops the blur behind its sheets and checks the phone less often;
 * all of it comes back when Battery saver goes off and the phone has cooled down.
 */

/** Android's "moderate" heat level: from here on the phone itself starts slowing down to cool off. */
const HOT = 2;

// Often enough to notice the phone warming up within a minute, rare enough to cost nothing.
const CHECK_MS = 30 * 1000;

let saving = false;
/** Battery saver alone, however warm the phone is. */
let saver = false;
let started = false;
const listeners = new Set<() => void>();

function read() {
  try {
    const status = LauncherKit?.getPhoneStatus();
    const next = !!status?.powerSave || (status?.thermal ?? 0) >= HOT;
    if (next !== saving || !!status?.powerSave !== saver) {
      saving = next;
      saver = !!status?.powerSave;
      listeners.forEach((l) => l());
    }
  } catch {
    // Keep the last reading.
  }
}

function start() {
  if (started || !LauncherKit) return;
  started = true;
  read();
  // Switched in the phone's quick settings or Settings while the launcher was away: read on the way back.
  AppState.addEventListener('change', (s) => s === 'active' && read());
  // Android says at once when Battery saver is switched.
  onStatusChanged(read);
  setInterval(() => AppState.currentState === 'active' && read(), CHECK_MS);
}

/** Battery saver on right now (as last read). */
function isPowerSave(): boolean {
  start();
  return saving;
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Battery saver on, kept up to date in a component. */
export function usePowerSave(): boolean {
  return useSyncExternalStore(subscribe, isPowerSave, () => false);
}

const isSaver = () => {
  start();
  return saver;
};

/** Android's own Battery saver alone: with it Android stops blurring what is behind a window, at once. */
export function useBatterySaver(): boolean {
  return useSyncExternalStore(subscribe, isSaver, () => false);
}
