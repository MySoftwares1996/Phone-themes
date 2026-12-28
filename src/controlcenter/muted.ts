import { useSyncExternalStore } from 'react';

import { LauncherKit } from '../../modules/launcher-kit';

/** Apps whose notifications are left out of the Notification Center and the lock screen. They stay on the phone. */
const KEY = 'mutedApps';
export type Muted = { packageName: string; name: string };

let muted: readonly Muted[] | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

function load(): readonly Muted[] {
  try {
    const saved = JSON.parse(LauncherKit?.getSetting(KEY) || '[]') as Muted[];
    return Array.isArray(saved) ? saved.filter((m) => typeof m?.packageName === 'string') : [];
  } catch {
    return [];
  }
}
const get = () => (muted ??= load());

function save(next: readonly Muted[]) {
  muted = next;
  LauncherKit?.setSetting(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export const muteApp = (packageName: string, name: string) => save([...get().filter((m) => m.packageName !== packageName), { packageName, name }]);
export const unmuteApp = (packageName: string) => save(get().filter((m) => m.packageName !== packageName));
export const useMutedApps = () => useSyncExternalStore(subscribe, get);
