import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { AppState, LayoutAnimation } from 'react-native';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { every, onNotificationsChanged } from './changeEvents';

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

/** The cards below a removed one slide up into its place instead of jumping. */
function glide() {
  LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
}

/** The phone's notifications, kept live while `active` (the notification centre is open). */
export function useNotifications(active: boolean) {
  // Read at once: until then the panel showed "See your notifications here" (no access, nothing read yet) while
  // it slid in.
  const [state, setState] = useState<State>(() => read());

  const refresh = useCallback(() => setState((prev) => read(prev)), []);

  // Read before the first frame of the opening slide is painted, so the cards are there from the start.
  useLayoutEffect(() => {
    // A deliberate extra render before paint: the opening frame then shows the cards.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (active) refresh();
  }, [active, refresh]);

  useEffect(() => {
    if (!active) return;
    const id = setInterval(refresh, every(1200));
    const off = onNotificationsChanged(refresh);
    // Coming back from the "Notification access" settings page.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      clearInterval(id);
      off();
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
      glide();
      setState((s) => ({ ...s, items: s.items.filter((n) => n.key !== key) }));
      LauncherKit.snoozeNotification(key, minutes);
      later();
      return true;
    },
    dismiss: (key: string) => {
      // Hide at once; the system confirms on the next refresh.
      glide();
      setState((s) => ({ ...s, items: s.items.filter((n) => n.key !== key) }));
      LauncherKit?.dismissNotification(key);
      later();
    },
    dismissAll: () => {
      glide();
      setState((s) => ({ ...s, items: s.items.filter((n) => !n.clearable) }));
      LauncherKit?.dismissAllNotifications();
      later();
    },
  };
}
