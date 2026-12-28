import { useCallback, useSyncExternalStore } from 'react';

import { loadScreens, saveForAll, type LockConfig } from './config';

/** The saved lock screens, for the pages of Settings: read once, and again after the editor has been at them. */
let saved: ReturnType<typeof loadScreens> | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
    if (!listeners.size) saved = null;
  };
};
const get = () => (saved ??= loadScreens());
export function rereadLock() {
  saved = loadScreens();
  listeners.forEach((l) => l());
}

/** Every saved screen, and which one is in use. */
export const useScreens = () => useSyncExternalStore(subscribe, get);

/** The one in use. `change` sets something for every saved screen: what is chosen in Settings is not a matter of one picture. */
export function useLock() {
  const { screens, at } = useScreens();
  const change = useCallback((patch: Partial<LockConfig>) => {
    saveForAll(patch);
    rereadLock();
  }, []);
  return [screens[at], change] as const;
}
