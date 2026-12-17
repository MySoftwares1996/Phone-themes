import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';

/**
 * Whether Android's Battery saver is on, shared by the whole launcher (one reading for everyone). Like an
 * iPhone's Low Power Mode, the launcher then stops its animations and live wallpaper and checks the phone
 * less often; all of it comes back when Battery saver goes off.
 */

const CHECK_MS = 30 * 1000;

let saving = false;
let started = false;
const listeners = new Set<() => void>();

function read() {
  try {
    const next = !!LauncherKit?.getControlStatus?.()?.powerSave;
    if (next !== saving) {
      saving = next;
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
  setInterval(() => AppState.currentState === 'active' && read(), CHECK_MS);
}

/** Battery saver on right now (as last read). */
export function isPowerSave(): boolean {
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

/**
 * For a loop that checks the phone on a timer: true on the ticks to skip while Battery saver is on, so it checks
 * half as often (every other tick). Give each loop its own counter: `const slow = slowTicks();` then
 * `if (slow()) return;` at the top of the tick.
 */
export function slowTicks(): () => boolean {
  let n = 0;
  return () => isPowerSave() && n++ % 2 === 1;
}
