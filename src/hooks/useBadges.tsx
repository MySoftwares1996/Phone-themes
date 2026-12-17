import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { slowTicks } from './powerSave';
import { every, onNotificationsChanged } from './changeEvents';

const BadgeContext = createContext<Record<string, number>>({});

/**
 * How many notifications each app has, for the red badge on its icon. Read from the same
 * notification list as the notification centre (needs Notification access), and only checked
 * while the launcher is on screen. A cheap version check first, so nothing is re-read unchanged.
 */
export function BadgeProvider({ children }: { children: ReactNode }) {
  const { settings } = useLauncherSettings();
  const [counts, setCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!LauncherKit || !settings.badges) {
      const t = setTimeout(() => setCounts({}), 0);
      return () => clearTimeout(t);
    }
    let lastVersion = -1;
    const slow = slowTicks();
    const read = () => {
      try {
        if (AppState.currentState !== 'active' || slow() || !LauncherKit?.hasNotificationAccess()) return;
        const version = LauncherKit.getNotificationsVersion();
        if (version === lastVersion) return;
        lastVersion = version;
        const next: Record<string, number> = {};
        for (const n of LauncherKit.getNotificationsLight?.() ?? LauncherKit.getNotifications()) next[n.packageName] = (next[n.packageName] ?? 0) + 1;
        setCounts(next);
      } catch {
        // The listener is reconnecting: try again on the next tick.
        lastVersion = -1;
      }
    };
    const first = setTimeout(read, 0);
    const id = setInterval(() => AppState.currentState === 'active' && read(), every(3000));
    const off = onNotificationsChanged(read);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        lastVersion = -1;
        read();
      }
    });
    return () => {
      clearTimeout(first);
      clearInterval(id);
      off();
      sub.remove();
    };
  }, [settings.badges]);

  return <BadgeContext.Provider value={counts}>{children}</BadgeContext.Provider>;
}

/** The number of notifications the app has (0 for none, and for cloned apps). */
export function useBadge(packageName: string): number {
  const counts = useContext(BadgeContext);
  return counts[packageName] ?? 0;
}
