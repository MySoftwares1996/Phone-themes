import { LauncherKit } from '../../modules/launcher-kit';

/**
 * The Android code tells the app the moment notifications, the battery or Battery saver change. Screens then read
 * right away, and their timers are only a slow safety net.
 */

/** Calls `fn` whenever a notification arrives or goes. Returns the unsubscribe. */
export function onNotificationsChanged(fn: () => void): () => void {
  if (!LauncherKit) return () => {};
  const sub = LauncherKit.addListener('onNotificationsChanged', fn);
  return () => sub.remove();
}

/** Calls `fn` whenever the battery or Battery saver changes. */
export function onStatusChanged(fn: () => void): () => void {
  if (!LauncherKit) return () => {};
  const sub = LauncherKit.addListener('onStatusChanged', fn);
  return () => sub.remove();
}
