import { useSyncExternalStore } from 'react';

import { LauncherKit } from '../modules/launcher-kit';
import { noted } from './support/errorLog';

/**
 * Apps muted for a while from a notification's options (1 hour, or until the end of today): their notifications
 * fold into "Less important" in the notification centre and stay off the lock screen until then. Android itself may
 * still play their sound: only the app's own settings can stop that.
 */
const KEY = 'mutedApps';
let muted: Record<string, number> | null = null;
const listeners = new Set<() => void>();

function load(): Record<string, number> {
  if (muted) return muted;
  try {
    const raw = LauncherKit?.getSetting(KEY);
    muted = raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    muted = {};
  }
  return muted;
}

function save(next: Record<string, number>) {
  muted = next;
  try {
    LauncherKit?.setSetting(KEY, JSON.stringify(next));
  } catch (e) {
    noted('notifyMute')(e); // keep it for this session
  }
  listeners.forEach((l) => l());
}

/** Mutes `packageName` until `until` (ms since epoch). */
export function muteApp(packageName: string, until: number) {
  save({ ...load(), [packageName]: until });
}

export function unmuteApp(packageName: string) {
  const { [packageName]: _gone, ...rest } = load();
  save(rest);
}

/** Midnight tonight. */
export function endOfToday(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(24, 0, 0, 0);
  return d.getTime();
}

/** Whether the app is muted right now. */
export function isMuted(packageName: string, now = Date.now()): boolean {
  const until = load()[packageName];
  return !!until && until > now;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** The muted apps, re-rendering when one is muted or unmuted. */
export function useMutedApps(): Record<string, number> {
  return useSyncExternalStore(subscribe, load, load);
}
