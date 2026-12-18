import { useEffect, useState } from 'react';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';

/**
 * Whether the phone's hotspot is on. This build of the app can't ask Android directly, but while the hotspot is on
 * the phone keeps an ongoing notification up ("Wi-Fi sharing turned on", "Portable hotspot on", "Tethering active"),
 * and the app already reads notifications. An ongoing one (one that can't be swiped away) that names the hotspot,
 * Wi-Fi sharing or tethering counts.
 */
const NAMES = /\b(hot[\s-]?spot|tethering|wi[\s-]?fi sharing|portable wi[\s-]?fi|mobile ap)\b/i;
/** "turned off" and the like: a leftover or an error is not "on". */
const OFF = /\b(turned off|is off|stopped|failed|couldn.t)\b/i;

export function hotspotOn(items: readonly AppNotification[]): boolean {
  return items.some((n) => {
    if (!(n.ongoing || n.clearable === false)) return false;
    const words = `${n.title ?? ''} ${n.text ?? ''}`;
    return NAMES.test(words) && !OFF.test(words);
  });
}

/** Re-read while `active` (the panel is up); a read is only repeated when the notifications changed. */
export function useHotspotOn(active: boolean): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const kit = LauncherKit;
    if (!active || !kit) return;
    let version = -2;
    const read = () => {
      try {
        if (!kit.hasNotificationAccess()) return setOn(false);
        const v = kit.getNotificationsVersion();
        if (v === version) return;
        version = v;
        setOn(hotspotOn(kit.getNotifications()));
      } catch {
        // the notification listener is reconnecting: try again on the next tick
      }
    };
    read();
    const id = setInterval(read, 1500);
    return () => clearInterval(id);
  }, [active]);
  return on;
}
