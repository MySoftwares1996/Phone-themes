import { LauncherKit } from '../../modules/launcher-kit';

export type CheckState = 'ok' | 'todo' | 'info';

export type SetupCheck = {
  id: string;
  title: string;
  /** What it does for the user, in one line. */
  detail: string;
  state: CheckState;
  /** What the status chip says. */
  label: string;
};

export type FeatureCheck = {
  id: string;
  title: string;
  /** True when the installed app (APK) has what this feature needs. */
  available: boolean;
  /** False for features whose native code is written but not in any APK yet (see pending/). */
  inLatestApp: boolean;
};

export type SetupInput = {
  isDefault: boolean;
  notificationAccess: boolean;
  overlayWanted: boolean;
  overlayPermitted: boolean;
  topEdge: boolean;
  topEdgeEnabled: boolean;
  /** Whether the Wi-Fi name may be read (the location permission); leave out when it can't be asked. */
  wifiName?: boolean;
  /** This app is still Android's default phone app, from the version that had a dialer. */
  stillPhoneApp?: boolean;
};

/** The things the user switches on in Android's settings, in the order they matter. */
export function buildSetupChecks(i: SetupInput): SetupCheck[] {
  return [
    ...(i.stillPhoneApp
      ? [
          {
            id: 'phoneApp',
            title: 'Choose another Phone app',
            detail: 'The theme no longer has a dialer, but Android still sends your calls to it',
            state: 'todo' as const,
            label: 'Change',
          },
        ]
      : []),
    {
      id: 'home',
      title: 'Home app',
      detail: 'Makes the wallpaper and colors match the theme',
      state: i.isDefault ? 'ok' : 'todo',
      label: i.isDefault ? 'Done' : 'Set',
    },
    {
      id: 'notifications',
      title: 'Notification access',
      detail: 'Shows your notifications, with their buttons and replies',
      state: i.notificationAccess ? 'ok' : 'todo',
      label: i.notificationAccess ? 'Done' : 'Allow',
    },
    {
      id: 'topEdge',
      title: 'Swipe from the top in any app',
      detail: i.topEdgeEnabled && !i.topEdge ? 'Android stopped it: switch it off and on again' : 'Opens the centres and flips Wi-Fi, Bluetooth and Airplane at once',
      state: i.topEdge ? 'ok' : 'todo',
      label: i.topEdge ? 'Done' : i.topEdgeEnabled ? 'Restart' : 'Allow',
    },
    ...(i.wifiName === undefined
      ? []
      : [
          {
            id: 'wifiName',
            title: 'Wi‑Fi name',
            detail: 'Shows which network you are connected to in Quick Settings (needs Location)',
            state: i.wifiName ? 'ok' : 'todo',
            label: i.wifiName ? 'Done' : 'Allow',
          } as SetupCheck,
        ]),
    ...(i.overlayWanted
      ? [
          {
            id: 'overlay',
            title: 'Display over other apps',
            detail: 'Lets the corner handles show over other apps',
            state: i.overlayPermitted ? ('ok' as const) : ('todo' as const),
            label: i.overlayPermitted ? 'Done' : 'Allow',
          },
        ]
      : []),
    {
      id: 'battery',
      title: 'Battery: no restrictions',
      detail: 'Android cannot tell us this one, so check it once',
      state: 'info' as const,
      label: 'Review',
    },
  ];
}

/**
 * What the installed app (APK) can do. These functions only exist in newer
 * builds, so a missing one means "install the newest APK", not a bug.
 */
export function buildFeatureChecks(): FeatureCheck[] {
  // Move a feature to `true` once its native patch from pending/ is built into an APK.
  const has = (name: string) => !!LauncherKit && typeof (LauncherKit as unknown as Record<string, unknown>)[name] === 'function';
  return [
    { id: 'tiles', title: 'Instant Wi-Fi, Bluetooth and Airplane', available: has('toggleSystemTileAsync'), inLatestApp: true },
    { id: 'autoBrightness', title: 'Auto-brightness switch', available: has('setAutoBrightness'), inLatestApp: true },
    { id: 'actions', title: 'Notification buttons and replies', available: has('performNotificationAction'), inLatestApp: true },
    { id: 'snooze', title: 'Snooze and picture notifications', available: has('snoozeNotification'), inLatestApp: true },
    { id: 'shortcuts', title: 'App shortcuts in the icon menu', available: has('getAppShortcutsAsync'), inLatestApp: true },
    { id: 'glow', title: 'Glow icon colors', available: has('getAppColorAsync'), inLatestApp: true },
    { id: 'usage', title: 'Recent apps from the whole phone', available: has('getRecentPackages'), inLatestApp: true },
    { id: 'wallpaper', title: 'Separate home and lock wallpaper', available: has('setWallpaperAsync'), inLatestApp: true },
  ];
}

/** One line for the Settings list: how much is left to do. */
export function healthSummary(checks: SetupCheck[], features: FeatureCheck[]) {
  const todo = checks.filter((c) => c.state === 'todo').length;
  const missing = features.filter((f) => !f.available && f.inLatestApp).length;
  // count: the red badge on the Settings row (each thing to do, and the newest app as one more).
  const count = todo + (missing > 0 ? 1 : 0);
  if (todo > 0) return { text: `${todo} to do`, warn: true, count };
  if (missing > 0) return { text: 'Install the newest app', warn: true, count };
  return { text: 'All set', warn: false, count };
}

/** How far along the setup is, and the one thing to do next (null when everything is done). */
export function setupProgress(checks: SetupCheck[]) {
  const counted = checks.filter((c) => c.state !== 'info');
  const done = counted.filter((c) => c.state === 'ok').length;
  const next = counted.find((c) => c.state === 'todo') ?? null;
  return { done, total: counted.length, next };
}
