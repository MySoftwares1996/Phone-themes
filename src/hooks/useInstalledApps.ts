import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit, type DefaultApps, type InstalledApp } from '../../modules/launcher-kit';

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

/** Installed apps and the phone's default dock apps; reloads when the launcher comes back to the front. */
export function useInstalledApps() {
  // Start from what was shown last time (instant), then check the phone in the background.
  const [apps, setApps] = useState<InstalledApp[]>(() => readCache<InstalledApp[]>(CACHE_KEY, []));
  const [defaults, setDefaults] = useState<DefaultApps>(() => readCache(DEFAULTS_KEY, NO_DEFAULTS));

  const reload = useCallback(() => {
    if (!LauncherKit) return;
    LauncherKit.getInstalledAppsAsync()
      .then((fresh) => {
        // Unchanged lists keep their identity: no re-render, no icon reloading.
        setApps((prev) => {
          if (JSON.stringify(prev) === JSON.stringify(fresh)) return prev;
          writeCache(CACHE_KEY, fresh);
          return fresh;
        });
      })
      .catch(() => {});
    LauncherKit.getDefaultAppsAsync()
      .then((fresh) => {
        setDefaults((prev) => {
          if (JSON.stringify(prev) === JSON.stringify(fresh)) return prev;
          writeCache(DEFAULTS_KEY, fresh);
          return fresh;
        });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    reload();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') reload(); // picks up installs and uninstalls
    });
    return () => sub.remove();
  }, [reload]);

  return { apps, defaults, available: !!LauncherKit };
}
