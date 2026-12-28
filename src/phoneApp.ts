import { openApp } from './components/InstalledAppIcon';
import { LauncherKit } from '../modules/launcher-kit';
import { openDialer } from './dialer/native';
import { launchIntent } from './launch';
import { storedOptions } from './settings/stored';
import { noted } from './support/errorLog';

/**
 * Opens the built-in Dialer. In a build without it, the phone's default Phone app, or Android's dial screen.
 */
export async function openPhoneApp(): Promise<void> {
  try {
    // Switched off in Settings: the phone's own app is opened.
    if (storedOptions().dialer && openDialer()) return;
    const defaults = await LauncherKit?.getDefaultAppsAsync();
    if (defaults?.phone) {
      openApp(defaults.phone);
      return;
    }
  } catch (e) {
    noted('phoneApp')(e);
  }
  launchIntent('android.intent.action.DIAL').catch(noted('phoneApp'));
}
