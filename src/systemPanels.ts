import { LauncherKit } from '../modules/launcher-kit';
import { controlCenter } from './controlcenter/native';
import { noted } from './support/errorLog';

/** Pulls down Android's own panel: its notifications, or its quick settings. */
export function openAndroidPanel(quickSettings: boolean) {
  try {
    LauncherKit?.expandSystemShade(quickSettings);
  } catch (e) {
    noted('openAndroidPanel')(e);
  }
}

/** A swipe down: the launcher's own panel where the app has it, else Android's. */
export function pullDown(quickSettings: boolean, openOwn: (quickSettings: boolean) => void) {
  if (controlCenter) openOwn(quickSettings);
  else openAndroidPanel(quickSettings);
}
