import { openApp } from './components/InstalledAppIcon';
import { LauncherKit } from '../modules/launcher-kit';
import { launchIntent } from './launch';
import { noted } from './support/errorLog';

/** Whether this app is still Android's default phone app (set in an earlier version, which had a dialer). */
export function isStillPhoneApp(): boolean {
  try {
    return LauncherKit?.isDefaultDialer() ?? false;
  } catch {
    return false;
  }
}

/** Android's list of default apps, where another Phone app is chosen. */
export function openDefaultAppsSettings(): void {
  launchIntent('android.settings.MANAGE_DEFAULT_APPS_SETTINGS').catch(() =>
    launchIntent('android.settings.SETTINGS').catch(noted('phoneApp'))
  );
}

/**
 * Opens the phone's own Phone app (the launcher has no dialer of its own). The package comes from Android's default
 * phone app; without one, Android's dial screen is asked for.
 */
export async function openPhoneApp(): Promise<void> {
  try {
    const defaults = await LauncherKit?.getDefaultAppsAsync?.();
    if (defaults?.phone) {
      openApp(defaults.phone);
      return;
    }
  } catch (e) {
    noted('phoneApp')(e);
  }
  // Android would send a dial request straight back to this app, which has no dialer.
  if (isStillPhoneApp()) {
    openDefaultAppsSettings();
    return;
  }
  launchIntent('android.intent.action.DIAL').catch(noted('phoneApp'));
}
