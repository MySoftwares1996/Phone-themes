import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { slowTicks } from '../hooks/powerSave';
import { noted } from '../support/errorLog';
import { every, onNotificationsChanged } from '../hooks/changeEvents';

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
  } catch (e) {
    // kept for this run only
    noted('LiveAlerts')(e);
  }
  listeners.forEach((l) => l());
}

/**
 * Live Alerts are back: the launcher's own capsule on every screen. The setting was switched off for everyone when the
 * capsule was removed; this turns it on once, so it shows again, and Settings can turn it off for good.
 */
export function enableCapsuleOnce() {
  try {
    if (LauncherKit?.getSetting('liveAlertsBack') === '1') return;
    LauncherKit?.setSetting('liveAlertsBack', '1');
    setLiveSettings({ enabled: true });
  } catch {
    // the capsule stays as it was
  }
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

/**
 * Capsules put away with a swipe, until they end. Kept as the setting "liveHidden", which the capsule over other
 * apps reads and writes too, so putting one away in either place puts it away in both.
 */
const HIDDEN_KEY = 'liveHidden';
const MAX_HIDDEN = 30;

function readHidden(): string[] {
  try {
    const raw = LauncherKit?.getSetting(HIDDEN_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

let hiddenNow: string[] = readHidden();
const hiddenListeners = new Set<() => void>();

function setHidden(keys: string[]) {
  const next = keys.slice(-MAX_HIDDEN);
  if (next.length === hiddenNow.length && next.every((k, i) => k === hiddenNow[i])) return;
  hiddenNow = next;
  try {
    LauncherKit?.setSetting(HIDDEN_KEY, JSON.stringify(next));
  } catch (e) {
    // kept for this run only
    noted('LiveAlerts')(e);
  }
  hiddenListeners.forEach((l) => l());
}

/** Puts a capsule away until it ends, everywhere it shows. */
export function hideLiveAlert(key: string) {
  setHidden([...readHidden().filter((k) => k !== key), key]);
}

function useHidden(): string[] {
  return useSyncExternalStore(
    (cb) => {
      hiddenListeners.add(cb);
      return () => hiddenListeners.delete(cb);
    },
    () => hiddenNow,
    () => hiddenNow,
  );
}

/** A progress bar alone counts only while it moves: one not updated for this long is stuck or forgotten. */
export const STALE_PROGRESS_MS = 2 * 60 * 1000;

/**
 * Something going on that has a clock, a progress bar or a short text: a ride, an order, a timer. A bar on its
 * own (no clock, no short text, not a Live Update) must be unfinished and recently updated: a download left at
 * 100% or a sync bar that stopped moving is not going on.
 */
export function isLive(n: AppNotification, now = Date.now()): boolean {
  if (!n.ongoing) return false;
  // Media controls have their own place. A call (ringing, or in progress with its timer) is shown: it is the
  // one thing going on that matters most.
  if (n.category === 'transport' || n.category === 'call') return false;
  if (n.category === 'call') return true;
  if (n.chrono || n.promoted || n.shortText) return true;
  const p = n.progress;
  if (!p || p.indeterminate || p.max <= 0) return false;
  // Started and not finished: a bar parked at 0% (a VPN or security app's idle "scan" bar, a queued
  // download) is not something going on, nor is one left at 100%.
  return p.value > 0 && p.value < p.max && now - n.postTime < STALE_PROGRESS_MS;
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
  // A percentage only once it has started: "0%" says nothing, the title does.
  if (n.progress && !n.progress.indeterminate && n.progress.max > 0 && n.progress.value > 0) {
    return `${Math.round((n.progress.value / n.progress.max) * 100)}%`;
  }
  return n.title || n.appLabel;
}

export function progressOf(n: AppNotification): number | null {
  const p = n.progress;
  // No empty progress line for a bar that hasn't started.
  return p && !p.indeterminate && p.max > 0 && p.value > 0 ? Math.min(1, Math.max(0, p.value / p.max)) : null;
}

/** The phone's live things, kept up to date while `active` (the home screen is in front). */
export function useLiveAlerts(active: boolean) {
  const settings = useLiveSettings();
  const [items, setItems] = useState<AppNotification[]>([]);
  const hidden = useHidden();

  useEffect(() => {
    if (!active || !settings.enabled || !LauncherKit) return;
    let version = -1;
    let list: AppNotification[] = [];
    let shownKeys = '';
    const slow = slowTicks();
    const read = () => {
      try {
        // Not on screen while another app is in front (the row over other apps draws its own capsule).
        if (AppState.currentState !== 'active' || slow() || !LauncherKit?.hasNotificationAccess()) return;
        const v = LauncherKit.getNotificationsVersion();
        if (v !== version) {
          version = v;
          // Newer builds hand over just the ongoing ones, without pictures; older ones the whole list.
          list = LauncherKit.getLiveAlerts ? LauncherKit.getLiveAlerts() : LauncherKit.getNotifications();
          shownKeys = '';
        }
        // Checked on every tick even when nothing new was posted: a bar that stops moving drops out.
        const now = Date.now();
        const live = list.filter((n) => isLive(n, now));
        const keysNow = live.map((n) => `${n.key}@${n.postTime}`).join('|');
        if (keysNow === shownKeys) return;
        shownKeys = keysNow;
        // Put-away capsules that have ended no longer need remembering.
        const keys = new Set(live.map((n) => n.key));
        // (Read from storage: the capsule over other apps may have put some away meanwhile.)
        const stored = readHidden();
        setHidden(live.length > 0 ? stored.filter((k) => keys.has(k)) : stored);
        setItems(live);
      } catch {
        // the listener is reconnecting; try again next time
      }
    };
    const first = setTimeout(read, 0);
    // With change events the timer only has to notice a progress bar that stopped moving.
    const id = setInterval(() => AppState.currentState === 'active' && read(), every(1500));
    const off = onNotificationsChanged(read);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        version = -1;
        read();
      }
    });
    return () => {
      clearTimeout(first);
      clearInterval(id);
      off();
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

  // Nothing shows while it is off. A put-away capsule stays away while its app keeps updating it, until it ends.
  const shown = active && settings.enabled ? items : [];
  const alerts = shown
    .filter((n) => !settings.off.includes(n.packageName))
    .filter((n) => !hidden.includes(n.key))
    .sort((a, b) => Number(!!b.promoted) - Number(!!a.promoted) || b.postTime - a.postTime);

  return {
    alerts,
    hide: (n: AppNotification) => hideLiveAlert(n.key),
  };
}
