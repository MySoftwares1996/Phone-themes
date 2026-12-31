import { useMemo, useState } from 'react';
import { Animated } from 'react-native';

import { glide } from './glide';
import { reduceMotion } from './motionPrefs';
import { RESTS_PART, soft } from './soft';

/** How much further everything gives than it is asked to: a soft cushion, not a key. */
const DEEP = 1.35;
/** So fast a button is back for a still picture of the screen, in ms: that is taken a tenth of a second after the tap. */
const BACK_MS = 70;

let last: (() => void) | undefined;

/**
 * The button that was pressed last is back at its full size at once. For a switch that is pressed under a still picture of
 * the screen (`QuickTap.kt`): taken while the button was still springing back, it stood there small for two seconds.
 */
export function backAtOnce() {
  last?.();
}

function giving(scale: Animated.Value, depth: number) {
  let back = false;
  const to = (value: number, pull: number) => {
    if (reduceMotion()) return;
    Animated.spring(scale, { ...soft(pull), ...RESTS_PART, restDisplacementThreshold: 0.001, toValue: value }).start();
  };
  const atOnce = () => {
    back = true;
    if (!reduceMotion()) Animated.timing(scale, { toValue: 1, duration: BACK_MS, easing: glide, useNativeDriver: true }).start();
  };
  return {
    scale,
    /** Down at once under the finger (`by` for a button that gives more or less than `depth`), back slowly. */
    onPressIn: (by?: number) => {
      back = false;
      last = atOnce;
      to(1 - (1 - (typeof by === 'number' ? by : depth)) * DEEP, 24);
    },
    onPressOut: () => {
      // Told a moment after the tap itself: it is on its way already.
      if (!back) to(1, 9);
    },
  };
}

/**
 * How a button gives under the finger and comes back: drawn by a spring that never swings past, quickly down and slowly
 * up. Let go early it turns round where it is. Still, with Android's "Remove animations".
 */
export function useGive(depth = 0.93) {
  const [scale] = useState(() => new Animated.Value(1));
  return useMemo(() => giving(scale, depth), [scale, depth]);
}
