import { Animated, Easing } from 'react-native';

import { motion } from './tokens';
import { reduceMotion } from './motionPrefs';

/**
 * Brings a screen in (1, a spring) or puts it away (0, a short fade), the same for every screen. With Android's "Remove
 * animations" it is simply there or gone. `done` runs once it is away, unless it was opened again meanwhile.
 */
export function slide(value: Animated.Value, to: 0 | 1, done?: () => void) {
  if (reduceMotion()) {
    value.stopAnimation();
    value.setValue(to);
    done?.();
    return;
  }
  const move = to
    ? Animated.spring(value, { toValue: 1, ...motion.sheet, useNativeDriver: true })
    : Animated.timing(value, { toValue: 0, duration: motion.base, easing: Easing.inOut(Easing.cubic), useNativeDriver: true });
  move.start(({ finished }) => finished && done?.());
}
