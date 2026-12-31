import { LauncherKit } from '../../modules/launcher-kit';

/**
 * Screen record is switched like Wi-Fi, by the phone's own switch: never by pulling out ColorOS's side bar (the owner, 31 Dec:
 * "don't use the side bar option"). For the APKs that still know that way; `PhoneRecorder.kt` reads it from here.
 */
export function noSideBar() {
  try {
    const tune = JSON.parse(LauncherKit?.getSetting('recentsTune') || '{}') as Record<string, unknown>;
    if (tune.sideBar !== false) LauncherKit?.setSetting('recentsTune', JSON.stringify({ ...tune, sideBar: false }));
  } catch {
    // Something else was kept there: it is left alone.
  }
}
