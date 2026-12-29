import { Animated } from 'react-native';

import { glide } from './glide';
import { paced } from './pace';
import { motion } from './tokens';
import { reduceMotion } from './motionPrefs';

/**
 * Brings a screen in (1) or puts it away (0), gliding, the same for every screen. With Android's "Remove animations" it
 * is simply there or gone. `done` runs once it is away, unless it was opened again meanwhile. `delay` holds it back, for
 * rows that arrive one after another.
 */
export function slide(value: Animated.Value, to: 0 | 1, done?: () => void, delay = 0) {
  if (reduceMotion()) {
    value.stopAnimation();
    value.setValue(to);
    done?.();
    return;
  }
  Animated.timing(value, { toValue: to, duration: paced(to ? motion.enter : motion.base), delay, easing: glide, useNativeDriver: true }).start(
    ({ finished }) => finished && done?.(),
  );
}
