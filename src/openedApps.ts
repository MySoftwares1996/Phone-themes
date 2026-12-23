import { LauncherKit } from '../modules/launcher-kit';

/** Saved under this name since the first version; keep it, or everyone's suggestions start again from nothing. */
const KEY = 'recentApps';
const MAX = 12;

/** Packages opened from this launcher, newest first: what the app suggestions are made of. Never leaves the phone. */
export function getOpenedApps(): string[] {
  try {
    const raw = LauncherKit?.getSetting(KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function recordAppOpened(packageName: string) {
  const next = [packageName, ...getOpenedApps().filter((p) => p !== packageName)].slice(0, MAX);
  LauncherKit?.setSetting(KEY, JSON.stringify(next));
}
