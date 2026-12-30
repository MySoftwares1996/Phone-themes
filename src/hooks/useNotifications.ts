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
/** What was read last, wherever: a centre that opens with nothing new since then has its list at once. */
let latest = NONE;

function read(prev: State = latest, anew = false): State {
  if (!LauncherKit) return NONE;
  try {
    if (!LauncherKit.hasNotificationAccess()) return NONE;
    const version = LauncherKit.getNotificationsVersion();
    // An empty list is always re-read: the listener may have reconnected without a change.
    if (!anew && prev.version === version && prev.items.length > 0) return prev;
    const items = missedOnce(withoutHeaders(LauncherKit.getNotifications()));
    // The same ones keep the same list, so that nothing is drawn again.
    return (latest = prev.items.length > 0 && JSON.stringify(items) === JSON.stringify(prev.items) ? { items: prev.items, version } : { items, version });
  } catch {
    // The listener is reconnecting: keep what is shown and try again on the next tick.
    return prev;
  }
}

/** The phone's notifications, newest first, kept live while `active` (an app's latest one in the App widget). */
export function useNotifications(active: boolean): AppNotification[] {
  // `older`: begun with the list that was read last. That is looked at whole once more, right after the first picture.
  const [{ began, older }] = useState(() => {
    const before = latest;
    const now = read();
    return { began: now, older: now === before && now.items.length > 0 };
  });
  const [state, setState] = useState<State>(began);
  const refresh = useCallback(() => setState((prev) => read(prev)), []);

  // Read before the first frame is painted, so the widget does not say "No new notifications" for a moment.
  useLayoutEffect(() => {
    // A deliberate extra render before paint.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (active) refresh();
  }, [active, refresh]);

  useEffect(() => {
    if (!active) return;
    const first = older ? setTimeout(() => setState((prev) => read(prev, true)), 0) : undefined;
    const id = setInterval(() => AppState.currentState !== 'background' && refresh(), CHECK_MS);
    const off = onNotificationsChanged(refresh);
    // Coming back from the "Notification access" settings page.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      clearTimeout(first);
      clearInterval(id);
      off();
      sub.remove();
    };
  }, [active, refresh, older]);

  return state.items;
}
