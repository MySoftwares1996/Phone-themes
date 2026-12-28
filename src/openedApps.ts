import { LauncherKit } from '../modules/launcher-kit';
import { reopenRecent } from './recents';

/** Saved under this name since the first version; keep it, or everyone's suggestions start again from nothing. */
const KEY = 'recentApps';
const MAX = 12;
const COUNTS = 'openCounts';

/** Packages opened from this launcher, newest first: what the app suggestions are made of. Never leaves the phone. */
export function getOpenedApps(): string[] {
  try {
    const raw = LauncherKit?.getSetting(KEY);
    const saved: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(saved) ? saved.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/** How many times each app was opened from this launcher. */
function getOpenCounts(): Record<string, number> {
  try {
    const raw = LauncherKit?.getSetting(COUNTS);
    const saved: unknown = raw ? JSON.parse(raw) : {};
    return saved && typeof saved === 'object' ? (saved as Record<string, number>) : {};
  } catch {
    return {};
  }
}

/** Most opened first; equal counts, the one opened last first; never opened, left in the order given. */
export function byUse<T extends { packageName: string }>(apps: T[]): T[] {
  const counts = getOpenCounts();
  const recent = getOpenedApps();
  const count = (a: T) => counts[a.packageName] ?? 0;
  const age = (a: T) => {
    const at = recent.indexOf(a.packageName);
    return at < 0 ? MAX : at;
  };
  return [...apps].sort((a, b) => count(b) - count(a) || age(a) - age(b));
}

export function recordAppOpened(packageName: string) {
  reopenRecent(packageName);
  const counts = getOpenCounts();
  counts[packageName] = (counts[packageName] ?? 0) + 1;
  LauncherKit?.setSetting(COUNTS, JSON.stringify(counts));
  const next = [packageName, ...getOpenedApps().filter((p) => p !== packageName)].slice(0, MAX);
  LauncherKit?.setSetting(KEY, JSON.stringify(next));
}
