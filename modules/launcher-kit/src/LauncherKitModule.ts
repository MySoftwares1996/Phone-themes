import { NativeModule, requireOptionalNativeModule } from 'expo';

import type { InstalledApp } from './LauncherKit.types';

declare class LauncherKitModule extends NativeModule<{}> {
  isDefaultLauncher(): boolean;
  requestDefaultLauncherAsync(): Promise<boolean>;
  openHomeSettings(): void;
  applySystemThemeAsync(themeId: string, colors: string[]): Promise<boolean>;
  getAppliedThemeId(): string | null;
  getInstalledAppsAsync(): Promise<InstalledApp[]>;
}

// Optional: the module only exists in Android builds (not in Expo Go, iOS or web).
export default requireOptionalNativeModule<LauncherKitModule>('LauncherKit');
