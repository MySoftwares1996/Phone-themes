import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit, type DefaultApps, type InstalledApp } from '../../modules/launcher-kit';
import { PHONE_APP_ID } from '../dialer/phoneApp';

const NO_DEFAULTS: DefaultApps = { phone: null, messages: null, browser: null, camera: null };

/** Installed apps and the phone's default dock apps; reloads when the launcher comes back to the front. */
export function useInstalledApps() {
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [defaults, setDefaults] = useState<DefaultApps>(NO_DEFAULTS);

  const reload = useCallback(() => {
    if (!LauncherKit) return;
    LauncherKit.getInstalledAppsAsync()
      .then((list) =>
        // Add the built-in Phone app (part of this launcher, so not in the list).
        setApps(
          [...list, { packageName: PHONE_APP_ID, label: 'Phone' }].sort((a, b) =>
            a.label.toLowerCase().localeCompare(b.label.toLowerCase()),
          ),
        ),
      )
      .catch(() => {});
    LauncherKit.getDefaultAppsAsync()
      .then((d) => {
        // When it is the default phone app, the dock shows it in place of the generic phone shortcut.
        let ours = false;
        try {
          ours = LauncherKit?.isDefaultDialer() ?? false;
        } catch {}
        setDefaults(ours || !d.phone ? { ...d, phone: PHONE_APP_ID } : d);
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
