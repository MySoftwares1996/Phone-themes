import { LauncherKit } from '../../modules/launcher-kit';

/**
 * The Android code tells the app the moment notifications, the battery or Battery saver change. Screens then read
 * right away, and their timers are only a slow safety net.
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

/** Calls `fn` whenever the battery or Battery saver changes (only on builds that say so). */
export function onStatusChanged(fn: () => void): () => void {
  if (!pushed || !LauncherKit) return () => {};
  const sub = LauncherKit.addListener('onStatusChanged', fn);
  return () => sub.remove();
}
