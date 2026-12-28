import { useSyncExternalStore } from 'react';

import { LauncherKit } from '../../modules/launcher-kit';

/**
 * Settings kept one by one under a name of their own, because the Android side reads them too. Whatever shows one is
 * drawn again as soon as it changes, also on a page further down.
 */
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const readKept = (key: string) => LauncherKit?.getSetting(key) ?? '';

export function setKept(key: string, value: string) {
  LauncherKit?.setSetting(key, value);
  listeners.forEach((l) => l());
}

export function useKept(key: string) {
  const read = () => readKept(key);
  return useSyncExternalStore(subscribe, read, read);
}
