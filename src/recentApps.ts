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

const HIDDEN_KEY = 'recentHidden';

function getHidden(): string[] {
  try {
    const raw = LauncherKit?.getSetting(HIDDEN_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

/** Whether this build can read apps used outside the launcher, and the user has allowed it. */
export function usageAccessState(): 'unavailable' | 'needs-access' | 'on' {
  if (!LauncherKit?.getRecentPackages || !LauncherKit.hasUsageAccess) return 'unavailable';
  try {
    return LauncherKit.hasUsageAccess() ? 'on' : 'needs-access';
  } catch {
    return 'unavailable';
  }
}

/**
 * The Recent apps list: what Android's usage history says (when allowed), then the apps opened from
 * this launcher, without duplicates and without the ones the user took off the list.
 */
export function getRecentList(): string[] {
  const hidden = new Set(getHidden());
  let fromPhone: string[] = [];
  if (usageAccessState() === 'on') {
    try {
      fromPhone = LauncherKit?.getRecentPackages?.(20) ?? [];
    } catch {
      fromPhone = [];
    }
  }
  return [...new Set([...fromPhone, ...getRecentApps()])].filter((p) => !hidden.has(p)).slice(0, 20);
}

export function recordAppOpened(packageName: string) {
  const hidden = getHidden();
  if (hidden.includes(packageName)) {
    LauncherKit?.setSetting(HIDDEN_KEY, JSON.stringify(hidden.filter((p) => p !== packageName)));
  }
  const next = [packageName, ...getRecentApps().filter((p) => p !== packageName)].slice(0, MAX);
  LauncherKit?.setSetting(KEY, JSON.stringify(next));
}

/** Takes one app off the Recents list. It does not close the app or touch its data. */
export function removeRecentApp(packageName: string) {
  LauncherKit?.setSetting(KEY, JSON.stringify(getRecentApps().filter((p) => p !== packageName)));
  // Apps found in the phone's usage history stay off the list until they are opened from here again.
  LauncherKit?.setSetting(HIDDEN_KEY, JSON.stringify([...new Set([...getHidden(), packageName])]));
}

/** Empties the Recents list (only the list; no app is closed and nothing is deleted). */
export function clearRecentApps() {
  const all = getRecentList();
  LauncherKit?.setSetting(KEY, '[]');
  LauncherKit?.setSetting(HIDDEN_KEY, JSON.stringify([...new Set([...getHidden(), ...all])]));
}
