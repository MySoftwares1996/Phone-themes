import { LauncherKit } from '../modules/launcher-kit';

const KEY = 'recentApps';
const MAX = 12;

/** Packages opened from the launcher, most recent first (for "Suggested apps"). */
export function getRecentApps(): string[] {
  try {
    const raw = LauncherKit?.getSetting(KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function recordAppOpened(packageName: string) {
  const next = [packageName, ...getRecentApps().filter((p) => p !== packageName)].slice(0, MAX);
  LauncherKit?.setSetting(KEY, JSON.stringify(next));
}

/** Takes one app off the Recents list. It does not close the app or touch its data. */
export function removeRecentApp(packageName: string) {
  LauncherKit?.setSetting(KEY, JSON.stringify(getRecentApps().filter((p) => p !== packageName)));
}

/** Empties the Recents list (only the list; no app is closed and nothing is deleted). */
export function clearRecentApps() {
  LauncherKit?.setSetting(KEY, '[]');
}
