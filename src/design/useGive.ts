import { useState } from 'react';
import { Animated } from 'react-native';

import { glide } from './glide';
import { reduceMotion } from './motionPrefs';
import { motion } from './tokens';

/** How a button gives under the finger and settles back. Still, with Android's "Remove animations". */
export function useGive(depth = 0.93) {
  const [scale] = useState(() => new Animated.Value(1));
  const to = (value: number, duration: number) => {
    if (reduceMotion()) return;
    Animated.timing(scale, { toValue: value, duration, easing: glide, useNativeDriver: true }).start();
  };
  // Down at once under the finger, back slowly.
  return { scale, onPressIn: () => to(depth, motion.press / 2), onPressOut: () => to(1, motion.press) };
}
