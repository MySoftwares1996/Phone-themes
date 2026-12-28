import { useSyncExternalStore } from 'react';

import { LauncherKit } from '../modules/launcher-kit';
import { getOpenedApps } from './openedApps';
import { noted } from './support/errorLog';

/**
 * The launcher's own recent apps screen. Android shows a home app neither other apps' screens nor the phone's own
 * recents, so this is the list of apps opened from the launcher, newest first.
 */
/** The built-in Dialer's place in the list (the same name as on the Android side). */
export const DIALER_ID = 'launcherkit.dialer';
const CLOSED = 'recentsClosed';
const LOCKED = 'recentsLocked';
const CLOSED_AT = 'recentsClosedAt';

function closedAt(): Record<string, number> {
  try {
    const saved: unknown = JSON.parse(LauncherKit?.getSetting(CLOSED_AT) || '{}');
    return saved && typeof saved === 'object' ? (saved as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function read(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(LauncherKit?.getSetting(key) || '[]');
    return Array.isArray(saved) ? saved.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}
const write = (key: string, list: string[]) => LauncherKit?.setSetting(key, JSON.stringify(list));

/** What the screen lists. Closed ones stay out until opened again; the app suggestions still count them. */
export function recentPackages(): string[] {
  // With Usage access: everything used lately, wherever it was opened from.
  const used = LauncherKit?.hasUsageAccess?.() ? (LauncherKit.getUsedApps?.() ?? []) : [];
  if (used.length) {
    const at = closedAt();
    return used.filter((u) => u.at > (at[u.packageName] ?? 0)).map((u) => u.packageName);
  }
  const closed = read(CLOSED);
  return getOpenedApps().filter((p) => !closed.includes(p));
}

export const lockedRecents = () => read(LOCKED);

/** Android's list goes back one day: an app closed before that needs no remembering. */
const FORGET_MS = 2 * 24 * 3600_000;

export function closeRecent(packageName: string) {
  write(CLOSED, [...read(CLOSED).filter((p) => p !== packageName), packageName]);
  const now = Date.now();
  const lately = Object.entries(closedAt()).filter(([, at]) => now - at < FORGET_MS);
  LauncherKit?.setSetting(CLOSED_AT, JSON.stringify({ ...Object.fromEntries(lately), [packageName]: now }));
}

/** Everything but the locked ones. */
export function closeAllRecents() {
  const locked = read(LOCKED);
  recentPackages()
    .filter((p) => !locked.includes(p))
    .forEach(closeRecent);
}

export function toggleLocked(packageName: string) {
  const locked = read(LOCKED);
  write(LOCKED, locked.includes(packageName) ? locked.filter((p) => p !== packageName) : [...locked, packageName]);
}

/** An app opened again is back on the list. */
export function reopenRecent(packageName: string) {
  const closed = read(CLOSED);
  if (closed.includes(packageName)) write(CLOSED, closed.filter((p) => p !== packageName));
}

let open = false;
const listeners = new Set<() => void>();
function setOpen(next: boolean) {
  if (open === next) return;
  open = next;
  listeners.forEach((l) => l());
}
export const showRecents = () => setOpen(true);
export const hideRecents = () => setOpen(false);

let askedByPhone = 0;
let asked = 0;
/** The phone's own recents screen was opened: ours goes in its place. */
export function showRecentsForPhone() {
  askedByPhone = Date.now();
  // Kept in the problem report: without it there is no telling whether the phone's screen was noticed.
  noted('Recents')(new Error('asked to show in place of the phone screen'));
  asked += 1;
  // Already open (an app was opened from a notification meanwhile): shown afresh, with the list as it is now.
  if (open) listeners.forEach((l) => l());
  else setOpen(true);
  // Two frames on, ours is on screen.
  requestAnimationFrame(() => requestAnimationFrame(() => LauncherKit?.recentsShown?.()));
}
/** Home pressed. Closing the phone's screen sends one of its own just after: that one must not close ours. */
export function hideRecentsForHome() {
  if (Date.now() - askedByPhone < 1500) return noted('Recents')(new Error('kept open through a Home press'));
  setOpen(false);
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useRecentsOpen = () => useSyncExternalStore(subscribe, () => open);
/** How many times the phone asked for the screen: a new number, a new list. */
export const useRecentsAsked = () => useSyncExternalStore(subscribe, () => asked);
