import { LauncherKit } from '../modules/launcher-kit';
import { noted } from './support/errorLog';

/** Pulls down Android's own panel: its notifications, or its quick settings. */
export function openAndroidPanel(quickSettings: boolean) {
  try {
    LauncherKit?.expandSystemShade(quickSettings);
  } catch (e) {
    noted('openAndroidPanel')(e);
  }
}
