import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';

type State = {
  /** null: not available (no native module). */
  access: boolean | null;
  items: AppNotification[];
  version: number;
};

function read(prev?: State): State {
  if (!LauncherKit) return { access: null, items: [], version: -1 };
  try {
    const access = LauncherKit.hasNotificationAccess();
    if (!access) return { access, items: [], version: -1 };
    const version = LauncherKit.getNotificationsVersion();
    // An empty list is always re-read: the listener may have reconnected without a change.
    if (prev && prev.access && prev.version === version && prev.items.length > 0) return prev;
    return { access, items: LauncherKit.getNotifications(), version };
  } catch {
    // The listener is reconnecting: keep what is shown and try again on the next tick.
    return prev ?? { access: false, items: [], version: -1 };
  }
}

/** The phone's notifications, kept live while `active` (the notification centre is open). */
export function useNotifications(active: boolean) {
  const [state, setState] = useState<State>(() => ({ access: LauncherKit ? false : null, items: [], version: -1 }));

  const refresh = useCallback(() => setState((prev) => read(prev)), []);

  useEffect(() => {
    if (!active) return;
    const first = setTimeout(refresh, 0);
    const id = setInterval(refresh, 1200);
    // Coming back from the "Notification access" settings page.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      clearTimeout(first);
      clearInterval(id);
      sub.remove();
    };
  }, [active, refresh]);

  const later = useCallback(() => setTimeout(refresh, 150), [refresh]);

  return {
    access: state.access,
    items: state.items,
    requestAccess: () => LauncherKit?.requestNotificationAccess(),
    open: (key: string) => {
      LauncherKit?.openNotification(key);
      later();
    },
    /** Run one of a notification's buttons (with `reply` text for an inline reply). True when sent. */
    act: (key: string, index: number, reply?: string) => {
      const ok = LauncherKit?.performNotificationAction?.(key, index, reply ?? null) ?? false;
      later();
      return ok;
    },
    /** Hide a notification for a while; false when this build can't. */
    snooze: (key: string, minutes: number) => {
      if (!LauncherKit?.snoozeNotification) return false;
      setState((s) => ({ ...s, items: s.items.filter((n) => n.key !== key) }));
      LauncherKit.snoozeNotification(key, minutes);
      later();
      return true;
    },
    dismiss: (key: string) => {
      // Hide at once; the system confirms on the next refresh.
      setState((s) => ({ ...s, items: s.items.filter((n) => n.key !== key) }));
      LauncherKit?.dismissNotification(key);
      later();
    },
    dismissAll: () => {
      setState((s) => ({ ...s, items: s.items.filter((n) => !n.clearable) }));
      LauncherKit?.dismissAllNotifications();
      later();
    },
  };
}
