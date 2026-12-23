import { openApp } from './components/InstalledAppIcon';
import { LauncherKit } from '../modules/launcher-kit';
import { launchIntent } from './launch';
import { noted } from './support/errorLog';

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
  launchIntent('android.intent.action.DIAL').catch(noted('phoneApp'));
}
