import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { LauncherKit, type DefaultApps, type InstalledApp } from '../../modules/launcher-kit';
import { noted } from '../support/errorLog';

const NO_DEFAULTS: DefaultApps = { phone: null, messages: null, browser: null, camera: null };
const CACHE_KEY = 'installedAppsCache';
const DEFAULTS_KEY = 'defaultAppsCache';

function readCache<T>(key: string, fallback: T): T {
  try {
    const raw = LauncherKit?.getSetting(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Keeps the last answer, so the next start shows the home screen at once. */
function writeCache(key: string, value: unknown) {
  try {
    LauncherKit?.setSetting(key, JSON.stringify(value));
  } catch {
    // not critical
  }
}

/** At most one reload of the app list in this time (the rest wait for its end). */
const RELOAD_GAP_MS = 8000;

type Known = { apps: InstalledApp[]; defaults: DefaultApps };

// One list for the home screen, Settings and Control Center: each kept its own, and read every app from the phone again
// whenever it opened.
let known: Known | null = null;
let last = 0;
let pending: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

/** Starts from what was shown last time (instant); the phone is then asked in the background. */
const get = () => (known ??= { apps: readCache<InstalledApp[]>(CACHE_KEY, []), defaults: readCache(DEFAULTS_KEY, NO_DEFAULTS) });

/** Unchanged lists keep their identity: no re-render, no icon reloading. */
function keep<K extends keyof Known>(what: K, key: string, fresh: Known[K]) {
  if (listeners.size === 0 || JSON.stringify(get()[what]) === JSON.stringify(fresh)) return;
  known = { ...get(), [what]: fresh };
  writeCache(key, fresh);
  listeners.forEach((l) => l());
}

function reload() {
  clearTimeout(pending);
  pending = undefined;
  if (!LauncherKit) return;
  last = Date.now();
  LauncherKit.getInstalledAppsAsync()
    .then((fresh) => keep('apps', CACHE_KEY, fresh))
    .catch(noted('useInstalledApps'));
  LauncherKit.getDefaultAppsAsync()
    .then((fresh) => keep('defaults', DEFAULTS_KEY, fresh))
    .catch(noted('useInstalledApps'));
}

/**
 * Picks up installs and uninstalls on the way back home. Reading every app's name is real work, so quick
 * back-and-forth (open an app, Home, another app, Home...) reads once, and a change shows within seconds.
 */
function reloadSoon() {
  if (pending) return;
  const wait = RELOAD_GAP_MS - (Date.now() - last);
  if (wait <= 0) reload();
  else pending = setTimeout(reload, wait);
}

let watching: { remove: () => void } | undefined;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    watching = AppState.addEventListener('change', (state) => state === 'active' && reloadSoon());
    reload();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    watching?.remove();
    clearTimeout(pending);
    pending = undefined;
    known = null;
  };
}

/** Installed apps and the phone's default dock apps; read again when the launcher comes back to the front. */
export function useInstalledApps() {
  const { apps, defaults } = useSyncExternalStore(subscribe, get);
  return { apps, defaults, available: !!LauncherKit };
}
