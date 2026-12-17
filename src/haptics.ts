import { LauncherKit } from '../modules/launcher-kit';

export type HapticKind = 'light' | 'medium' | 'heavy' | 'select' | 'long';

/**
 * A short tap felt in the hand, as an iPhone gives on switches, slider steps and long-presses. Drawn by Android
 * itself, so it follows the phone's own "Touch feedback" setting. Builds without it simply stay silent.
 */
export function haptic(kind: HapticKind = 'light') {
  try {
    LauncherKit?.haptic?.(kind);
  } catch {
    // older build, or no window to tap from
  }
}
