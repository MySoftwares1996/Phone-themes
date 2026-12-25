import { useState } from 'react';
import { Animated } from 'react-native';

import { reduceMotion } from './motionPrefs';

/** How a button gives under the finger and settles back. Still, with Android's "Remove animations". */
export function useGive(depth = 0.88) {
  const [scale] = useState(() => new Animated.Value(1));
  const to = (value: number, bounciness: number) => {
    if (reduceMotion()) return;
    Animated.spring(scale, { toValue: value, speed: 14, bounciness, useNativeDriver: true }).start();
  };
  return { scale, onPressIn: () => to(depth, 0), onPressOut: () => to(1, 12) };
}
