import { LauncherKit } from '../../modules/launcher-kit';

export type CheckState = 'ok' | 'todo' | 'info';

export type SetupCheck = {
  id: 'phoneApp' | 'topSwipe' | 'home' | 'notifications' | 'battery';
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
  /** The accessibility service from the time the theme had its own panels is still switched on. */
  topSwipeOn?: boolean;
  /** This app is still Android's default phone app, from the version that had a dialer. */
  stillPhoneApp?: boolean;
};

/** The things the user switches on in Android's settings, in the order they matter. */
export function buildSetupChecks(i: SetupInput): SetupCheck[] {
  const checks: SetupCheck[] = [];
  if (i.stillPhoneApp)
    checks.push({
      id: 'phoneApp',
      title: 'Choose another Phone app',
      detail: 'The theme no longer has a dialer, but Android still sends your calls to it',
      state: 'todo',
      label: 'Change',
    });
  checks.push(
    {
      id: 'home',
      title: 'Home app',
      detail: 'Makes the wallpaper and colours match the theme',
      state: i.isDefault ? 'ok' : 'todo',
      label: i.isDefault ? 'Done' : 'Set',
    },
    {
      id: 'notifications',
      title: 'Notification access',
      detail: 'For unread badges and the music widget',
      state: i.notificationAccess ? 'ok' : 'todo',
      label: i.notificationAccess ? 'Done' : 'Allow',
    },
  );
  if (i.topSwipeOn)
    // A choice, not a task: the charging animation over other apps still uses the service.
    checks.push({
      id: 'topSwipe',
      title: 'Old top swipe is on',
      detail: 'Only the charging animation over other apps uses it',
      state: 'info',
      label: 'Review',
    });
  checks.push({
    id: 'battery',
    title: 'Battery: no restrictions',
    detail: 'Check this one once',
    state: 'info',
    label: 'Review',
  });
  return checks;
}

/**
 * What the installed app (APK) can do. These functions only exist in newer
 * builds, so a missing one means "install the newest APK", not a bug.
 */
export function buildFeatureChecks(): FeatureCheck[] {
  // Move a feature to `true` once its native patch from pending/ is built into an APK.
  const has = (name: string) => !!LauncherKit && typeof (LauncherKit as unknown as Record<string, unknown>)[name] === 'function';
  return [
    { id: 'shortcuts', title: 'App shortcuts in the icon menu', available: has('getAppShortcutsAsync'), inLatestApp: true },
    { id: 'glow', title: 'Icon colours', available: has('getAppColorAsync'), inLatestApp: true },
    { id: 'wallpaper', title: 'Separate home and lock wallpaper', available: has('setWallpaperAsync'), inLatestApp: true },
  ];
}

/** How far along the setup is, and the one thing to do next (null when everything is done). */
export function setupProgress(checks: SetupCheck[]) {
  const counted = checks.filter((c) => c.state !== 'info');
  const done = counted.filter((c) => c.state === 'ok').length;
  const next = counted.find((c) => c.state === 'todo') ?? null;
  return { done, total: counted.length, next };
}
