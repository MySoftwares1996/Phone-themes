import { LauncherKit } from '../../modules/launcher-kit';

export type FeatureCheck = {
  id: string;
  title: string;
  /** True when the installed app (APK) has what this feature needs. */
  available: boolean;
  /** False for features whose native code is written but not in any APK yet (see pending/). */
  inLatestApp: boolean;
};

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
