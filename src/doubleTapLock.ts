import { useCallback, useRef } from 'react';
import type { GestureResponderEvent } from 'react-native';

import { LauncherKit } from '../modules/launcher-kit';
import { haptic } from './haptics';
import { useLauncherSettings } from './settings/LauncherSettings';

/** Two taps this close in time and place count as a double tap. */
export const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 48;

/** Whether this build of the app can lock the phone (the native side came with a newer APK). */
export const canLockScreen = () => typeof LauncherKit?.lockScreen === 'function';

/**
 * A tap handler for empty home-screen space: the second of two quick taps locks the phone, like the power
 * button. Undefined (so the space stays inert) while the switch is off or this build can't lock.
 */
export function useDoubleTapLock(): ((e: GestureResponderEvent) => void) | undefined {
  const { settings } = useLauncherSettings();
  const last = useRef<{ t: number; x: number; y: number } | null>(null);
  const on = settings.doubleTapHome && canLockScreen();
  const onTap = useCallback((e: GestureResponderEvent) => {
    const { pageX: x, pageY: y } = e.nativeEvent;
    const now = Date.now();
    const prev = last.current;
    if (prev && now - prev.t <= DOUBLE_TAP_MS && Math.hypot(x - prev.x, y - prev.y) <= DOUBLE_TAP_PX) {
      last.current = null;
      haptic('medium');
      LauncherKit?.lockScreen?.();
      return;
    }
    last.current = { t: now, x, y };
  }, []);
  return on ? onTap : undefined;
}
