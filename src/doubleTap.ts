import { Platform, ToastAndroid, type GestureResponderEvent } from 'react-native';

import { SERVICE } from './components/help/service';
import { controlCenter } from './controlcenter/native';
import { useLauncherSettings } from './settings/LauncherSettings';

/** Whether an app may lock this phone: from Android 9 on. */
export const canLock = () => !!controlCenter && Number(Platform.Version) >= 28;

/** The second tap follows this soon (ms) and this near (dp). */
const SOON = 400;
const NEAR = 60;

let first = { at: 0, x: 0, y: 0 };

function tap(e: GestureResponderEvent) {
  const { pageX: x, pageY: y, timestamp } = e.nativeEvent;
  // When the finger touched, not when this was handled: on a busy phone the handling comes late, and two quick taps
  // would be two single ones.
  const now = typeof timestamp === 'number' && timestamp > 0 ? timestamp : Date.now();
  const second = now - first.at < SOON && Math.hypot(x - first.x, y - first.y) < NEAR;
  // A third tap begins anew.
  first = { at: second ? 0 : now, x, y };
  if (!second) return;
  const answer = controlCenter?.action('lockNow', 0);
  if (answer !== 'ok') ToastAndroid.show(answer === 'needs_service' ? `To lock, turn on ${SERVICE} under Accessibility.` : 'The phone could not be locked.', ToastAndroid.LONG);
}

/** For an empty place on the home screen: two taps lock the phone, where that is switched on. A single one does nothing. */
export const useDoubleTap = () => (useLauncherSettings().settings.doubleTapLock && canLock() ? tap : undefined);
