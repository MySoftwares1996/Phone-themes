import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';

/** What the user chose for Live Alerts (the capsule at the top for things that are going on). */
export type LiveSettings = {
  enabled: boolean;
  /** Packages that may not show a capsule. */
  off: string[];
  /** What touching a capsule does. */
  tap: 'open' | 'card';
  /** A capsule that has not changed for a while shrinks to a small bubble. */
  bubble: boolean;
  /** Apps that have shown a capsule, to list in settings (package → name). */
  seen: Record<string, string>;
};

const KEY = 'liveAlerts';
const DEFAULTS: LiveSettings = { enabled: true, off: [], tap: 'open', bubble: true, seen: {} };

function load(): LiveSettings {
  try {
    const raw = LauncherKit?.getSetting(KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<LiveSettings>) : null;
    if (parsed && typeof parsed === 'object') return { ...DEFAULTS, ...parsed };
  } catch {
    // use the defaults
  }
  return DEFAULTS;
}

let current: LiveSettings = load();
const listeners = new Set<() => void>();

export function setLiveSettings(patch: Partial<LiveSettings>) {
  current = { ...current, ...patch };
  try {
    LauncherKit?.setSetting(KEY, JSON.stringify(current));
  } catch {
    // kept for this run only
  }
  listeners.forEach((l) => l());
}

export function useLiveSettings(): LiveSettings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => current,
  );
}

/** Capsules put away for now (until the app posts something new). */
const hidden = new Map<string, number>();

/** Something going on that has a clock, a progress bar or a short text: a ride, an order, a timer. */
export function isLive(n: AppNotification): boolean {
  if (!n.ongoing) return false;
  // Media controls and calls have their own places.
  if (n.category === 'transport' || n.category === 'call') return false;
  const progress = !!n.progress && !n.progress.indeterminate && n.progress.max > 0;
  return !!(n.chrono || progress || n.promoted || n.shortText);
}

/** The text in the capsule: the app's own short text, a clock, a percentage, or the title. */
export function capsuleText(n: AppNotification, now: number): string {
  if (n.shortText) return n.shortText;
  if (n.chrono && n.when) {
    const secs = Math.max(0, Math.round(((n.countDown ? n.when - now : now - n.when) as number) / 1000));
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  }
  if (n.progress && !n.progress.indeterminate && n.progress.max > 0) {
    return `${Math.round((n.progress.value / n.progress.max) * 100)}%`;
  }
  return n.title || n.appLabel;
}

export function progressOf(n: AppNotification): number | null {
  const p = n.progress;
  return p && !p.indeterminate && p.max > 0 ? Math.min(1, Math.max(0, p.value / p.max)) : null;
}

/** The phone's live things, kept up to date while `active` (the home screen is in front). */
export function useLiveAlerts(active: boolean) {
  const settings = useLiveSettings();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [hiddenCount, bump] = useState(0);

  useEffect(() => {
    if (!active || !settings.enabled || !LauncherKit) return;
    let version = -1;
    const read = () => {
      try {
        if (!LauncherKit?.hasNotificationAccess()) return;
        const v = LauncherKit.getNotificationsVersion();
        if (v === version && AppState.currentState === 'active') return;
        version = v;
        // Newer builds hand over just the ongoing ones, without pictures; older ones the whole list.
        const list = LauncherKit.getLiveAlerts ? LauncherKit.getLiveAlerts() : LauncherKit.getNotifications();
        setItems(list.filter(isLive));
      } catch {
        // the listener is reconnecting; try again next time
      }
    };
    const first = setTimeout(read, 0);
    const id = setInterval(read, 1500);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        version = -1;
        read();
      }
    });
    return () => {
      clearTimeout(first);
      clearInterval(id);
      sub.remove();
    };
  }, [active, settings.enabled]);

  // Remember which apps have shown a capsule, for the list in settings.
  useEffect(() => {
    const fresh = items.filter((n) => settings.seen[n.packageName] !== n.appLabel);
    if (fresh.length === 0) return;
    const seen = { ...settings.seen };
    for (const n of fresh) seen[n.packageName] = n.appLabel;
    setLiveSettings({ seen });
  }, [items, settings.seen]);

  // Nothing shows while it is off; `hiddenCount` makes this read the put-away list again.
  const shown = active && settings.enabled ? items : [];
  const alerts =
    hiddenCount >= 0
      ? shown
          .filter((n) => !settings.off.includes(n.packageName))
          .filter((n) => (hidden.get(n.key) ?? -1) < n.postTime)
          .sort((a, b) => Number(!!b.promoted) - Number(!!a.promoted) || b.postTime - a.postTime)
      : [];

  return {
    alerts,
    hide: (n: AppNotification) => {
      hidden.set(n.key, Date.now() + 1);
      bump((x) => x + 1);
    },
  };
}
