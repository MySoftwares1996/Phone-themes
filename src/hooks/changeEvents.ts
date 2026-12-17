import { LauncherKit } from '../../modules/launcher-kit';

/**
 * Newer builds tell the app the moment notifications or the phone's switches (Wi-Fi, Bluetooth, battery, ringer,
 * Battery saver...) change. Screens then read right away when told, and their timers become a slow safety net;
 * on older builds they keep checking on their usual timers.
 */
export const pushed: boolean = (() => {
  try {
    return !!LauncherKit?.supportsChangeEvents?.();
  } catch {
    return false;
  }
})();

/** A timer's period: `ms` on builds without change events, `net` (a slow safety net) on builds with them. */
export function every(ms: number, net = 10000): number {
  return pushed ? Math.max(ms, net) : ms;
}

/** Calls `fn` whenever a notification arrives or goes (only on builds that say so). Returns the unsubscribe. */
export function onNotificationsChanged(fn: () => void): () => void {
  if (!pushed || !LauncherKit) return () => {};
  const sub = LauncherKit.addListener('onNotificationsChanged', fn);
  return () => sub.remove();
}

/** Calls `fn` whenever one of the phone's switches or the battery changes (only on builds that say so). */
export function onStatusChanged(fn: () => void): () => void {
  if (!pushed || !LauncherKit) return () => {};
  const sub = LauncherKit.addListener('onStatusChanged', fn);
  return () => sub.remove();
}
