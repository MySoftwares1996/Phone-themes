import { LauncherKit } from '../../modules/launcher-kit';
import { readHomeOptions } from './homeOptions';

/** The saved settings, for code outside the home screen's own (another window, or no component at all). */
export function storedOptions() {
  try {
    return readHomeOptions(JSON.parse(LauncherKit?.getSetting('launcherSettings') || '{}'));
  } catch {
    return readHomeOptions({});
  }
}
