import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { AppState, LayoutAnimation } from 'react-native';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { noted } from '../support/errorLog';
import { every, onNotificationsChanged } from './changeEvents';

/** Cards just swiped away, hidden until Android confirms they are gone (key -> when it was swiped). */
const clearing = new Map<string, number>();
const CLEARING_MS = 4000;

/**
 * Notifications Android won't let an app clear (ongoing and foreground-service ones, such as "Caller ID is active"),
 * hidden by "Clear all" in this panel until their app removes them itself.
 */
const hidden = new Set<string>();

function stillClearing(key: string): boolean {
  const at = clearing.get(key);
  if (at === undefined) return false;
  if (Date.now() - at < CLEARING_MS) return true;
  clearing.delete(key);
  return false;
}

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
    if (prev && prev.access && prev.version === version && prev.items.length > 0 && !clearing.size) return prev;
    const all = LauncherKit.getNotifications();
    // A swiped card stays gone while Android finishes clearing it; it is not shown again for a moment.
    for (const key of [...clearing.keys()]) if (!all.some((n) => n.key === key)) clearing.delete(key);
    // Hidden by "Clear all": forgotten once the app has taken the notification away.
    for (const key of [...hidden]) if (!all.some((n) => n.key === key)) hidden.delete(key);
    const items = hidden.size ? all.filter((n) => !hidden.has(n.key)) : all;
    return { access, items: clearing.size ? items.filter((n) => !stillClearing(n.key)) : items, version };
  } catch {
    // The listener is reconnecting: keep what is shown and try again on the next tick.
    return prev ?? { access: false, items: [], version: -1 };
  }
}

/** The cards below a removed one slide up into its place instead of jumping. */
function glide() {
  LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
}

/** The phone's notifications, kept live while `active` (the app widget's latest notification). */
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
      // One Android won't let an app clear (ongoing, foreground service) is hidden here until its app removes it.
      const held = state.items.find((n) => n.key === key);
      if (held && !held.clearable) {
        glide();
        hidden.add(key);
        setState((s) => ({ ...s, items: s.items.filter((n) => n.key !== key) }));
        try {
          LauncherKit?.dismissNotification(key);
        } catch (e) {
          noted('Notifications')(e);
        }
        return;
      }
      // Hide at once; the system confirms on the next refresh.
      glide();
      setState((s) => ({ ...s, items: s.items.filter((n) => n.key !== key) }));
      clearing.set(key, Date.now());
      LauncherKit?.dismissNotification(key);
      later();
      // Android clears it a moment later. If it is still there, ask again; if it never goes, leave a note
      // for the problem report (the card then shows again, so what you see is what is really there).
      setTimeout(refresh, CLEARING_MS + 100);
      [350, 1000, 2000].forEach((ms, i) =>
        setTimeout(() => {
          try {
            if (!clearing.has(key)) return;
            const left = LauncherKit?.getNotifications().find((n) => n.key === key);
            if (!left) return clearing.delete(key);
            if (i < 2) LauncherKit?.dismissNotification(key);
            else noted('Notifications')(`could not clear ${left.packageName} (clearable=${left.clearable})`);
          } catch {
            // the listener is reconnecting; the next refresh sorts it out
          }
        }, ms),
      );
    },
    /**
     * Clears everything. What Android lets an app clear is cleared; the notifications it won't (ongoing and
     * foreground-service ones) are hidden from this panel until their app removes them.
     */
    dismissAll: () => {
      glide();
      let all: AppNotification[] = [];
      try {
        all = LauncherKit?.getNotifications() ?? [];
      } catch {
        // the listener is reconnecting: the call below still clears what it can
      }
      const clearable = all.filter((n) => n.clearable);
      for (const n of all) {
        if (n.clearable) clearing.set(n.key, Date.now());
        else hidden.add(n.key);
      }
      setState((s) => ({ ...s, items: [] }));
      LauncherKit?.dismissAllNotifications();
      // One by one as well: a single call can leave a few behind (a group, a notification still being posted).
      clearable.forEach((n) => LauncherKit?.dismissNotification(n.key));
      later();
      // Asking again for one that is already gone does nothing, so no second read of the whole list is needed.
      [400, 1200].forEach((ms) =>
        setTimeout(() => {
          try {
            clearable.forEach((n) => clearing.has(n.key) && LauncherKit?.dismissNotification(n.key));
          } catch {
            // the listener is reconnecting; the next refresh sorts it out
          }
        }, ms),
      );
      setTimeout(refresh, CLEARING_MS + 100);
    },
  };
}
