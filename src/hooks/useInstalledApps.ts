import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit, type DefaultApps, type InstalledApp } from '../../modules/launcher-kit';
import { rememberLabels } from '../icons/glassIcons';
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

/** Installed apps and the phone's default dock apps; reloads when the launcher comes back to the front. */
export function useInstalledApps() {
  // Start from what was shown last time (instant), then check the phone in the background.
  const [apps, setApps] = useState<InstalledApp[]>(() => {
    const cached = readCache<InstalledApp[]>(CACHE_KEY, []);
    rememberLabels(cached);
    return cached;
  });
  const [defaults, setDefaults] = useState<DefaultApps>(() => readCache(DEFAULTS_KEY, NO_DEFAULTS));

  const reload = useCallback(() => {
    if (!LauncherKit) return;
    LauncherKit.getInstalledAppsAsync()
      .then((fresh) => {
        rememberLabels(fresh);
        // Unchanged lists keep their identity: no re-render, no icon reloading.
        setApps((prev) => {
          if (JSON.stringify(prev) === JSON.stringify(fresh)) return prev;
          writeCache(CACHE_KEY, fresh);
          return fresh;
        });
      })
      .catch(noted('useInstalledApps'));
    LauncherKit.getDefaultAppsAsync()
      .then((fresh) => {
        setDefaults((prev) => {
          if (JSON.stringify(prev) === JSON.stringify(fresh)) return prev;
          writeCache(DEFAULTS_KEY, fresh);
          return fresh;
        });
      })
      .catch(noted('useInstalledApps'));
  }, []);

  useEffect(() => {
    reload();
    // Picks up installs and uninstalls on the way back home. Reading every app's name is real work, so quick
    // back-and-forth (open an app, Home, another app, Home...) reads once, and a change shows within seconds.
    let last = Date.now();
    let pending: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      pending = undefined;
      last = Date.now();
      reload();
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || pending) return;
      const wait = RELOAD_GAP_MS - (Date.now() - last);
      if (wait <= 0) run();
      else pending = setTimeout(run, wait);
    });
    return () => {
      sub.remove();
      clearTimeout(pending);
    };
  }, [reload]);

  return { apps, defaults, available: !!LauncherKit };
}
