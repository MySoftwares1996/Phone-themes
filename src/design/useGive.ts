import { useMemo, useState } from 'react';
import { Animated } from 'react-native';

import { glide } from './glide';
import { reduceMotion } from './motionPrefs';
import { paced } from './pace';
import { motion } from './tokens';

/** How a button gives under the finger and settles back. Still, with Android's "Remove animations". */
export function useGive(depth = 0.93) {
  const [scale] = useState(() => new Animated.Value(1));
  return useMemo(() => {
    const to = (value: number, duration: number) => {
      if (reduceMotion()) return;
      Animated.timing(scale, { toValue: value, duration, easing: glide, useNativeDriver: true }).start();
    };
    return {
      scale,
      /** Down at once under the finger (`by` for a button that gives more or less than `depth`), back slowly. */
      onPressIn: (by?: number) => to(typeof by === 'number' ? by : depth, motion.press / 2),
      onPressOut: () => to(1, paced(motion.press)),
    };
  }, [scale, depth]);
}
