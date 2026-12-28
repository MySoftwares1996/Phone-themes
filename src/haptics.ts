import { LauncherKit } from '../modules/launcher-kit';

/**
 * A short tap felt in the hand when something is held. Drawn by Android
 * itself, so it follows the phone's own "Touch feedback" setting. Without the Android code it stays silent.
 */
export function hapticLong() {
  try {
    LauncherKit?.haptic();
  } catch {
    // no window to tap from
  }
}
