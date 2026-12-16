import { useRef } from 'react';
import type { GestureResponderEvent } from 'react-native';

/**
 * Set by controls that use sideways drags themselves (sliders, swipe-to-dismiss
 * cards), so the same drag is not also read as "switch to the other panel".
 */
const touch = { claimed: false };
export const claimTouch = () => {
  touch.claimed = true;
};

const MIN_DISTANCE = 70;

/**
 * Swipe sideways on the control centre or notification centre to move to the
 * other one (notifications on the left, controls on the right, like the
 * system's own). `direction` is the swipe that leaves this panel.
 */
export function usePanelSwitch(direction: 'left' | 'right', onSwitch?: () => void) {
  const start = useRef({ x: 0, y: 0 });
  return {
    onTouchStartCapture: (e: GestureResponderEvent) => {
      touch.claimed = false;
      start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    },
    onTouchEndCapture: (e: GestureResponderEvent) => {
      if (!onSwitch || touch.claimed) return;
      const dx = e.nativeEvent.pageX - start.current.x;
      const dy = e.nativeEvent.pageY - start.current.y;
      // A touch that ends without a position (some input methods) is never a swipe.
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
      if (Math.abs(dx) < MIN_DISTANCE || Math.abs(dx) < Math.abs(dy) * 2) return;
      if ((direction === 'left') === dx < 0) onSwitch();
    },
  };
}
