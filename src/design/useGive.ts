import { useMemo, useState } from 'react';
import { Animated } from 'react-native';

import { reduceMotion } from './motionPrefs';
import { RESTS_PART, soft } from './soft';

/** How much further everything gives than it is asked to: a soft cushion, not a key. */
const DEEP = 1.35;

/**
 * How a button gives under the finger and comes back: drawn by a spring that never swings past, quickly down and slowly
 * up. Let go early it turns round where it is. Still, with Android's "Remove animations".
 */
export function useGive(depth = 0.93) {
  const [scale] = useState(() => new Animated.Value(1));
  return useMemo(() => {
    const to = (value: number, pull: number) => {
      if (reduceMotion()) return;
      Animated.spring(scale, { ...soft(pull), ...RESTS_PART, restDisplacementThreshold: 0.001, toValue: value }).start();
    };
    return {
      scale,
      /** Down at once under the finger (`by` for a button that gives more or less than `depth`), back slowly. */
      onPressIn: (by?: number) => to(1 - (1 - (typeof by === 'number' ? by : depth)) * DEEP, 24),
      onPressOut: () => to(1, 9),
    };
  }, [scale, depth]);
}
