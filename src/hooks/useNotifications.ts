import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { onNotificationsChanged } from './changeEvents';
import { withoutHeaders } from './groupHeaders';
import { missedOnce } from './missedCalls';

/** A slow safety net: changes are pushed by the Android code. */
const CHECK_MS = 10000;

type State = { items: AppNotification[]; version: number };
const NONE: State = { items: [], version: -1 };

function read(prev: State = NONE): State {
  if (!LauncherKit) return NONE;
  try {
    if (!LauncherKit.hasNotificationAccess()) return NONE;
    const version = LauncherKit.getNotificationsVersion();
    // An empty list is always re-read: the listener may have reconnected without a change.
    if (prev.version === version && prev.items.length > 0) return prev;
    return { items: missedOnce(withoutHeaders(LauncherKit.getNotifications())), version };
  } catch {
    // The listener is reconnecting: keep what is shown and try again on the next tick.
    return prev;
  }
}

/** The phone's notifications, newest first, kept live while `active` (an app's latest one in the App widget). */
export function useNotifications(active: boolean): AppNotification[] {
  const [state, setState] = useState<State>(() => read());
  const refresh = useCallback(() => setState((prev) => read(prev)), []);

  // Read before the first frame is painted, so the widget does not say "No new notifications" for a moment.
  useLayoutEffect(() => {
    // A deliberate extra render before paint.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (active) refresh();
  }, [active, refresh]);

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => AppState.currentState !== 'background' && refresh(), CHECK_MS);
    const off = onNotificationsChanged(refresh);
    // Coming back from the "Notification access" settings page.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      clearInterval(id);
      off();
      sub.remove();
    };
  }, [active, refresh]);

  return state.items;
}
