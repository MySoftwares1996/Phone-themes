import { openApp } from './components/InstalledAppIcon';
import { LauncherKit } from '../modules/launcher-kit';
import { hasDialer } from './dialer/native';
import { launchIntent } from './launch';
import { DIALER_ID } from './recents';
import { storedOptions } from './settings/stored';
import { startApp, type Place } from './startApp';
import { noted } from './support/errorLog';

/**
 * Opens the built-in Dialer. In a build without it, the phone's default Phone app, or Android's dial screen. `from`: the icon it comes out of.
 */
export async function openPhoneApp(from?: Place): Promise<void> {
  try {
    // Switched off in Settings: the phone's own app is opened.
    if (storedOptions().dialer && hasDialer) return startApp(DIALER_ID, from);
    const defaults = await LauncherKit?.getDefaultAppsAsync();
    if (defaults?.phone) {
      openApp(defaults.phone, { from });
      return;
    }
  } catch (e) {
    noted('phoneApp')(e);
  }
  launchIntent('android.intent.action.DIAL').catch(noted('phoneApp'));
}
