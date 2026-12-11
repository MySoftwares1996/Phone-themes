import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit, type DefaultApps, type InstalledApp } from '../../modules/launcher-kit';

const NO_DEFAULTS: DefaultApps = { phone: null, messages: null, browser: null, camera: null };

/** Installed apps and the phone's default dock apps; reloads when the launcher comes back to the front. */
export function useInstalledApps() {
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [defaults, setDefaults] = useState<DefaultApps>(NO_DEFAULTS);

  const reload = useCallback(() => {
    if (!LauncherKit) return;
    LauncherKit.getInstalledAppsAsync().then(setApps).catch(() => {});
    LauncherKit.getDefaultAppsAsync().then(setDefaults).catch(() => {});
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
