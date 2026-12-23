import { LauncherKit } from '../modules/launcher-kit';

/**
 * A short tap felt in the hand when something is held. Drawn by Android
 * itself, so it follows the phone's own "Touch feedback" setting. Builds without it simply stay silent.
 */
export function hapticLong() {
  try {
    LauncherKit?.haptic?.('long');
  } catch {
    // older build, or no window to tap from
  }
}
